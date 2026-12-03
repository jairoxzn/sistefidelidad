/** Canjes: reserva atómica de puntos y stock, validación en caja y reversión. */
import { assertCan, type TenantContext } from "@/lib/context";
import { withTenant, type Tx } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { AppError, conflict, forbidden, isUniqueViolation, notFound } from "@/lib/errors";
import { randomCode, sha256 } from "@/lib/utils/crypto";
import { getPlatformSettings } from "@/lib/settings";
import { assertOperational } from "@/modules/subscriptions/service";
import { assertBranch, getActiveCustomer } from "@/services/guards";
import { D, expireAccountLots, lockAccount, postEntry, saveAccount, type AccountState, type Decimal } from "@/services/ledger";

const HOUR_MS = 3_600_000;
const VISIT_REWARD_DAYS = 30;

export type RedemptionResult = { redemptionId: string; code: string; duplicate: boolean; balance: string; expiresAt: Date };

const findReward = (tx: Tx, tenantId: string, rewardId: string) =>
  tx.reward.findFirst({ where: { id: rewardId, tenantId }, include: { branches: true, minTier: true } });

function assertRewardAtBranch(reward: { allBranches: boolean; branches: { branchId: string }[] }, branchId: string) {
  if (!reward.allBranches && !reward.branches.some((b) => b.branchId === branchId)) {
    throw conflict("La recompensa no está disponible en esta sucursal");
  }
}

/** Decremento condicional: dos canjes simultáneos no pueden tomar la última unidad. */
async function reserveStock(tx: Tx, tenantId: string, rewardId: string) {
  const result = await tx.reward.updateMany({
    where: { id: rewardId, tenantId, stock: { gte: 1 } },
    data: { stock: { decrement: 1 } },
  });
  return result.count === 1;
}

async function createRedemption(
  tx: Tx,
  ctx: TenantContext,
  data: {
    account: AccountState;
    reward: { id: string; name: string };
    transactionId: string;
    pointsSpent: Decimal;
    stockReserved: boolean;
    expiresAt: Date;
    source: "POINTS" | "VISITS";
    branchId?: string | null;
  },
) {
  const { tenantId } = ctx;
  const redemption = await tx.rewardRedemption.create({
    data: {
      tenantId,
      customerId: data.account.customerId,
      accountId: data.account.id,
      rewardId: data.reward.id,
      transactionId: data.transactionId,
      branchId: data.branchId,
      source: data.source,
      code: randomCode(8),
      pointsSpent: data.pointsSpent,
      stockReserved: data.stockReserved,
      expiresAt: data.expiresAt,
    },
  });
  await tx.rewardRedemptionItem.create({
    data: { tenantId, redemptionId: redemption.id, rewardId: data.reward.id, rewardName: data.reward.name, unitPoints: data.pointsSpent },
  });
  if (data.stockReserved) {
    await tx.rewardStockMovement.create({
      data: { tenantId, rewardId: data.reward.id, redemptionId: redemption.id, type: "RESERVE", quantity: -1, userId: ctx.userId },
    });
  }
  return redemption;
}

/** Premio ganado por completar visitas: sin costo en puntos. */
export async function grantVisitReward(tx: Tx, ctx: TenantContext, account: AccountState, rewardId: string, transactionId: string) {
  const reward = await findReward(tx, ctx.tenantId, rewardId);
  if (!reward) return null;
  // El cliente ya cumplió las visitas: el premio se otorga aunque no quede stock reservable.
  const stockReserved = reward.stock != null && (await reserveStock(tx, ctx.tenantId, reward.id));
  const redemption = await createRedemption(tx, ctx, {
    account,
    reward,
    transactionId,
    pointsSpent: D(0),
    stockReserved,
    expiresAt: new Date(Date.now() + VISIT_REWARD_DAYS * 24 * HOUR_MS),
    source: "VISITS",
  });
  return { name: reward.name, code: redemption.code };
}

export async function requestRedemption(
  ctx: TenantContext,
  input: { customerId: string; rewardId: string; branchId?: string | null; idempotencyKey: string },
): Promise<RedemptionResult> {
  // El cliente (portal) solo puede canjear para sí mismo: el llamador fija customerId desde la sesión.
  if (!ctx.permissions.has("portal.access")) assertCan(ctx, "redemptions.manage");
  const requestHash = sha256(JSON.stringify(["REDEMPTION", input.customerId, input.rewardId]));

  try {
    return await withTenant(ctx.tenantId, async (tx) => {
      const { tenantId } = ctx;
      const { program, account } = await lockAccount(tx, tenantId, input.customerId);
      const existing = await tx.loyaltyTransaction.findUnique({
        where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: input.idempotencyKey } },
        include: { redemptions: true },
      });
      if (existing) {
        const redemption = existing.redemptions[0];
        if (existing.requestHash !== requestHash || !redemption) throw conflict("La clave de idempotencia ya se usó");
        return {
          redemptionId: redemption.id,
          code: redemption.code,
          duplicate: true,
          balance: account.balance.toString(),
          expiresAt: redemption.expiresAt,
        };
      }

      await assertOperational(tx, tenantId);
      await getActiveCustomer(tx, tenantId, input.customerId);
      await expireAccountLots(tx, account);

      const reward = await findReward(tx, tenantId, input.rewardId);
      if (!reward) throw notFound("La recompensa");
      const now = new Date();
      if (reward.status !== "ACTIVE") throw conflict("La recompensa no está activa");
      if ((reward.validFrom && now < reward.validFrom) || (reward.validTo && now > reward.validTo)) {
        throw conflict("La recompensa está fuera de vigencia");
      }
      if (reward.minTier) {
        const value = program.tierBasis === "LIFETIME_SPEND" ? account.lifetimeSpend : account.lifetimePoints;
        if (value.lessThan(reward.minTier.threshold)) throw conflict(`Requiere nivel ${reward.minTier.name}`);
      }
      if (input.branchId) {
        await assertBranch(tx, ctx, input.branchId, "redeem");
        assertRewardAtBranch(reward, input.branchId);
      }
      if (account.balance.lessThan(reward.pointsCost)) {
        throw new AppError("INSUFFICIENT_BALANCE", "No tiene puntos suficientes para este canje");
      }
      const stockReserved = reward.stock != null;
      if (stockReserved && !(await reserveStock(tx, tenantId, reward.id))) {
        throw new AppError("OUT_OF_STOCK", "La recompensa se agotó");
      }

      const { redemptionHours } = await getPlatformSettings(tx);
      const transaction = await tx.loyaltyTransaction.create({
        data: {
          tenantId,
          accountId: account.id,
          customerId: input.customerId,
          branchId: input.branchId,
          userId: ctx.userId,
          type: "REDEMPTION",
          points: reward.pointsCost.negated(),
          description: `Canje: ${reward.name}`,
          idempotencyKey: input.idempotencyKey,
          requestHash,
        },
      });
      await postEntry(tx, account, {
        transactionId: transaction.id,
        type: "REDEEM",
        points: reward.pointsCost.negated(),
        description: `Canje: ${reward.name}`,
        userId: ctx.userId,
      });
      const redemption = await createRedemption(tx, ctx, {
        account,
        reward,
        transactionId: transaction.id,
        pointsSpent: reward.pointsCost,
        stockReserved,
        expiresAt: new Date(now.getTime() + redemptionHours * HOUR_MS),
        source: "POINTS",
        branchId: input.branchId,
      });
      await saveAccount(tx, program, account);
      await audit(tx, ctx, "redemption.requested", "redemption", redemption.id, { reward: reward.name });

      return {
        redemptionId: redemption.id,
        code: redemption.code,
        duplicate: false,
        balance: account.balance.toString(),
        expiresAt: redemption.expiresAt,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("La operación ya fue registrada");
    throw error;
  }
}

/**
 * Cancela o vence un canje pendiente: devuelve puntos y stock.
 * La cuenta debe estar bloqueada por el llamador.
 */
export async function releaseRedemption(
  tx: Tx,
  ctx: TenantContext,
  redemptionId: string,
  status: "CANCELLED" | "EXPIRED",
  account: AccountState,
) {
  const { tenantId } = ctx;
  const redemption = await tx.rewardRedemption.findFirstOrThrow({
    where: { id: redemptionId, tenantId },
    include: { reward: true },
  });
  if (redemption.status !== "PENDING") throw conflict("El canje ya no está pendiente");

  await tx.rewardRedemption.update({ where: { id: redemption.id }, data: { status, cancelledAt: new Date() } });
  if (redemption.stockReserved) {
    await tx.reward.updateMany({ where: { id: redemption.rewardId, tenantId, stock: { not: null } }, data: { stock: { increment: 1 } } });
    await tx.rewardStockMovement.create({
      data: { tenantId, rewardId: redemption.rewardId, redemptionId: redemption.id, type: "RELEASE", quantity: 1, userId: ctx.userId },
    });
  }

  if (redemption.pointsSpent.greaterThan(0)) {
    const debit = await tx.loyaltyLedger.findFirstOrThrow({
      where: { tenantId, transactionId: redemption.transactionId, type: "REDEEM" },
    });
    const description = `${status === "EXPIRED" ? "Canje vencido" : "Canje cancelado"}: ${redemption.reward.name}`;
    const key = `release:${redemption.id}`;
    const transaction = await tx.loyaltyTransaction.create({
      data: {
        tenantId,
        accountId: account.id,
        customerId: account.customerId,
        userId: ctx.userId,
        type: "REVERSAL",
        points: redemption.pointsSpent,
        description,
        idempotencyKey: key,
        requestHash: key,
        reversesId: redemption.transactionId,
      },
    });
    await postEntry(tx, account, {
      transactionId: transaction.id,
      type: "REVERSAL",
      points: redemption.pointsSpent,
      description,
      userId: ctx.userId,
      reference: redemption.code,
      restoreFrom: debit.id,
    });
    await tx.loyaltyTransaction.update({ where: { id: redemption.transactionId }, data: { status: "REVERSED" } });
    await tx.loyaltyAccount.update({ where: { id: account.id }, data: { balance: account.balance } });
  }
  await audit(tx, ctx, `redemption.${status.toLowerCase()}`, "redemption", redemption.id);
}

/** El personal entrega el premio. Si ya venció, se devuelven los puntos. */
export async function confirmRedemption(ctx: TenantContext, input: { redemptionId: string; branchId: string }) {
  assertCan(ctx, "redemptions.manage");
  const outcome = await withTenant(ctx.tenantId, async (tx) => {
    const { tenantId } = ctx;
    const found = await tx.rewardRedemption.findFirst({ where: { id: input.redemptionId, tenantId } });
    if (!found) throw notFound("El canje");
    const { program, account } = await lockAccount(tx, tenantId, found.customerId);
    const redemption = await tx.rewardRedemption.findFirstOrThrow({
      where: { id: found.id, tenantId },
      include: { reward: { include: { branches: true } } },
    });
    if (redemption.status !== "PENDING") throw conflict("El canje ya no está pendiente");
    if (redemption.expiresAt <= new Date()) {
      await releaseRedemption(tx, ctx, redemption.id, "EXPIRED", account);
      await saveAccount(tx, program, account);
      return "expired" as const;
    }
    await assertOperational(tx, tenantId);
    await assertBranch(tx, ctx, input.branchId, "redeem");
    assertRewardAtBranch(redemption.reward, input.branchId);
    await tx.rewardRedemption.update({
      where: { id: redemption.id },
      data: { status: "CONFIRMED", confirmedAt: new Date(), confirmedById: ctx.userId, branchId: input.branchId },
    });
    await audit(tx, ctx, "redemption.confirmed", "redemption", redemption.id, { reward: redemption.reward.name });
    return "confirmed" as const;
  });
  if (outcome === "expired") throw conflict("El código venció. Los puntos fueron devueltos al cliente.");
}

/** customerId restringe la cancelación al propio cliente (portal). */
export function cancelRedemption(ctx: TenantContext, redemptionId: string, customerId?: string) {
  if (customerId === undefined) assertCan(ctx, "redemptions.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const found = await tx.rewardRedemption.findFirst({ where: { id: redemptionId, tenantId: ctx.tenantId } });
    if (!found) throw notFound("El canje");
    if (customerId !== undefined && (found.customerId !== customerId || found.source !== "POINTS")) throw forbidden();
    const { program, account } = await lockAccount(tx, ctx.tenantId, found.customerId);
    await releaseRedemption(tx, ctx, found.id, "CANCELLED", account);
    await saveAccount(tx, program, account);
  });
}

export async function expireRedemptions(tenantId: string, now = new Date()): Promise<number> {
  const due = await withTenant(tenantId, (tx) =>
    tx.rewardRedemption.findMany({
      where: { tenantId, status: "PENDING", expiresAt: { lte: now } },
      select: { id: true, customerId: true },
      take: 500,
    }),
  );
  const system: TenantContext = {
    tenantId,
    userId: null,
    actorName: "Sistema",
    role: "BUSINESS_ADMIN",
    permissions: new Set(),
    branchIds: null,
  };
  let count = 0;
  for (const item of due) {
    count += await withTenant(tenantId, async (tx) => {
      const { program, account } = await lockAccount(tx, tenantId, item.customerId);
      const current = await tx.rewardRedemption.findFirstOrThrow({ where: { id: item.id, tenantId } });
      if (current.status !== "PENDING") return 0;
      await releaseRedemption(tx, system, item.id, "EXPIRED", account);
      await saveAccount(tx, program, account);
      return 1;
    });
  }
  return count;
}
