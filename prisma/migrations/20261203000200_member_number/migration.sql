-- Número de socio correlativo por empresa (el "N.º 0042" de la tarjeta).
ALTER TABLE "tenants" ADD COLUMN "member_seq" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "customers" ADD COLUMN "member_number" INTEGER NOT NULL DEFAULT 0;

-- Clientes existentes: se numeran por orden de registro.
UPDATE "customers" c SET "member_number" = n.rn
FROM (
  SELECT id, row_number() OVER (PARTITION BY tenant_id ORDER BY created_at, id) AS rn FROM "customers"
) n
WHERE c.id = n.id;

UPDATE "tenants" t SET "member_seq" = COALESCE((SELECT max(c."member_number") FROM "customers" c WHERE c.tenant_id = t.id), 0);

CREATE UNIQUE INDEX "customers_tenant_id_member_number_key" ON "customers"("tenant_id", "member_number");

-- La base asigna el número en toda alta. El UPDATE bloquea la fila de la empresa,
-- así dos altas simultáneas no pueden recibir el mismo.
CREATE FUNCTION assign_member_number() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE tenants SET member_seq = member_seq + 1 WHERE id = NEW.tenant_id RETURNING member_seq INTO NEW.member_number;
  RETURN NEW;
END;
$$;

CREATE TRIGGER customers_member_number BEFORE INSERT ON "customers"
  FOR EACH ROW EXECUTE FUNCTION assign_member_number();
