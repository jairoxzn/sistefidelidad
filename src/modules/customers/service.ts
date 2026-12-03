import { Prisma, withTenant, type Tx } from "@/lib/prisma";
import { assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { conflict, isUniqueViolation, notFound } from "@/lib/errors";
import { randomCode, sha256 } from "@/lib/utils/crypto";
import { addDays, normalizePhone } from "@/lib/utils/format";
import type { CustomerInput } from "@/lib/validations/business";
import { assertOperational, assertWithinLimit } from "@/modules/subscriptions/service";
import { ensureCard } from "@/services/qr-service";

const toDate = (value: string | null) => (value ? new Date(`${value}T00:00:00.000Z`) : null);

function customerData(input: CustomerInput) {
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone,
    email: input.email,
    documentId: input.documentId,
    birthDate: toDate(input.birthDate),
    status: input.status,
  };
}

/** Los consentimientos son un historial: solo se agrega cuando cambia la decisión. */
export async function saveConsents(
  tx: Tx,
  tenantId: string,
  customerId: string,
  wanted: { consentEmail: boolean; consentWhatsapp: boolean },
  source: string,
) {
  for (const [channel, granted] of [
    ["EMAIL", wanted.consentEmail],
    ["WHATSAPP", wanted.consentWhatsapp],
  ] as const) {
    const last = await tx.customerConsent.findFirst({ where: { tenantId, customerId, channel }, orderBy: { createdAt: "desc" } });
    if ((last?.granted ?? false) !== granted) {
      await tx.customerConsent.create({ data: { tenantId, customerId, channel, granted, source } });
    }
  }
}

/** Alta con límite del plan, tarjeta digital y cuenta de fidelización. */
export async function createCustomerInTx(tx: Tx, tenantId: string, input: CustomerInput, source: string) {
  await assertOperational(tx, tenantId);
  await assertWithinLimit(tx, tenantId, "customers");
  const customer = await tx.customer.create({ data: { tenantId, ...customerData(input) } });
  await saveConsents(tx, tenantId, customer.id, input, source);
  await ensureCard(tx, tenantId, customer.id);
  const program = await tx.loyaltyProgram.findFirst({ where: { tenantId, status: "ACTIVE" } });
  if (program) await tx.loyaltyAccount.create({ data: { tenantId, customerId: customer.id, programId: program.id } });
  return customer;
}

const duplicatePhone = (error: unknown): never => {
  if (isUniqueViolation(error)) throw conflict("Ya hay un cliente con ese teléfono");
  throw error;
};

export function createCustomer(ctx: TenantContext, input: CustomerInput) {
  assertCan(ctx, "customers.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const customer = await createCustomerInTx(tx, ctx.tenantId, input, "staff");
    await audit(tx, ctx, "customer.created", "customer", customer.id);
    return customer;
  }).catch(duplicatePhone);
}

export function updateCustomer(ctx: TenantContext, customerId: string, input: CustomerInput) {
  assertCan(ctx, "customers.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const current = await tx.customer.findFirst({ where: { id: customerId, tenantId: ctx.tenantId } });
    if (!current) throw notFound("El cliente");
    if (current.status !== "ACTIVE" && input.status === "ACTIVE") await assertWithinLimit(tx, ctx.tenantId, "customers");
    const customer = await tx.customer.update({ where: { id: customerId }, data: customerData(input) });
    await saveConsents(tx, ctx.tenantId, customerId, input, "staff");
    await audit(tx, ctx, "customer.updated", "customer", customerId);
    return customer;
  }).catch(duplicatePhone);
}

export type CustomerFilters = { q?: string; status?: string; tierId?: string; page?: number };

export function customerWhere(tenantId: string, filters: CustomerFilters): Prisma.CustomerWhereInput {
  const q = filters.q?.trim();
  const digits = q ? normalizePhone(q) : "";
  return {
    tenantId,
    ...(filters.status === "ACTIVE" || filters.status === "INACTIVE" ? { status: filters.status } : {}),
    ...(filters.tierId ? { accounts: { some: { tierId: filters.tierId } } } : {}),
    ...(q
      ? {
          AND: q.split(/\s+/).map((word) => ({
            OR: [
              { firstName: { contains: word, mode: "insensitive" as const } },
              { lastName: { contains: word, mode: "insensitive" as const } },
              { email: { contains: word, mode: "insensitive" as const } },
              { documentId: { contains: word } },
              ...(digits ? [{ phone: { contains: digits } }] : []),
            ],
          })),
        }
      : {}),
  };
}

const accountInclude = {
  accounts: { where: { program: { status: "ACTIVE" as const } }, include: { tier: true } },
};

export const PAGE_SIZE = 20;

export function listCustomers(ctx: TenantContext, filters: CustomerFilters) {
  assertCan(ctx, "customers.view");
  const where = customerWhere(ctx.tenantId, filters);
  const page = Math.max(1, filters.page ?? 1);
  return withTenant(ctx.tenantId, async (tx) => ({
    total: await tx.customer.count({ where }),
    page,
    rows: await tx.customer.findMany({
      where,
      include: accountInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    tiers: await tx.loyaltyTier.findMany({ where: { tenantId: ctx.tenantId }, orderBy: { threshold: "asc" } }),
  }));
}

export function exportCustomers(ctx: TenantContext, filters: CustomerFilters) {
  assertCan(ctx, "customers.export");
  return withTenant(ctx.tenantId, async (tx) => {
    const rows = await tx.customer.findMany({
      where: customerWhere(ctx.tenantId, filters),
      include: accountInclude,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      take: 20_000,
    });
    await audit(tx, ctx, "customer.exported", "customer", undefined, { count: rows.length });
    return rows;
  });
}

/** Búsqueda rápida para la caja (teléfono o nombre). */
export function searchCustomers(ctx: TenantContext, q: string) {
  assertCan(ctx, "customers.view");
  if (q.trim().length < 3) return Promise.resolve([]);
  return withTenant(ctx.tenantId, (tx) =>
    tx.customer.findMany({
      where: { ...customerWhere(ctx.tenantId, { q }), status: "ACTIVE" },
      select: { id: true, firstName: true, lastName: true, phone: true },
      orderBy: { firstName: "asc" },
      take: 8,
    }),
  );
}

/** Resumen de la cuenta de un cliente: lo usan la caja, la ficha y el portal. */
export async function loadCustomerSummary(tx: Tx, tenantId: string, customerId: string) {
  const customer = await tx.customer.findFirst({ where: { id: customerId, tenantId } });
  if (!customer) throw notFound("El cliente");
  const program = await tx.loyaltyProgram.findFirst({ where: { tenantId, status: "ACTIVE" } });
  const account = program
    ? await tx.loyaltyAccount.findFirst({ where: { tenantId, customerId, programId: program.id }, include: { tier: true } })
    : null;
  const rule = program ? await tx.loyaltyRule.findFirst({ where: { tenantId, programId: program.id, effectiveTo: null } }) : null;
  const tiers = program
    ? await tx.loyaltyTier.findMany({ where: { tenantId, programId: program.id }, orderBy: { threshold: "asc" } })
    : [];
  // Puntos ya vencidos pero aún no procesados: no se muestran como disponibles.
  const expired = account
    ? await tx.pointLot.aggregate({
        where: { tenantId, accountId: account.id, remaining: { gt: 0 }, expiresAt: { lte: new Date() } },
        _sum: { remaining: true },
      })
    : null;
  const balance = (account?.balance ?? new Prisma.Decimal(0)).minus(expired?._sum.remaining ?? 0);
  const tierValue = Number(
    (program?.tierBasis === "LIFETIME_SPEND" ? account?.lifetimeSpend : account?.lifetimePoints) ?? 0,
  );
  const nextTier = tiers.find((t) => Number(t.threshold) > tierValue) ?? null;
  return { customer, program, account, rule, tiers, balance: balance.toString(), tierValue, nextTier };
}

export function getCustomerDetail(ctx: TenantContext, customerId: string) {
  assertCan(ctx, "customers.view");
  return withTenant(ctx.tenantId, async (tx) => {
    const { tenantId } = ctx;
    const summary = await loadCustomerSummary(tx, tenantId, customerId);
    const card = await ensureCard(tx, tenantId, customerId);
    const transactions = await tx.loyaltyTransaction.findMany({
      where: { tenantId, customerId },
      include: { branch: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const redemptions = await tx.rewardRedemption.findMany({
      where: { tenantId, customerId },
      include: { reward: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    const consents = await tx.customerConsent.findMany({ where: { tenantId, customerId }, orderBy: { createdAt: "desc" } });
    const purchases = await tx.loyaltyTransaction.aggregate({
      where: { tenantId, customerId, type: "PURCHASE", status: "COMPLETED" },
      _count: true,
      _sum: { amount: true },
    });
    const latest = (channel: string) => consents.find((c) => c.channel === channel)?.granted ?? false;
    return {
      ...summary,
      card,
      transactions,
      redemptions,
      purchaseCount: purchases._count,
      purchaseTotal: Number(purchases._sum.amount ?? 0),
      consentEmail: latest("EMAIL"),
      consentWhatsapp: latest("WHATSAPP"),
    };
  });
}

/** Código que el personal entrega al cliente para activar su acceso al portal. */
export function issueActivationCode(ctx: TenantContext, customerId: string) {
  assertCan(ctx, "customers.manage");
  const code = randomCode(8);
  return withTenant(ctx.tenantId, async (tx) => {
    const result = await tx.customer.updateMany({
      where: { id: customerId, tenantId: ctx.tenantId, status: "ACTIVE" },
      data: { activationCodeHash: sha256(code), activationExpiresAt: addDays(new Date(), 7) },
    });
    if (result.count !== 1) throw notFound("El cliente activo");
    await audit(tx, ctx, "customer.activation_code", "customer", customerId);
    return { code };
  });
}
