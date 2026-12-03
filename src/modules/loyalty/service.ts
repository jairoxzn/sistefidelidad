/** Configuración del programa: datos generales, reglas versionadas y niveles. */
import { Prisma, withTenant, type Tx } from "@/lib/prisma";
import { assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { conflict, invalid, isUniqueViolation, notFound } from "@/lib/errors";
import type { ProgramInput, RuleInput, TierInput } from "@/lib/validations/loyalty";
import { getActiveProgram, resolveTierId } from "@/services/ledger";

export function getProgramConfig(ctx: TenantContext) {
  return withTenant(ctx.tenantId, async (tx) => {
    const { tenantId } = ctx;
    const program = await getActiveProgram(tx, tenantId);
    const rules = await tx.loyaltyRule.findMany({
      where: { tenantId, programId: program.id },
      include: { branches: true, visitReward: { select: { name: true } } },
      orderBy: { version: "desc" },
      take: 20,
    });
    const tiers = await tx.loyaltyTier.findMany({
      where: { tenantId, programId: program.id },
      include: { _count: { select: { accounts: true } } },
      orderBy: { threshold: "asc" },
    });
    const rewards = await tx.reward.findMany({
      where: { tenantId, status: "ACTIVE" },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    const branches = await tx.branch.findMany({ where: { tenantId, status: "ACTIVE" }, select: { id: true, name: true } });
    return { program, rules, current: rules.find((r) => !r.effectiveTo) ?? null, tiers, rewards, branches };
  });
}

async function recalculateTiers(tx: Tx, tenantId: string) {
  const program = await getActiveProgram(tx, tenantId);
  const accounts = await tx.loyaltyAccount.findMany({ where: { tenantId, programId: program.id } });
  for (const account of accounts) {
    const tierId = await resolveTierId(tx, program, account);
    if (tierId !== account.tierId) await tx.loyaltyAccount.update({ where: { id: account.id }, data: { tierId } });
  }
}

export function updateProgram(ctx: TenantContext, input: ProgramInput) {
  assertCan(ctx, "program.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const program = await getActiveProgram(tx, ctx.tenantId);
    await tx.loyaltyProgram.update({ where: { id: program.id }, data: input });
    if (program.tierBasis !== input.tierBasis) await recalculateTiers(tx, ctx.tenantId);
    await audit(tx, ctx, "program.updated", "program", program.id, input);
  });
}

/** Publica una nueva versión: las operaciones anteriores conservan la suya. */
export function publishRule(ctx: TenantContext, input: RuleInput) {
  assertCan(ctx, "program.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const { tenantId } = ctx;
    const program = await getActiveProgram(tx, tenantId);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${program.id}:rules`}))`;

    if (input.visitRewardId && !(await tx.reward.findFirst({ where: { id: input.visitRewardId, tenantId } }))) {
      throw notFound("El premio por visitas");
    }
    if (program.type !== "POINTS" && !input.visitRewardId) throw invalid("Seleccione el premio que se gana por visitas");
    const branchIds = [...new Set(input.branchIds)];
    if ((await tx.branch.count({ where: { tenantId, id: { in: branchIds } } })) !== branchIds.length) {
      throw notFound("Una de las sucursales");
    }

    const now = new Date();
    const last = await tx.loyaltyRule.findFirst({ where: { tenantId, programId: program.id }, orderBy: { version: "desc" } });
    await tx.loyaltyRule.updateMany({
      where: { tenantId, programId: program.id, effectiveTo: null },
      data: { effectiveTo: now },
    });
    const { branchIds: _ignored, ...values } = input;
    void _ignored;
    const rule = await tx.loyaltyRule.create({
      data: {
        ...values,
        tenantId,
        programId: program.id,
        version: (last?.version ?? 0) + 1,
        effectiveFrom: now,
        allBranches: branchIds.length === 0,
        createdById: ctx.userId,
      },
    });
    if (branchIds.length) {
      await tx.loyaltyRuleBranch.createMany({ data: branchIds.map((branchId) => ({ tenantId, ruleId: rule.id, branchId })) });
    }
    await audit(tx, ctx, "rule.published", "rule", rule.id, { version: rule.version });
    return rule;
  });
}

const duplicateTier = (error: unknown): never => {
  if (isUniqueViolation(error)) throw conflict("Ya existe un nivel con ese nombre o umbral");
  throw error;
};

export function saveTier(ctx: TenantContext, input: TierInput, tierId?: string) {
  assertCan(ctx, "program.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const { tenantId } = ctx;
    const program = await getActiveProgram(tx, tenantId);
    const data = { ...input, threshold: new Prisma.Decimal(input.threshold) };
    if (tierId) {
      const result = await tx.loyaltyTier.updateMany({ where: { id: tierId, tenantId }, data });
      if (result.count !== 1) throw notFound("El nivel");
    } else {
      await tx.loyaltyTier.create({ data: { ...data, tenantId, programId: program.id } });
    }
    await recalculateTiers(tx, tenantId);
    await audit(tx, ctx, tierId ? "tier.updated" : "tier.created", "tier", tierId, { name: input.name });
  }).catch(duplicateTier);
}

export function deleteTier(ctx: TenantContext, tierId: string) {
  assertCan(ctx, "program.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const { tenantId } = ctx;
    const tier = await tx.loyaltyTier.findFirst({ where: { id: tierId, tenantId }, include: { rewards: { take: 1 } } });
    if (!tier) throw notFound("El nivel");
    if (tier.rewards.length) throw conflict("Hay recompensas que requieren este nivel");
    await tx.loyaltyAccount.updateMany({ where: { tenantId, tierId }, data: { tierId: null } });
    await tx.loyaltyTier.delete({ where: { id: tierId } });
    await recalculateTiers(tx, tenantId);
    await audit(tx, ctx, "tier.deleted", "tier", tierId, { name: tier.name });
  });
}
