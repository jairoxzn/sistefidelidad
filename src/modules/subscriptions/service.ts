import type { Subscription } from "@/generated/prisma/client";
import type { SubscriptionStatus } from "@/generated/prisma/enums";
import { withTenant, type Tx } from "@/lib/prisma";
import { assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { AppError, conflict, notFound } from "@/lib/errors";
import type { PaymentInput } from "@/lib/validations/platform";

/** El estado vencido se deriva de la fecha: no depende de que corra un cron. */
export function effectiveStatus(
  sub: Pick<Subscription, "status" | "currentPeriodEnd" | "cancelAtPeriodEnd">,
  now = new Date(),
): SubscriptionStatus {
  if ((sub.status === "ACTIVE" || sub.status === "TRIALING") && sub.currentPeriodEnd < now) {
    return sub.cancelAtPeriodEnd ? "CANCELLED" : "EXPIRED";
  }
  return sub.status;
}

export const isOperationalStatus = (status: SubscriptionStatus) => status === "ACTIVE" || status === "TRIALING";

export async function assertOperational(tx: Tx, tenantId: string): Promise<void> {
  const tenant = await tx.tenant.findUnique({ where: { id: tenantId }, select: { status: true } });
  if (tenant?.status !== "ACTIVE") throw new AppError("SUBSCRIPTION_INACTIVE", "El negocio está suspendido");
  const sub = await tx.subscription.findUnique({ where: { tenantId } });
  if (!sub || !isOperationalStatus(effectiveStatus(sub))) {
    throw new AppError("SUBSCRIPTION_INACTIVE", "La suscripción no está vigente. Registre un pago para continuar.");
  }
}

export async function getLimits(tx: Tx, tenantId: string) {
  const sub = await tx.subscription.findUnique({ where: { tenantId }, include: { plan: true } });
  if (!sub) return { branches: 0, customers: 0, staff: 0 };
  return {
    branches: sub.maxBranches ?? sub.plan.maxBranches,
    customers: sub.maxCustomers ?? sub.plan.maxCustomers,
    staff: sub.maxStaff ?? sub.plan.maxStaff,
  };
}

export async function getUsage(tx: Tx, tenantId: string) {
  return {
    branches: await tx.branch.count({ where: { tenantId, status: "ACTIVE" } }),
    customers: await tx.customer.count({ where: { tenantId, status: "ACTIVE" } }),
    staff: await tx.tenantMember.count({ where: { tenantId, status: "ACTIVE" } }),
  };
}

const RESOURCE_LABELS = { branches: "sucursales", customers: "clientes", staff: "empleados" } as const;

/** Debe llamarse dentro de la transacción que crea el recurso. */
export async function assertWithinLimit(tx: Tx, tenantId: string, resource: keyof typeof RESOURCE_LABELS) {
  // Serializa las altas del mismo recurso para que dos peticiones no superen el límite.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${tenantId}:${resource}`}))`;
  const limit = (await getLimits(tx, tenantId))[resource];
  if (limit == null) return;
  const usage = (await getUsage(tx, tenantId))[resource];
  if (usage >= limit) {
    throw new AppError("LIMIT_REACHED", `Su plan permite hasta ${limit} ${RESOURCE_LABELS[resource]}. Cambie de plan para agregar más.`);
  }
}

export function getSubscriptionOverview(ctx: TenantContext) {
  assertCan(ctx, "subscription.manage");
  return withTenant(ctx.tenantId, async (tx) => ({
    subscription: await tx.subscription.findUnique({ where: { tenantId: ctx.tenantId }, include: { plan: true } }),
    limits: await getLimits(tx, ctx.tenantId),
    usage: await getUsage(tx, ctx.tenantId),
    payments: await tx.payment.findMany({ where: { tenantId: ctx.tenantId }, orderBy: { createdAt: "desc" }, take: 50 }),
    plans: await tx.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
  }));
}

/** El negocio informa un pago; queda pendiente hasta que la plataforma lo apruebe. */
export function reportPayment(ctx: TenantContext, input: PaymentInput) {
  assertCan(ctx, "subscription.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const sub = await tx.subscription.findUnique({ where: { tenantId: ctx.tenantId } });
    if (!sub) throw notFound("La suscripción");
    if (await tx.payment.findFirst({ where: { tenantId: ctx.tenantId, status: "PENDING" } })) {
      throw conflict("Ya tiene un pago pendiente de revisión");
    }
    const payment = await tx.payment.create({ data: { tenantId: ctx.tenantId, subscriptionId: sub.id, ...input } });
    await audit(tx, ctx, "payment.reported", "payment", payment.id, { amount: input.amount, method: input.method });
    return payment;
  });
}

/** Cambio de plan autónomo solo durante la prueba; después lo aplica la plataforma. */
export function changePlan(ctx: TenantContext, planId: string) {
  assertCan(ctx, "subscription.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const sub = await tx.subscription.findUnique({ where: { tenantId: ctx.tenantId } });
    const plan = await tx.plan.findFirst({ where: { id: planId, isActive: true } });
    if (!sub || !plan) throw notFound("El plan");
    if (effectiveStatus(sub) !== "TRIALING") {
      throw conflict("El cambio de plan fuera del período de prueba lo gestiona el equipo de LoyaltyHub");
    }
    const usage = await getUsage(tx, ctx.tenantId);
    const exceeded =
      (plan.maxBranches != null && usage.branches > plan.maxBranches) ||
      (plan.maxCustomers != null && usage.customers > plan.maxCustomers) ||
      (plan.maxStaff != null && usage.staff > plan.maxStaff);
    if (exceeded) throw conflict("Su uso actual supera los límites de ese plan");
    await tx.subscription.update({
      where: { tenantId: ctx.tenantId },
      data: { planId, price: plan.priceMonthly ?? 0, maxBranches: null, maxCustomers: null, maxStaff: null },
    });
    await audit(tx, ctx, "subscription.plan_changed", "subscription", sub.id, { plan: plan.code });
  });
}

export function setCancelAtPeriodEnd(ctx: TenantContext, cancel: boolean) {
  assertCan(ctx, "subscription.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const sub = await tx.subscription.findUnique({ where: { tenantId: ctx.tenantId } });
    if (!sub) throw notFound("La suscripción");
    await tx.subscription.update({ where: { tenantId: ctx.tenantId }, data: { cancelAtPeriodEnd: cancel } });
    await audit(tx, ctx, cancel ? "subscription.cancel_requested" : "subscription.resumed", "subscription", sub.id);
  });
}
