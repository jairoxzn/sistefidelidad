/** Métricas del negocio, calculadas en PostgreSQL sobre el tenant de la sesión. */
import type { TransactionType } from "@/generated/prisma/enums";
import { Prisma, withTenant, type Tx } from "@/lib/prisma";
import { assertBranchScope, assertCan, type TenantContext } from "@/lib/context";
import { addDays, limaDateKey, parseLimaDate, TIME_ZONE } from "@/lib/utils/format";

export type ReportFilters = { from?: string; to?: string; branchId?: string; type?: string };

const TYPES: TransactionType[] = ["PURCHASE", "VISIT", "REDEMPTION", "ADJUSTMENT", "BONUS", "REFUND", "EXPIRATION", "REVERSAL"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const INACTIVE_DAYS = 60;

export function resolveFilters(ctx: TenantContext, filters: ReportFilters) {
  const from = filters.from && DATE.test(filters.from) ? filters.from : limaDateKey(addDays(new Date(), -29));
  const to = filters.to && DATE.test(filters.to) ? filters.to : limaDateKey(new Date());
  const branchId = filters.branchId && /^[0-9a-f-]{36}$/i.test(filters.branchId) ? filters.branchId : null;
  if (branchId) assertBranchScope(ctx, branchId);
  const type = TYPES.find((t) => t === filters.type) ?? null;
  return { from, to, branchId, type, start: parseLimaDate(from), end: parseLimaDate(to, true) };
}

/** null = sin restricción de sucursal. */
const branchScope = (ctx: TenantContext, branchId: string | null) => (branchId ? [branchId] : ctx.branchIds);

const transactionWhere = (
  ctx: TenantContext,
  f: ReturnType<typeof resolveFilters>,
): Prisma.LoyaltyTransactionWhereInput => {
  const branches = branchScope(ctx, f.branchId);
  return {
    tenantId: ctx.tenantId,
    createdAt: { gte: f.start, lte: f.end },
    ...(branches ? { branchId: { in: branches } } : {}),
    ...(f.type ? { type: f.type } : {}),
  };
};

type DailyRow = { day: string; ventas: number; operaciones: number; emitidos: number; canjeados: number };

function dailySeries(tx: Tx, ctx: TenantContext, f: ReturnType<typeof resolveFilters>) {
  const branches = branchScope(ctx, f.branchId);
  const branchFilter = branches ? Prisma.sql`AND branch_id = ANY(${branches}::uuid[])` : Prisma.empty;
  const typeFilter = f.type ? Prisma.sql`AND type = ${f.type}::"TransactionType"` : Prisma.empty;
  return tx.$queryRaw<DailyRow[]>`
    SELECT to_char(created_at AT TIME ZONE ${TIME_ZONE}, 'YYYY-MM-DD') AS day,
      COALESCE(SUM(amount) FILTER (WHERE type = 'PURCHASE' AND status = 'COMPLETED'), 0)::float AS ventas,
      COUNT(*) FILTER (WHERE type IN ('PURCHASE','VISIT') AND status = 'COMPLETED')::int AS operaciones,
      COALESCE(SUM(points) FILTER (WHERE type IN ('PURCHASE','BONUS','ADJUSTMENT') AND status = 'COMPLETED' AND points > 0), 0)::float AS emitidos,
      COALESCE(-SUM(points) FILTER (WHERE type = 'REDEMPTION' AND status = 'COMPLETED'), 0)::float AS canjeados
    FROM loyalty_transactions
    WHERE tenant_id = ${ctx.tenantId}::uuid AND created_at >= ${f.start} AND created_at <= ${f.end}
      ${branchFilter} ${typeFilter}
    GROUP BY 1 ORDER BY 1`;
}

/** Rellena los días sin movimientos para que el gráfico no los omita. */
function fillDays(rows: DailyRow[], from: string, to: string): DailyRow[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const result: DailyRow[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) <= to && result.length < 400; d = addDays(d, 1)) {
    const day = d.toISOString().slice(0, 10);
    result.push(byDay.get(day) ?? { day, ventas: 0, operaciones: 0, emitidos: 0, canjeados: 0 });
  }
  return result;
}

export function getReport(ctx: TenantContext, filters: ReportFilters) {
  assertCan(ctx, "dashboard.view");
  const f = resolveFilters(ctx, filters);
  const { tenantId } = ctx;
  const where = transactionWhere(ctx, f);
  const branches = branchScope(ctx, f.branchId);

  return withTenant(tenantId, async (tx) => {
    const totalCustomers = await tx.customer.count({ where: { tenantId } });
    const newCustomers = await tx.customer.count({ where: { tenantId, createdAt: { gte: f.start, lte: f.end } } });
    const inactiveCustomers = await tx.customer.count({
      where: {
        tenantId,
        status: "ACTIVE",
        createdAt: { lt: addDays(new Date(), -INACTIVE_DAYS) },
        OR: [{ lastActivityAt: null }, { lastActivityAt: { lt: addDays(new Date(), -INACTIVE_DAYS) } }],
      },
    });
    const perCustomer = await tx.loyaltyTransaction.groupBy({
      by: ["customerId"],
      where: { ...where, status: "COMPLETED", type: { in: f.type ? [f.type] : ["PURCHASE", "VISIT"] } },
      _count: true,
    });
    const series = fillDays(await dailySeries(tx, ctx, f), f.from, f.to);
    const delivered = await tx.rewardRedemption.count({
      where: {
        tenantId,
        status: "CONFIRMED",
        confirmedAt: { gte: f.start, lte: f.end },
        ...(branches ? { branchId: { in: branches } } : {}),
      },
    });
    const byBranch = await tx.loyaltyTransaction.groupBy({
      by: ["branchId"],
      where: { ...where, status: "COMPLETED", type: { in: ["PURCHASE", "VISIT"] } },
      _count: true,
      _sum: { amount: true, points: true },
    });
    const branchNames = await tx.branch.findMany({
      where: { tenantId, ...(ctx.branchIds ? { id: { in: ctx.branchIds } } : {}) },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    const active = perCustomer.length;
    const operations = perCustomer.reduce((sum, c) => sum + c._count, 0);
    const total = (key: keyof Omit<DailyRow, "day">) => series.reduce((sum, d) => sum + d[key], 0);

    return {
      filters: f,
      branches: branchNames,
      metrics: {
        totalCustomers,
        newCustomers,
        inactiveCustomers,
        activeCustomers: active,
        recurringCustomers: perCustomer.filter((c) => c._count > 1).length,
        frequency: active ? operations / active : 0,
        operations,
        sales: total("ventas"),
        pointsIssued: total("emitidos"),
        pointsRedeemed: total("canjeados"),
        rewardsDelivered: delivered,
        inactiveDays: INACTIVE_DAYS,
      },
      series,
      byBranch: byBranch
        .filter((b) => b.branchId)
        .map((b) => ({
          name: branchNames.find((n) => n.id === b.branchId)?.name ?? "—",
          operations: b._count,
          sales: Number(b._sum.amount ?? 0),
          points: Number(b._sum.points ?? 0),
        }))
        .sort((a, b) => b.sales - a.sales),
    };
  });
}

export function listTransactions(ctx: TenantContext, filters: ReportFilters & { page?: number }, take = 25) {
  assertCan(ctx, "operations.view");
  const f = resolveFilters(ctx, filters);
  const where = transactionWhere(ctx, f);
  const page = Math.max(1, filters.page ?? 1);
  return withTenant(ctx.tenantId, async (tx) => {
    const total = await tx.loyaltyTransaction.count({ where });
    const rows = await tx.loyaltyTransaction.findMany({
      where,
      include: {
        customer: { select: { id: true, firstName: true, lastName: true } },
        branch: { select: { name: true } },
        entries: { select: { balanceAfter: true, seq: true }, orderBy: { seq: "desc" }, take: 1 },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * take,
      take,
    });
    const userIds = [...new Set(rows.map((r) => r.userId).filter((id): id is string => Boolean(id)))];
    // El superadministrador o el cliente no son miembros: RLS no los devuelve.
    const users = await tx.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } });
    const branches = await tx.branch.findMany({
      where: { tenantId: ctx.tenantId, ...(ctx.branchIds ? { id: { in: ctx.branchIds } } : {}) },
      select: { id: true, name: true },
    });
    return {
      total,
      page,
      filters: f,
      branches,
      rows: rows.map((r) => ({ ...r, userName: users.find((u) => u.id === r.userId)?.name ?? null })),
    };
  });
}
