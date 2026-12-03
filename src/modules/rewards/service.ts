import type { RedemptionStatus } from "@/generated/prisma/enums";
import { Prisma, withTenant, type Tx } from "@/lib/prisma";
import { assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { notFound } from "@/lib/errors";
import { parseLimaDate } from "@/lib/utils/format";
import type { RewardInput } from "@/lib/validations/loyalty";

export function listRewards(ctx: TenantContext) {
  assertCan(ctx, "rewards.view");
  return withTenant(ctx.tenantId, async (tx) => ({
    rewards: await tx.reward.findMany({
      where: { tenantId: ctx.tenantId },
      include: { branches: true, minTier: { select: { name: true } }, _count: { select: { redemptions: true } } },
      orderBy: [{ status: "asc" }, { pointsCost: "asc" }],
    }),
    tiers: await tx.loyaltyTier.findMany({ where: { tenantId: ctx.tenantId }, orderBy: { threshold: "asc" } }),
    branches: await tx.branch.findMany({ where: { tenantId: ctx.tenantId, status: "ACTIVE" }, select: { id: true, name: true } }),
  }));
}

async function checkReferences(tx: Tx, tenantId: string, input: RewardInput) {
  if (input.minTierId && !(await tx.loyaltyTier.findFirst({ where: { id: input.minTierId, tenantId } }))) {
    throw notFound("El nivel requerido");
  }
  const branchIds = [...new Set(input.branchIds)];
  if ((await tx.branch.count({ where: { tenantId, id: { in: branchIds } } })) !== branchIds.length) {
    throw notFound("Una de las sucursales");
  }
  return branchIds;
}

export function saveReward(ctx: TenantContext, input: RewardInput, rewardId?: string) {
  assertCan(ctx, "rewards.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const { tenantId } = ctx;
    const branchIds = await checkReferences(tx, tenantId, input);
    const { branchIds: _ignored, validFrom, validTo, pointsCost, ...rest } = input;
    void _ignored;
    const data = {
      ...rest,
      pointsCost: new Prisma.Decimal(pointsCost),
      validFrom: validFrom ? parseLimaDate(validFrom) : null,
      validTo: validTo ? parseLimaDate(validTo, true) : null,
      allBranches: branchIds.length === 0,
    };

    let id = rewardId;
    let stockDelta = input.stock ?? 0;
    if (id) {
      const rows = await tx.$queryRaw<{ stock: number | null }[]>`SELECT stock FROM rewards WHERE id = ${id}::uuid FOR UPDATE`;
      if (rows.length !== 1) throw notFound("La recompensa");
      stockDelta = (input.stock ?? 0) - (rows[0].stock ?? 0);
      await tx.reward.update({ where: { id }, data });
      await tx.rewardBranch.deleteMany({ where: { tenantId, rewardId: id } });
    } else {
      id = (await tx.reward.create({ data: { ...data, tenantId } })).id;
    }
    if (branchIds.length) {
      await tx.rewardBranch.createMany({ data: branchIds.map((branchId) => ({ tenantId, rewardId: id!, branchId })) });
    }
    if (input.stock !== null && stockDelta !== 0) {
      await tx.rewardStockMovement.create({
        data: {
          tenantId,
          rewardId: id,
          type: !rewardId ? "INITIAL" : stockDelta > 0 ? "RESTOCK" : "CORRECTION",
          quantity: stockDelta,
          userId: ctx.userId,
        },
      });
    }
    await audit(tx, ctx, rewardId ? "reward.updated" : "reward.created", "reward", id, { name: input.name });
    return { id };
  });
}

export function listRedemptions(ctx: TenantContext, filters: { status?: string; q?: string }) {
  assertCan(ctx, "redemptions.manage");
  const status = (["PENDING", "CONFIRMED", "EXPIRED", "CANCELLED"] as const).find((s) => s === filters.status);
  const q = filters.q?.trim();
  return withTenant(ctx.tenantId, (tx) =>
    tx.rewardRedemption.findMany({
      where: {
        tenantId: ctx.tenantId,
        ...(status ? { status: status as RedemptionStatus } : {}),
        ...(q
          ? { OR: [{ code: { contains: q.toUpperCase() } }, { customer: { phone: { contains: q } } }] }
          : {}),
      },
      include: {
        reward: { select: { name: true } },
        customer: { select: { id: true, firstName: true, lastName: true, phone: true } },
        branch: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  );
}
