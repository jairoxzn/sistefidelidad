/**
 * Motor de fidelización. Los puntos se calculan solo aquí, con la regla vigente.
 * Cada operación: transacción de BD + bloqueo de la cuenta + clave de idempotencia.
 */
import type { LoyaltyRule, LoyaltyTransaction } from "@/generated/prisma/client";
import { withTenant, type Tx } from "@/lib/prisma";
import { assertBranchScope, assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { AppError, conflict, invalid, isUniqueViolation, notFound } from "@/lib/errors";
import { addDays, startOfLimaDay } from "@/lib/utils/format";
import { sha256 } from "@/lib/utils/crypto";
import { assertOperational } from "@/modules/subscriptions/service";
import { D, expireAccountLots, lockAccount, postEntry, saveAccount, type AccountState, type Decimal } from "@/services/ledger";
import { calculatePurchasePoints, campaignBonuses, matchesCampaign, type PurchaseFacts } from "@/services/loyalty-math";
import { grantVisitReward, releaseRedemption } from "@/services/redemption-service";
import { assertBranch, getActiveCustomer } from "@/services/guards";

export type OperationResult = {
  transactionId: string;
  duplicate: boolean;
  points: string;
  balance: string;
  visitProgress: number;
  reward: { name: string; code: string } | null;
};

async function currentRule(tx: Tx, tenantId: string, programId: string, branchId: string) {
  const rule = await tx.loyaltyRule.findFirst({
    where: { tenantId, programId, effectiveTo: null },
    include: { branches: true },
  });
  if (!rule) throw conflict("El programa no tiene reglas configuradas");
  if (!rule.allBranches && !rule.branches.some((b) => b.branchId === branchId)) {
    throw conflict("La sucursal no participa en el programa");
  }
  return rule;
}

async function replay(tx: Tx, existing: LoyaltyTransaction, requestHash: string, account: AccountState): Promise<OperationResult> {
  if (existing.requestHash !== requestHash || existing.accountId !== account.id) {
    throw conflict("La clave de idempotencia ya se usó para otra operación");
  }
  const redemption = await tx.rewardRedemption.findFirst({
    where: { tenantId: existing.tenantId, transactionId: existing.id },
    include: { reward: true },
  });
  return {
    transactionId: existing.id,
    duplicate: true,
    points: existing.points.toString(),
    balance: account.balance.toString(),
    visitProgress: account.visitProgress,
    reward: redemption ? { name: redemption.reward.name, code: redemption.code } : null,
  };
}

const findByKey = (tx: Tx, tenantId: string, idempotencyKey: string) =>
  tx.loyaltyTransaction.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey } } });

async function guardDuplicate<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("La operación ya fue registrada");
    throw error;
  }
}

const expiryFor = (rule: LoyaltyRule | null, now: Date) =>
  rule?.pointsExpireDays ? addDays(now, rule.pointsExpireDays) : null;

const clampZero = (value: Decimal) => (value.isNegative() ? D(0) : value);

async function eligibleCampaigns(tx: Tx, tenantId: string, customerId: string, facts: PurchaseFacts) {
  const campaigns = await tx.campaign.findMany({
    where: { tenantId, status: "ACTIVE", startsAt: { lte: facts.now }, endsAt: { gte: facts.now } },
    orderBy: { createdAt: "asc" },
  });
  const eligible = [];
  for (const campaign of campaigns) {
    if (!matchesCampaign(campaign, facts)) continue;
    if (campaign.maxTotalUses != null) {
      // Serializa el cupo global entre clientes distintos.
      await tx.$queryRaw`SELECT id FROM campaigns WHERE id = ${campaign.id}::uuid FOR UPDATE`;
      const total = await tx.campaignParticipant.count({ where: { tenantId, campaignId: campaign.id, revokedAt: null } });
      if (total >= campaign.maxTotalUses) continue;
    }
    const onceOnly = campaign.type === "BIRTHDAY" || campaign.type === "FIRST_PURCHASE" ? 1 : null;
    const maxPerCustomer = campaign.maxUsesPerCustomer ?? onceOnly;
    if (maxPerCustomer != null) {
      const used = await tx.campaignParticipant.count({
        where: { tenantId, campaignId: campaign.id, customerId, revokedAt: null },
      });
      if (used >= maxPerCustomer) continue;
    }
    eligible.push(campaign);
  }
  return eligible;
}

export function registerPurchase(
  ctx: TenantContext,
  input: { customerId: string; branchId: string; amount: number; reference?: string | null; idempotencyKey: string },
): Promise<OperationResult> {
  assertCan(ctx, "operations.register");
  const amount = D(input.amount);
  if (!amount.greaterThan(0)) throw invalid("El monto debe ser mayor a cero");
  const requestHash = sha256(JSON.stringify(["PURCHASE", input.customerId, input.branchId, amount.toFixed(2), input.reference ?? null]));

  return guardDuplicate(() =>
    withTenant(ctx.tenantId, async (tx) => {
      const { tenantId } = ctx;
      const { program, account } = await lockAccount(tx, tenantId, input.customerId);
      const existing = await findByKey(tx, tenantId, input.idempotencyKey);
      if (existing) return replay(tx, existing, requestHash, account);

      await assertOperational(tx, tenantId);
      await assertBranch(tx, ctx, input.branchId, "earn");
      const customer = await getActiveCustomer(tx, tenantId, input.customerId);
      const rule = await currentRule(tx, tenantId, program.id, input.branchId);
      const now = new Date();

      const earnsPoints = program.type !== "VISITS";
      const { base, bonus } = earnsPoints ? calculatePurchasePoints(amount, rule) : { base: D(0), bonus: D(0) };
      const bonuses = earnsPoints
        ? campaignBonuses(
            base,
            await eligibleCampaigns(tx, tenantId, customer.id, {
              amount,
              now,
              birthDate: customer.birthDate,
              lastActivityAt: customer.lastActivityAt,
              previousPurchases: await tx.loyaltyTransaction.count({
                where: { tenantId, customerId: customer.id, type: "PURCHASE", status: "COMPLETED" },
              }),
            }),
          )
        : [];
      const total = bonuses.reduce((sum, b) => sum.plus(b.points), base.plus(bonus));

      const transaction = await tx.loyaltyTransaction.create({
        data: {
          tenantId,
          accountId: account.id,
          customerId: customer.id,
          branchId: input.branchId,
          ruleId: rule.id,
          userId: ctx.userId,
          type: "PURCHASE",
          amount,
          points: total,
          description: `Compra de S/ ${amount.toFixed(2)}`,
          reference: input.reference,
          idempotencyKey: input.idempotencyKey,
          requestHash,
        },
      });

      const common = { transactionId: transaction.id, userId: ctx.userId, reference: input.reference, expiresAt: expiryFor(rule, now) };
      await postEntry(tx, account, { ...common, type: "EARN", points: base, description: `Compra de S/ ${amount.toFixed(2)}` });
      if (bonus.greaterThan(0)) {
        await postEntry(tx, account, { ...common, type: "BONUS", points: bonus, description: "Puntos adicionales por monto" });
      }
      for (const campaignBonus of bonuses) {
        await postEntry(tx, account, { ...common, type: "BONUS", points: campaignBonus.points, description: `Campaña: ${campaignBonus.name}` });
        await tx.campaignParticipant.create({
          data: {
            tenantId,
            campaignId: campaignBonus.campaignId,
            customerId: customer.id,
            transactionId: transaction.id,
            bonusPoints: campaignBonus.points,
          },
        });
      }

      account.lifetimeSpend = account.lifetimeSpend.plus(amount);
      account.lifetimePoints = account.lifetimePoints.plus(total);
      await saveAccount(tx, program, account);
      await tx.customer.update({ where: { id: customer.id }, data: { lastActivityAt: now } });
      await audit(tx, ctx, "operation.purchase", "transaction", transaction.id, {
        amount: amount.toFixed(2),
        points: total.toString(),
      });

      return {
        transactionId: transaction.id,
        duplicate: false,
        points: total.toString(),
        balance: account.balance.toString(),
        visitProgress: account.visitProgress,
        reward: null,
      };
    }),
  );
}

export function registerVisit(
  ctx: TenantContext,
  input: { customerId: string; branchId: string; idempotencyKey: string },
): Promise<OperationResult> {
  assertCan(ctx, "operations.register");
  const requestHash = sha256(JSON.stringify(["VISIT", input.customerId, input.branchId]));

  return guardDuplicate(() =>
    withTenant(ctx.tenantId, async (tx) => {
      const { tenantId } = ctx;
      const { program, account } = await lockAccount(tx, tenantId, input.customerId);
      const existing = await findByKey(tx, tenantId, input.idempotencyKey);
      if (existing) return replay(tx, existing, requestHash, account);

      await assertOperational(tx, tenantId);
      if (program.type === "POINTS") throw conflict("El programa no acumula visitas");
      await assertBranch(tx, ctx, input.branchId, "earn");
      const customer = await getActiveCustomer(tx, tenantId, input.customerId);
      const rule = await currentRule(tx, tenantId, program.id, input.branchId);
      const now = new Date();

      const today = await tx.loyaltyTransaction.count({
        where: { tenantId, customerId: customer.id, type: "VISIT", status: "COMPLETED", createdAt: { gte: startOfLimaDay(now) } },
      });
      if (today >= rule.maxVisitsPerDay) {
        throw new AppError("LIMIT_REACHED", `Límite de ${rule.maxVisitsPerDay} visita(s) por día alcanzado`);
      }

      const transaction = await tx.loyaltyTransaction.create({
        data: {
          tenantId,
          accountId: account.id,
          customerId: customer.id,
          branchId: input.branchId,
          ruleId: rule.id,
          userId: ctx.userId,
          type: "VISIT",
          visits: 1,
          description: "Visita registrada",
          idempotencyKey: input.idempotencyKey,
          requestHash,
        },
      });
      await postEntry(tx, account, {
        transactionId: transaction.id,
        type: "EARN",
        points: D(0),
        visits: 1,
        description: "Visita registrada",
        userId: ctx.userId,
      });

      account.visitCount += 1;
      account.visitProgress += 1;
      let reward: OperationResult["reward"] = null;
      if (account.visitProgress >= rule.visitsRequired) {
        account.visitProgress = 0;
        if (rule.visitRewardId) {
          reward = await grantVisitReward(tx, ctx, account, rule.visitRewardId, transaction.id);
        }
      }
      await saveAccount(tx, program, account);
      await tx.customer.update({ where: { id: customer.id }, data: { lastActivityAt: now } });
      await audit(tx, ctx, "operation.visit", "transaction", transaction.id);

      return {
        transactionId: transaction.id,
        duplicate: false,
        points: "0",
        balance: account.balance.toString(),
        visitProgress: account.visitProgress,
        reward,
      };
    }),
  );
}

/** Ajuste administrativo auditado (positivo o negativo). */
export function adjustPoints(
  ctx: TenantContext,
  input: { customerId: string; points: number; reason: string; idempotencyKey: string },
): Promise<OperationResult> {
  assertCan(ctx, "operations.adjust");
  const points = D(input.points);
  if (points.isZero()) throw invalid("El ajuste no puede ser cero");
  const requestHash = sha256(JSON.stringify(["ADJUSTMENT", input.customerId, points.toFixed(2), input.reason]));

  return guardDuplicate(() =>
    withTenant(ctx.tenantId, async (tx) => {
      const { tenantId } = ctx;
      const { program, account } = await lockAccount(tx, tenantId, input.customerId);
      const existing = await findByKey(tx, tenantId, input.idempotencyKey);
      if (existing) return replay(tx, existing, requestHash, account);

      await assertOperational(tx, tenantId);
      await getActiveCustomer(tx, tenantId, input.customerId);
      await expireAccountLots(tx, account);
      const rule = await tx.loyaltyRule.findFirst({ where: { tenantId, programId: program.id, effectiveTo: null } });

      const transaction = await tx.loyaltyTransaction.create({
        data: {
          tenantId,
          accountId: account.id,
          customerId: input.customerId,
          userId: ctx.userId,
          ruleId: rule?.id,
          type: "ADJUSTMENT",
          points,
          description: input.reason,
          idempotencyKey: input.idempotencyKey,
          requestHash,
        },
      });
      await postEntry(tx, account, {
        transactionId: transaction.id,
        type: "ADJUSTMENT",
        points,
        description: input.reason,
        userId: ctx.userId,
        expiresAt: expiryFor(rule, new Date()),
      });
      if (points.greaterThan(0)) account.lifetimePoints = account.lifetimePoints.plus(points);
      await saveAccount(tx, program, account);
      await audit(tx, ctx, "operation.adjustment", "transaction", transaction.id, { points: points.toString(), reason: input.reason });

      return {
        transactionId: transaction.id,
        duplicate: false,
        points: points.toString(),
        balance: account.balance.toString(),
        visitProgress: account.visitProgress,
        reward: null,
      };
    }),
  );
}

/** Corrige una operación confirmada con movimientos compensatorios; nunca la borra. */
export function reverseTransaction(
  ctx: TenantContext,
  input: { transactionId: string; reason: string; kind: "REVERSAL" | "REFUND" },
): Promise<{ transactionId: string; balance: string }> {
  assertCan(ctx, "operations.reverse");

  return guardDuplicate(() =>
    withTenant(ctx.tenantId, async (tx) => {
      const { tenantId } = ctx;
      const found = await tx.loyaltyTransaction.findFirst({ where: { id: input.transactionId, tenantId } });
      if (!found) throw notFound("La operación");
      const { program, account } = await lockAccount(tx, tenantId, found.customerId);
      // Se relee tras el bloqueo para que dos reversiones simultáneas no pasen ambas.
      const original = await tx.loyaltyTransaction.findFirstOrThrow({
        where: { id: found.id, tenantId },
        include: { entries: { orderBy: { seq: "asc" } }, redemptions: true, rule: true },
      });
      if (original.branchId) assertBranchScope(ctx, original.branchId);
      if (!["PURCHASE", "VISIT", "ADJUSTMENT", "BONUS"].includes(original.type)) {
        throw conflict("Este tipo de operación no se puede revertir (los canjes se cancelan desde Canjes)");
      }
      if (input.kind === "REFUND" && original.type !== "PURCHASE") throw conflict("Solo las compras admiten devolución");
      if (original.status === "REVERSED") throw conflict("La operación ya fue revertida");
      if (original.accountId !== account.id) throw conflict("La operación pertenece a un programa anterior");

      if (original.redemptions.some((r) => r.status === "CONFIRMED")) {
        throw conflict("La visita generó un premio que ya fue entregado");
      }
      for (const redemption of original.redemptions.filter((r) => r.status === "PENDING")) {
        await releaseRedemption(tx, ctx, redemption.id, "CANCELLED", account);
      }

      await expireAccountLots(tx, account);
      const net = original.entries.reduce((sum: Decimal, e) => sum.plus(e.points), D(0));
      // Lo que de esa operación ya venció salió del saldo: no se descuenta otra vez.
      const expired = await tx.pointLotUse.aggregate({
        where: {
          tenantId,
          lot: { ledgerId: { in: original.entries.map((e) => e.id) } },
          ledger: { type: "EXPIRATION" },
        },
        _sum: { points: true },
      });
      const toRemove = net.greaterThan(0) ? net.minus(expired._sum.points ?? 0) : net;
      if (toRemove.greaterThan(account.balance)) {
        throw new AppError("INSUFFICIENT_BALANCE", "El cliente ya usó parte de esos puntos: no se puede revertir sin dejar saldo negativo");
      }

      const label = input.kind === "REFUND" ? "Devolución" : "Reversión";
      const key = `reversal:${original.id}`;
      const reversal = await tx.loyaltyTransaction.create({
        data: {
          tenantId,
          accountId: account.id,
          customerId: original.customerId,
          branchId: original.branchId,
          userId: ctx.userId,
          type: input.kind,
          amount: original.amount,
          points: toRemove.negated(),
          visits: -original.visits,
          description: `${label}: ${input.reason}`,
          idempotencyKey: key,
          requestHash: key,
          reversesId: original.id,
        },
      });

      await postEntry(tx, account, {
        transactionId: reversal.id,
        type: input.kind,
        points: toRemove.negated(),
        visits: -original.visits,
        description: `${label}: ${input.reason}`,
        userId: ctx.userId,
        reference: original.id,
        preferLots: original.entries.map((e) => e.id),
        restoreFrom: toRemove.isNegative() ? original.entries.find((e) => e.points.isNegative())?.id : undefined,
      });

      await tx.loyaltyTransaction.update({ where: { id: original.id }, data: { status: "REVERSED" } });
      await tx.campaignParticipant.updateMany({
        where: { tenantId, transactionId: original.id },
        data: { revokedAt: new Date() },
      });

      if (net.greaterThan(0)) account.lifetimePoints = clampZero(account.lifetimePoints.minus(net));
      if (original.type === "PURCHASE") account.lifetimeSpend = clampZero(account.lifetimeSpend.minus(original.amount));
      if (original.type === "VISIT") {
        account.visitCount = Math.max(0, account.visitCount - 1);
        // Si esa visita completó el ciclo, el progreso vuelve a un paso antes del premio.
        account.visitProgress =
          original.redemptions.length > 0
            ? Math.max(0, (original.rule?.visitsRequired ?? 1) - 1)
            : Math.max(0, account.visitProgress - 1);
      }
      await saveAccount(tx, program, account);
      await audit(tx, ctx, `operation.${input.kind.toLowerCase()}`, "transaction", reversal.id, {
        original: original.id,
        reason: input.reason,
      });
      return { transactionId: reversal.id, balance: account.balance.toString() };
    }),
  );
}

/** Vencimiento masivo de un negocio (tarea programada). Cada cuenta en su propia transacción. */
export async function expirePoints(tenantId: string, now = new Date()): Promise<number> {
  const due = await withTenant(tenantId, (tx) =>
    tx.pointLot.findMany({
      where: { tenantId, remaining: { gt: 0 }, expiresAt: { lte: now } },
      distinct: ["accountId"],
      select: { accountId: true },
      take: 500,
    }),
  );
  let expired = 0;
  for (const { accountId } of due) {
    const total = await withTenant(tenantId, async (tx) => {
      await tx.$queryRaw`SELECT id FROM loyalty_accounts WHERE id = ${accountId}::uuid FOR UPDATE`;
      const account = await tx.loyaltyAccount.findUniqueOrThrow({ where: { id: accountId } });
      return expireAccountLots(tx, account, now);
    });
    if (total.greaterThan(0)) expired += 1;
  }
  return expired;
}
