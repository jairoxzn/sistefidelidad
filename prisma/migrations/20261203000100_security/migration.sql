-- Restricciones de integridad, inmutabilidad del ledger y Row-Level Security.

-- ─── CHECK ──────────────────────────────────────────────────────────────
ALTER TABLE loyalty_accounts ADD CONSTRAINT loyalty_accounts_non_negative
  CHECK (balance >= 0 AND visit_count >= 0 AND visit_progress >= 0 AND lifetime_points >= 0 AND lifetime_spend >= 0);
ALTER TABLE loyalty_ledger ADD CONSTRAINT loyalty_ledger_balance_non_negative CHECK (balance_after >= 0);
ALTER TABLE loyalty_transactions ADD CONSTRAINT loyalty_transactions_amount CHECK (amount >= 0);
ALTER TABLE point_lots ADD CONSTRAINT point_lots_remaining CHECK (remaining >= 0 AND remaining <= original);
ALTER TABLE rewards ADD CONSTRAINT rewards_values CHECK (points_cost >= 0 AND (stock IS NULL OR stock >= 0));
ALTER TABLE loyalty_rules ADD CONSTRAINT loyalty_rules_values CHECK (
  amount_per_unit > 0 AND points_per_unit >= 0 AND min_purchase_amount >= 0 AND bonus_points >= 0
  AND visits_required > 0 AND max_visits_per_day > 0 AND (points_expire_days IS NULL OR points_expire_days > 0));
ALTER TABLE campaigns ADD CONSTRAINT campaigns_values CHECK (ends_at > starts_at AND benefit_value > 0);
ALTER TABLE payments ADD CONSTRAINT payments_amount CHECK (amount >= 0);

-- ─── Índices parciales ─────────────────────────────────────────────────
CREATE UNIQUE INDEX loyalty_programs_one_active ON loyalty_programs (tenant_id) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX loyalty_rules_one_current ON loyalty_rules (program_id) WHERE effective_to IS NULL;
CREATE UNIQUE INDEX customer_cards_one_active ON customer_cards (customer_id) WHERE status = 'ACTIVE';

-- ─── Ledger y auditoría inmutables ─────────────────────────────────────
CREATE FUNCTION forbid_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La tabla % es inmutable: use un movimiento compensatorio', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END $$;

CREATE TRIGGER loyalty_ledger_immutable BEFORE UPDATE OR DELETE ON loyalty_ledger
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER audit_logs_immutable BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- ─── Rol restringido para operaciones de negocio ───────────────────────
-- El propietario de la base suele tener BYPASSRLS (así ocurre en Neon), por lo
-- que cada transacción de un negocio ejecuta SET LOCAL ROLE loyaltyhub_app.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'loyaltyhub_app') THEN
    CREATE ROLE loyaltyhub_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF current_setting('server_version_num')::int >= 160000 THEN
    EXECUTE 'GRANT loyaltyhub_app TO CURRENT_USER WITH SET TRUE';
  ELSE
    EXECUTE 'GRANT loyaltyhub_app TO CURRENT_USER';
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO loyaltyhub_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO loyaltyhub_app;

CREATE FUNCTION current_tenant_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid
$$;

-- Tablas de negocio: lectura y escritura, siempre filtradas por tenant.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tenant_members','branches','staff','staff_branches','customers','customer_consents',
    'loyalty_programs','loyalty_rules','loyalty_rule_branches','loyalty_tiers','loyalty_tier_history',
    'loyalty_accounts','loyalty_transactions','loyalty_ledger','point_lots','point_lot_uses',
    'customer_cards','rewards','reward_branches','reward_redemptions','reward_redemption_items',
    'reward_stock_movements','campaigns','campaign_participants','notifications',
    'subscriptions','payments','audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I TO loyaltyhub_app USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO loyaltyhub_app', t);
  END LOOP;
END $$;

REVOKE UPDATE, DELETE ON loyalty_ledger, audit_logs FROM loyaltyhub_app;
REVOKE DELETE ON loyalty_transactions, payments, subscriptions, reward_redemptions, customers FROM loyaltyhub_app;

-- La empresa propia.
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenants TO loyaltyhub_app
  USING (id = current_tenant_id()) WITH CHECK (id = current_tenant_id());
GRANT SELECT, UPDATE ON tenants TO loyaltyhub_app;

-- Usuarios: solo miembros de la empresa y nunca el hash de contraseña.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON users FOR SELECT TO loyaltyhub_app
  USING (EXISTS (SELECT 1 FROM tenant_members m WHERE m.user_id = users.id AND m.tenant_id = current_tenant_id()));
GRANT SELECT (id, email, name, status, last_login_at, created_at) ON users TO loyaltyhub_app;

GRANT SELECT ON plans, roles, permissions, role_permissions, platform_settings TO loyaltyhub_app;
