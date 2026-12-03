/**
 * Primitivas del libro de movimientos. Todo cambio de saldo pasa por postEntry,
 * siempre dentro de una transacción que ya bloqueó la cuenta (lockAccount).
 * Invariante: saldo de la cuenta = suma de lo restante en sus lotes.
 */
import type { LoyaltyAccount, LoyaltyProgram } from "@/generated/prisma/client";
import type { LedgerType } from "@/generated/prisma/enums";
import { Prisma, type Tx } from "@/lib/prisma";
import { AppError, conflict, notFound } from "@/lib/errors";
import { randomToken } from "@/lib/utils/crypto";

export type Decimal = Prisma.Decimal;
export const D = (value: ConstructorParameters<typeof Prisma.Decimal>[0]) => new Prisma.Decimal(value);

export type AccountState = LoyaltyAccount;

export async function getActiveProgram(tx: Tx, tenantId: string): Promise<LoyaltyProgram> {
  const program = await tx.loyaltyProgram.findFirst({ where: { tenantId, status: "ACTIVE" } });
  if (!program) throw conflict("El negocio no tiene un programa de fidelización activo");
  return program;
}

/** Obtiene (o crea) la cuenta del cliente y la bloquea hasta el final de la transacción. */
export async function lockAccount(tx: Tx, tenantId: string, customerId: string) {
  if (!(await tx.customer.findFirst({ where: { id: customerId, tenantId }, select: { id: true } }))) throw notFound("El cliente");
  const program = await getActiveProgram(tx, tenantId);
  await tx.loyaltyAccount.createMany({ data: [{ tenantId, customerId, programId: program.id }], skipDuplicates: true });
  await tx.$queryRaw`SELECT id FROM loyalty_accounts WHERE customer_id = ${customerId}::uuid AND program_id = ${program.id}::uuid FOR UPDATE`;
  const account = await tx.loyaltyAccount.findUniqueOrThrow({
    where: { customerId_programId: { customerId, programId: program.id } },
  });
  return { program, account };
}

type Entry = {
  transactionId: string;
  type: LedgerType;
  points: Decimal;
  visits?: number;
  description: string;
  userId: string | null;
  reference?: string | null;
  /** Crédito nuevo: crea un lote con este vencimiento. */
  expiresAt?: Date | null;
  /** Crédito que devuelve puntos: restaura los lotes consumidos por este movimiento. */
  restoreFrom?: string;
  /** Débito: consumir primero los lotes creados por estos movimientos. */
  preferLots?: string[];
};

export async function postEntry(tx: Tx, account: AccountState, entry: Entry) {
  const balance = account.balance.plus(entry.points);
  if (balance.isNegative()) throw new AppError("INSUFFICIENT_BALANCE", "Saldo insuficiente para esta operación");

  const row = await tx.loyaltyLedger.create({
    data: {
      tenantId: account.tenantId,
      accountId: account.id,
      customerId: account.customerId,
      transactionId: entry.transactionId,
      type: entry.type,
      points: entry.points,
      visits: entry.visits ?? 0,
      balanceAfter: balance,
      description: entry.description,
      userId: entry.userId,
      reference: entry.reference,
    },
  });

  if (entry.points.greaterThan(0)) {
    if (entry.restoreFrom) {
      const uses = await tx.pointLotUse.findMany({ where: { tenantId: account.tenantId, ledgerId: entry.restoreFrom } });
      for (const use of uses) {
        await tx.pointLot.update({ where: { id: use.lotId }, data: { remaining: { increment: use.points } } });
      }
    } else {
      await tx.pointLot.create({
        data: {
          tenantId: account.tenantId,
          accountId: account.id,
          ledgerId: row.id,
          original: entry.points,
          remaining: entry.points,
          expiresAt: entry.expiresAt ?? null,
        },
      });
    }
  } else if (entry.points.isNegative()) {
    await consumeLots(tx, account, row.id, entry.points.abs(), entry.preferLots);
  }

  account.balance = balance;
  return row;
}

/** FIFO por fecha de vencimiento (los que no vencen, al final). */
async function consumeLots(tx: Tx, account: AccountState, ledgerId: string, amount: Decimal, prefer: string[] = []) {
  const lots = await tx.pointLot.findMany({
    where: { tenantId: account.tenantId, accountId: account.id, remaining: { gt: 0 } },
    orderBy: [{ expiresAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });
  lots.sort((a, b) => Number(prefer.includes(b.ledgerId)) - Number(prefer.includes(a.ledgerId)));

  let pending = amount;
  for (const lot of lots) {
    if (pending.isZero()) break;
    const take = Prisma.Decimal.min(lot.remaining, pending);
    await tx.pointLot.update({ where: { id: lot.id }, data: { remaining: lot.remaining.minus(take) } });
    await tx.pointLotUse.create({ data: { tenantId: account.tenantId, ledgerId, lotId: lot.id, points: take } });
    pending = pending.minus(take);
  }
  if (!pending.isZero()) throw conflict("Inconsistencia entre saldo y lotes de puntos");
}

/** Descuenta los puntos vencidos de una cuenta ya bloqueada. Devuelve cuántos vencieron. */
export async function expireAccountLots(tx: Tx, account: AccountState, now = new Date()): Promise<Decimal> {
  const lots = await tx.pointLot.findMany({
    where: { tenantId: account.tenantId, accountId: account.id, remaining: { gt: 0 }, expiresAt: { lte: now } },
  });
  const total = lots.reduce((sum, lot) => sum.plus(lot.remaining), D(0));
  if (total.isZero()) return total;

  const key = `expiration:${randomToken(16)}`;
  const transaction = await tx.loyaltyTransaction.create({
    data: {
      tenantId: account.tenantId,
      accountId: account.id,
      customerId: account.customerId,
      type: "EXPIRATION",
      points: total.negated(),
      description: "Vencimiento de puntos",
      idempotencyKey: key,
      requestHash: key,
    },
  });
  await postEntry(tx, account, {
    transactionId: transaction.id,
    type: "EXPIRATION",
    points: total.negated(),
    description: "Vencimiento de puntos",
    userId: null,
    preferLots: lots.map((lot) => lot.ledgerId),
  });
  await tx.loyaltyAccount.update({ where: { id: account.id }, data: { balance: account.balance } });
  return total;
}

/** Recalcula el nivel según el criterio del programa y registra el cambio. */
export async function resolveTierId(tx: Tx, program: LoyaltyProgram, account: AccountState): Promise<string | null> {
  const tiers = await tx.loyaltyTier.findMany({
    where: { tenantId: account.tenantId, programId: program.id },
    orderBy: { threshold: "asc" },
  });
  const value = program.tierBasis === "LIFETIME_SPEND" ? account.lifetimeSpend : account.lifetimePoints;
  const next = tiers.filter((tier) => tier.threshold.lessThanOrEqualTo(value)).at(-1) ?? null;
  if ((next?.id ?? null) !== account.tierId) {
    const previous = tiers.find((tier) => tier.id === account.tierId);
    await tx.loyaltyTierHistory.create({
      data: { tenantId: account.tenantId, accountId: account.id, fromName: previous?.name ?? null, toName: next?.name ?? null },
    });
  }
  return next?.id ?? null;
}

export async function saveAccount(tx: Tx, program: LoyaltyProgram, account: AccountState) {
  account.tierId = await resolveTierId(tx, program, account);
  await tx.loyaltyAccount.update({
    where: { id: account.id },
    data: {
      balance: account.balance,
      lifetimePoints: account.lifetimePoints,
      lifetimeSpend: account.lifetimeSpend,
      visitCount: account.visitCount,
      visitProgress: account.visitProgress,
      tierId: account.tierId,
    },
  });
}
