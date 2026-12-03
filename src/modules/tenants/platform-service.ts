/**
 * Operaciones del superadministrador (alcance global). Cada función exige un
 * PlatformActor, que solo produce requireSuperadmin() tras validar la sesión.
 */
import type { PaymentStatus, TenantStatus } from "@/generated/prisma/enums";
import { db, Prisma, withSystem, type Tx } from "@/lib/prisma";
import { conflict, isUniqueViolation, notFound } from "@/lib/errors";
import { addMonths, limaDateKey, parseLimaDate } from "@/lib/utils/format";
import type { PaymentInput, PlanInput, SubscriptionAdminInput } from "@/lib/validations/platform";
import type { PlatformSettings } from "@/lib/settings";
import { effectiveStatus, getLimits, getUsage } from "@/modules/subscriptions/service";

export type PlatformActor = { userId: string; name: string };

const log = (tx: Tx, actor: PlatformActor, action: string, entity: string, entityId?: string, tenantId?: string, data?: Prisma.InputJsonValue) =>
  tx.auditLog.create({ data: { userId: actor.userId, actorName: actor.name, action, entity, entityId, tenantId, data } });

function monthKeys(count: number) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => limaDateKey(addMonths(now, i - count + 1)).slice(0, 7));
}

export async function getPlatformOverview() {
  const [tenants, subscriptions, customers, transactions, payments] = await Promise.all([
    db.tenant.findMany({ select: { status: true, createdAt: true } }),
    db.subscription.findMany({ select: { status: true, currentPeriodEnd: true, cancelAtPeriodEnd: true, price: true, billingCycle: true } }),
    db.customer.count(),
    db.loyaltyLedger.count(),
    db.payment.findMany({ where: { status: "APPROVED" }, select: { amount: true, paidAt: true } }),
  ]);
  const statuses = subscriptions.map((s) => ({ ...s, effective: effectiveStatus(s) }));
  const mrr = statuses
    .filter((s) => s.effective === "ACTIVE")
    .reduce((sum, s) => sum + Number(s.price) / (s.billingCycle === "YEARLY" ? 12 : 1), 0);
  const growth = monthKeys(6).map((month) => ({
    month,
    empresas: tenants.filter((t) => limaDateKey(t.createdAt).slice(0, 7) <= month).length,
    ingresos: payments
      .filter((p) => p.paidAt && limaDateKey(p.paidAt).slice(0, 7) === month)
      .reduce((sum, p) => sum + Number(p.amount), 0),
  }));
  return {
    totalTenants: tenants.length,
    activeTenants: tenants.filter((t) => t.status === "ACTIVE").length,
    suspendedTenants: tenants.filter((t) => t.status === "SUSPENDED").length,
    customers,
    movements: transactions,
    mrr,
    activeSubscriptions: statuses.filter((s) => s.effective === "ACTIVE").length,
    trialSubscriptions: statuses.filter((s) => s.effective === "TRIALING").length,
    expiredSubscriptions: statuses.filter((s) => s.effective === "EXPIRED").length,
    growth,
  };
}

export function listTenants(filters: { q?: string; status?: string }) {
  const q = filters.q?.trim();
  return db.tenant.findMany({
    where: {
      ...(filters.status === "ACTIVE" || filters.status === "SUSPENDED" ? { status: filters.status } : {}),
      ...(q
        ? { OR: [{ tradeName: { contains: q, mode: "insensitive" } }, { slug: { contains: q.toLowerCase() } }, { taxId: { contains: q } }] }
        : {}),
    },
    include: { subscriptions: { include: { plan: true } }, _count: { select: { customers: true, branches: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}

export async function getTenantDetail(tenantId: string) {
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    include: {
      subscriptions: { include: { plan: true } },
      members: { include: { role: true, user: { select: { name: true, email: true, lastLoginAt: true } } } },
    },
  });
  if (!tenant) throw notFound("La empresa");
  const [usage, limits, transactions, sales, redemptions, payments, activity] = await Promise.all([
    getUsage(db, tenantId),
    getLimits(db, tenantId),
    db.loyaltyTransaction.count({ where: { tenantId } }),
    db.loyaltyTransaction.aggregate({ where: { tenantId, type: "PURCHASE", status: "COMPLETED" }, _sum: { amount: true } }),
    db.rewardRedemption.count({ where: { tenantId, status: "CONFIRMED" } }),
    db.payment.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.auditLog.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  return { tenant, usage, limits, transactions, sales: Number(sales._sum.amount ?? 0), redemptions, payments, activity };
}

export function setTenantStatus(actor: PlatformActor, tenantId: string, status: TenantStatus) {
  return withSystem(async (tx) => {
    await tx.tenant.update({ where: { id: tenantId }, data: { status } });
    await log(tx, actor, status === "SUSPENDED" ? "tenant.suspended" : "tenant.reactivated", "tenant", tenantId, tenantId);
  });
}

export function updateTenantByPlatform(actor: PlatformActor, tenantId: string, data: { tradeName: string; category: string }) {
  return withSystem(async (tx) => {
    await tx.tenant.update({ where: { id: tenantId }, data });
    await log(tx, actor, "tenant.updated", "tenant", tenantId, tenantId);
  });
}

export const listPlans = () =>
  db.plan.findMany({ include: { _count: { select: { subscriptions: true } } }, orderBy: { sortOrder: "asc" } });

export function savePlan(actor: PlatformActor, input: PlanInput, planId?: string) {
  return withSystem(async (tx) => {
    const plan = planId
      ? await tx.plan.update({ where: { id: planId }, data: input })
      : await tx.plan.create({ data: input });
    await log(tx, actor, planId ? "plan.updated" : "plan.created", "plan", plan.id, undefined, { code: plan.code });
  }).catch((error) => {
    if (isUniqueViolation(error)) throw conflict("Ya existe un plan con ese código");
    throw error;
  });
}

export function updateSubscription(actor: PlatformActor, tenantId: string, input: SubscriptionAdminInput) {
  const { currentPeriodEnd, price, ...rest } = input;
  return withSystem(async (tx) => {
    const sub = await tx.subscription.update({
      where: { tenantId },
      data: { ...rest, price: new Prisma.Decimal(price), currentPeriodEnd: parseLimaDate(currentPeriodEnd, true), cancelAtPeriodEnd: false },
    });
    await log(tx, actor, "subscription.updated", "subscription", sub.id, tenantId, { status: input.status });
  });
}

/** Aprueba un pago pendiente y extiende la suscripción. */
async function applyApproval(tx: Tx, actor: PlatformActor, paymentId: string) {
  // Reclamo condicional: dos aprobaciones simultáneas no extienden dos veces.
  const claimed = await tx.payment.updateMany({
    where: { id: paymentId, status: "PENDING" },
    data: { status: "APPROVED", paidAt: new Date(), reviewedById: actor.userId },
  });
  if (claimed.count !== 1) throw conflict("El pago ya fue revisado");
  const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { subscription: true } });
  const sub = payment.subscription;
  const now = new Date();
  // Renovar antes del vencimiento no pierde los días ya pagados.
  const start = sub.status === "ACTIVE" && sub.currentPeriodEnd > now ? sub.currentPeriodEnd : now;
  const end = addMonths(start, payment.billingCycle === "YEARLY" ? 12 : 1);
  await tx.payment.update({ where: { id: paymentId }, data: { periodStart: start, periodEnd: end } });
  await tx.subscription.update({
    where: { id: sub.id },
    data: {
      status: "ACTIVE",
      billingCycle: payment.billingCycle,
      price: payment.amount,
      currentPeriodStart: start === now ? now : sub.currentPeriodStart,
      currentPeriodEnd: end,
      cancelAtPeriodEnd: false,
    },
  });
  await log(tx, actor, "payment.approved", "payment", paymentId, payment.tenantId, { amount: payment.amount.toString() });
}

export function recordPayment(actor: PlatformActor, tenantId: string, input: PaymentInput) {
  return withSystem(async (tx) => {
    const sub = await tx.subscription.findUnique({ where: { tenantId } });
    if (!sub) throw notFound("La suscripción");
    const payment = await tx.payment.create({ data: { tenantId, subscriptionId: sub.id, ...input } });
    await applyApproval(tx, actor, payment.id);
  });
}

export function reviewPayment(actor: PlatformActor, paymentId: string, approve: boolean) {
  return withSystem(async (tx) => {
    if (approve) return applyApproval(tx, actor, paymentId);
    const result = await tx.payment.updateMany({
      where: { id: paymentId, status: "PENDING" },
      data: { status: "REJECTED", reviewedById: actor.userId },
    });
    if (result.count !== 1) throw conflict("El pago ya fue revisado");
    await log(tx, actor, "payment.rejected", "payment", paymentId);
  });
}

export function listPayments(status?: string) {
  const valid = (["PENDING", "APPROVED", "REJECTED"] as const).find((s) => s === status);
  return db.payment.findMany({
    where: valid ? { status: valid as PaymentStatus } : {},
    include: { tenant: { select: { id: true, tradeName: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}

export const listPlatformActivity = () =>
  db.auditLog.findMany({ include: { tenant: { select: { tradeName: true } } }, orderBy: { createdAt: "desc" }, take: 150 });

export function saveSettings(actor: PlatformActor, settings: PlatformSettings) {
  return withSystem(async (tx) => {
    await tx.platformSetting.upsert({
      where: { key: "general" },
      create: { key: "general", value: settings },
      update: { value: settings },
    });
    await log(tx, actor, "settings.updated", "settings", "general", undefined, settings);
  });
}

/** Marca como vencidas las suscripciones cuyo período terminó (informativo). */
export async function expireSubscriptions(now = new Date()) {
  const cancelled = await db.subscription.updateMany({
    where: { status: { in: ["ACTIVE", "TRIALING"] }, cancelAtPeriodEnd: true, currentPeriodEnd: { lt: now } },
    data: { status: "CANCELLED" },
  });
  const expired = await db.subscription.updateMany({
    where: { status: { in: ["ACTIVE", "TRIALING"] }, cancelAtPeriodEnd: false, currentPeriodEnd: { lt: now } },
    data: { status: "EXPIRED" },
  });
  return cancelled.count + expired.count;
}
