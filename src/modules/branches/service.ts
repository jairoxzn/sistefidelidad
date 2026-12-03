import { withTenant } from "@/lib/prisma";
import { assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { conflict, isUniqueViolation, notFound } from "@/lib/errors";
import { addDays } from "@/lib/utils/format";
import type { BranchInput } from "@/lib/validations/business";
import { assertWithinLimit } from "@/modules/subscriptions/service";

const duplicateName = (error: unknown): never => {
  if (isUniqueViolation(error)) throw conflict("Ya existe una sucursal con ese nombre");
  throw error;
};

/** Sucursales visibles para el usuario (las asignadas, salvo administradores). */
export function listBranchOptions(ctx: TenantContext) {
  return withTenant(ctx.tenantId, (tx) =>
    tx.branch.findMany({
      where: { tenantId: ctx.tenantId, status: "ACTIVE", ...(ctx.branchIds ? { id: { in: ctx.branchIds } } : {}) },
      select: { id: true, name: true, allowEarn: true, allowRedeem: true },
      orderBy: { name: "asc" },
    }),
  );
}

export function listBranches(ctx: TenantContext) {
  assertCan(ctx, "branches.view");
  const since = addDays(new Date(), -30);
  return withTenant(ctx.tenantId, async (tx) => {
    const scope = ctx.branchIds ? { id: { in: ctx.branchIds } } : {};
    const branches = await tx.branch.findMany({
      where: { tenantId: ctx.tenantId, ...scope },
      include: { staff: { include: { staff: { include: { member: { include: { role: true, user: { select: { name: true } } } } } } } } },
      orderBy: { createdAt: "asc" },
    });
    const stats = await tx.loyaltyTransaction.groupBy({
      by: ["branchId"],
      where: { tenantId: ctx.tenantId, createdAt: { gte: since }, status: "COMPLETED", type: { in: ["PURCHASE", "VISIT"] } },
      _count: true,
      _sum: { amount: true, points: true },
    });
    return branches.map((branch) => {
      const stat = stats.find((s) => s.branchId === branch.id);
      return {
        ...branch,
        operations: stat?._count ?? 0,
        sales: Number(stat?._sum.amount ?? 0),
        points: Number(stat?._sum.points ?? 0),
        team: branch.staff.map((s) => ({ name: s.staff.member.user.name, role: s.staff.member.role.code })),
      };
    });
  });
}

export function createBranch(ctx: TenantContext, input: BranchInput) {
  assertCan(ctx, "branches.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    await assertWithinLimit(tx, ctx.tenantId, "branches");
    const branch = await tx.branch.create({ data: { tenantId: ctx.tenantId, ...input } });
    await audit(tx, ctx, "branch.created", "branch", branch.id, { name: branch.name });
    return branch;
  }).catch(duplicateName);
}

export function updateBranch(ctx: TenantContext, branchId: string, input: BranchInput) {
  assertCan(ctx, "branches.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const current = await tx.branch.findFirst({ where: { id: branchId, tenantId: ctx.tenantId } });
    if (!current) throw notFound("La sucursal");
    if (current.status !== "ACTIVE" && input.status === "ACTIVE") await assertWithinLimit(tx, ctx.tenantId, "branches");
    if (current.status === "ACTIVE" && input.status !== "ACTIVE") {
      const active = await tx.branch.count({ where: { tenantId: ctx.tenantId, status: "ACTIVE" } });
      if (active <= 1) throw conflict("Debe quedar al menos una sucursal activa");
    }
    const branch = await tx.branch.update({ where: { id: branchId }, data: input });
    await audit(tx, ctx, "branch.updated", "branch", branchId, { name: branch.name, status: branch.status });
    return branch;
  }).catch(duplicateName);
}
