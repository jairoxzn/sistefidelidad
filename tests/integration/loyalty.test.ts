import { beforeAll, describe, expect, it } from "vitest";
import { db, withTenant } from "@/lib/prisma";
import { verifyPassword } from "@/lib/utils/crypto";
import { addDays } from "@/lib/utils/format";
import { publishRule, saveTier } from "@/modules/loyalty/service";
import { saveReward } from "@/modules/rewards/service";
import { saveCampaign } from "@/modules/campaigns/service";
import { customerContext } from "@/modules/portal/service";
import { adjustPoints, expirePoints, registerPurchase, registerVisit, reverseTransaction } from "@/services/loyalty-engine";
import { cancelRedemption, confirmRedemption, expireRedemptions, requestRedemption } from "@/services/redemption-service";
import { qrPayload, regenerateCard, resolveQr } from "@/services/qr-service";
import { getAccount, key, ledgerInvariant, newCustomer, reward, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

const baseRule = {
  amountPerUnit: 10,
  pointsPerUnit: 1,
  minPurchaseAmount: 0,
  bonusMinAmount: null,
  bonusPoints: 0,
  pointsExpireDays: null,
  visitsRequired: 3,
  maxVisitsPerDay: 1,
  visitRewardId: null,
  conditions: null,
  branchIds: [] as string[],
};

let t: Tenant;
const purchase = (customerId: string, amount: number, idempotencyKey = key()) =>
  registerPurchase(t.admin, { customerId, branchId: t.branch.id, amount, idempotencyKey });

beforeAll(async () => {
  t = await setupTenant("Motor");
});

describe("alta de empresa, usuarios y clientes", () => {
  it("1-2. crea la empresa con administrador, sucursal, programa, regla y prueba", async () => {
    expect(t.tenant.slug).toMatch(/^motor-/);
    const user = await db.user.findUniqueOrThrow({ where: { id: t.user.id }, include: { memberships: { include: { role: true } } } });
    expect(user.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(user.passwordHash, "Secreta123")).toBe(true);
    expect(user.memberships[0].role.code).toBe("BUSINESS_ADMIN");
    const sub = await db.subscription.findUniqueOrThrow({ where: { tenantId: t.tenant.id } });
    expect(sub.status).toBe("TRIALING");
    expect(await db.loyaltyRule.count({ where: { tenantId: t.tenant.id } })).toBe(1);
  });

  it("3. crea clientes con tarjeta y cuenta; rechaza teléfono repetido", async () => {
    const customer = await newCustomer(t.admin);
    expect(await db.customerCard.count({ where: { customerId: customer.id, status: "ACTIVE" } })).toBe(1);
    expect(Number((await getAccount(customer.id)).balance)).toBe(0);
    const { createCustomer } = await import("@/modules/customers/service");
    await expect(
      createCustomer(t.admin, {
        firstName: "Otro", lastName: "Cliente", phone: customer.phone, email: null, documentId: null,
        birthDate: null, status: "ACTIVE", consentEmail: false, consentWhatsapp: false,
      }),
    ).rejects.toThrow(/teléfono/);
  });
});

describe("motor de fidelización", () => {
  it("4-5. registra una compra y calcula puntos en el servidor", async () => {
    const customer = await newCustomer(t.admin);
    const result = await purchase(customer.id, 100);
    expect(Number(result.points)).toBe(10);
    expect(await ledgerInvariant(customer.id)).toEqual({ balance: 10, ledger: 10, lots: 10 });
  });

  it("10. no duplica operaciones con la misma clave, ni en paralelo", async () => {
    const customer = await newCustomer(t.admin);
    const idempotencyKey = key();
    const results = await Promise.all([purchase(customer.id, 50, idempotencyKey), purchase(customer.id, 50, idempotencyKey)]);
    expect(results.map((r) => r.duplicate).sort()).toEqual([false, true]);
    expect((await purchase(customer.id, 50, idempotencyKey)).duplicate).toBe(true);
    expect((await ledgerInvariant(customer.id)).balance).toBe(5);
    await expect(purchase(customer.id, 80, idempotencyKey)).rejects.toThrow(/idempotencia/);
  });

  it("11. impide saldos negativos y el ledger es inmutable", async () => {
    const customer = await newCustomer(t.admin);
    await purchase(customer.id, 30);
    await expect(
      adjustPoints(t.admin, { customerId: customer.id, points: -10, reason: "Prueba negativa", idempotencyKey: key() }),
    ).rejects.toThrow(/Saldo insuficiente/);
    expect((await ledgerInvariant(customer.id)).balance).toBe(3);

    const entry = await db.loyaltyLedger.findFirstOrThrow({ where: { customerId: customer.id } });
    await expect(db.loyaltyLedger.update({ where: { id: entry.id }, data: { points: 999 } })).rejects.toThrow();
    await expect(db.loyaltyLedger.delete({ where: { id: entry.id } })).rejects.toThrow();
    // Incluso con la conexión propietaria, la fila queda intacta.
    expect(Number((await db.loyaltyLedger.findUniqueOrThrow({ where: { id: entry.id } })).points)).toBe(Number(entry.points));
    // La base también lo impide aunque se salte la aplicación.
    await expect(db.loyaltyAccount.updateMany({ where: { customerId: customer.id }, data: { balance: -1 } })).rejects.toThrow();
  });

  it("versiona las reglas sin alterar el historial", async () => {
    const customer = await newCustomer(t.admin);
    const first = await purchase(customer.id, 100);
    await publishRule(t.admin, { ...baseRule, amountPerUnit: 5 });
    const second = await purchase(customer.id, 100);
    expect([Number(first.points), Number(second.points)]).toEqual([10, 20]);
    const stored = await db.loyaltyTransaction.findUniqueOrThrow({ where: { id: first.transactionId }, include: { rule: true } });
    expect(Number(stored.points)).toBe(10);
    expect(stored.rule?.version).toBe(1);
    await publishRule(t.admin, baseRule);
  });

  it("aplica campañas y niveles", async () => {
    await saveTier(t.admin, { name: "Bronze", threshold: 0, color: "#B45309", benefits: null });
    await saveTier(t.admin, { name: "Silver", threshold: 15, color: "#64748B", benefits: null });
    const campaign = await saveCampaign(t.admin, {
      name: "Puntos dobles", description: null, type: "DOUBLE_POINTS", benefit: "MULTIPLIER", benefitValue: 2,
      startsAt: "2020-01-01", endsAt: "2099-12-31", minPurchase: null, inactiveDays: null,
      maxUsesPerCustomer: 1, maxTotalUses: null, status: "ACTIVE",
    });
    const customer = await newCustomer(t.admin);
    expect(Number((await purchase(customer.id, 100)).points)).toBe(20);
    expect(Number((await purchase(customer.id, 100)).points)).toBe(10); // límite por cliente
    const account = await db.loyaltyAccount.findFirstOrThrow({ where: { customerId: customer.id }, include: { tier: true } });
    expect(account.tier?.name).toBe("Silver");
    await db.campaign.update({ where: { id: campaign.id }, data: { status: "ENDED" } });
  });

  it("15. revierte una operación con movimientos compensatorios, una sola vez", async () => {
    const customer = await newCustomer(t.admin);
    const result = await purchase(customer.id, 200);
    await reverseTransaction(t.admin, { transactionId: result.transactionId, reason: "Error de caja", kind: "REVERSAL" });
    expect(await ledgerInvariant(customer.id)).toEqual({ balance: 0, ledger: 0, lots: 0 });
    expect(await db.loyaltyLedger.count({ where: { customerId: customer.id } })).toBe(2);
    await expect(
      reverseTransaction(t.admin, { transactionId: result.transactionId, reason: "Otra vez", kind: "REVERSAL" }),
    ).rejects.toThrow(/ya fue revertida/);
  });

  it("14. vence los puntos según la vigencia configurada", async () => {
    await publishRule(t.admin, { ...baseRule, pointsExpireDays: 30 });
    const customer = await newCustomer(t.admin);
    await purchase(customer.id, 100);
    await publishRule(t.admin, baseRule);
    await purchase(customer.id, 50); // estos no vencen
    expect(await expirePoints(t.tenant.id, addDays(new Date(), 31))).toBeGreaterThanOrEqual(1);
    expect(await ledgerInvariant(customer.id)).toEqual({ balance: 5, ledger: 5, lots: 5 });
    expect(await db.loyaltyLedger.count({ where: { customerId: customer.id, type: "EXPIRATION" } })).toBe(1);
  });

  it("revertir una compra ya vencida no descuenta sus puntos dos veces", async () => {
    await publishRule(t.admin, { ...baseRule, pointsExpireDays: 30 });
    const customer = await newCustomer(t.admin);
    const expiring = await purchase(customer.id, 100);
    await publishRule(t.admin, baseRule);
    await purchase(customer.id, 150);
    await expirePoints(t.tenant.id, addDays(new Date(), 31));
    await reverseTransaction(t.admin, { transactionId: expiring.transactionId, reason: "Error de caja", kind: "REVERSAL" });
    // Los 15 puntos de la otra compra se conservan.
    expect(await ledgerInvariant(customer.id)).toEqual({ balance: 15, ledger: 15, lots: 15 });
  });
});

describe("visitas", () => {
  it("6. registra visitas, limita por día y otorga el premio al completar el ciclo", async () => {
    const prize = await saveReward(t.admin, reward({ name: "Corte gratis", pointsCost: 0 }));
    await db.loyaltyProgram.update({ where: { id: t.program.id }, data: { type: "HYBRID" } });
    await publishRule(t.admin, { ...baseRule, visitsRequired: 2, maxVisitsPerDay: 2, visitRewardId: prize.id });
    const customer = await newCustomer(t.admin);
    const visit = () => registerVisit(t.admin, { customerId: customer.id, branchId: t.branch.id, idempotencyKey: key() });

    expect((await visit()).visitProgress).toBe(1);
    const second = await visit();
    expect(second.reward?.name).toBe("Corte gratis");
    expect(second.visitProgress).toBe(0);
    await expect(visit()).rejects.toThrow(/Límite/);

    await reverseTransaction(t.admin, { transactionId: second.transactionId, reason: "Visita duplicada", kind: "REVERSAL" });
    const account = await getAccount(customer.id);
    expect([account.visitCount, account.visitProgress]).toEqual([1, 1]);
    expect((await db.rewardRedemption.findFirstOrThrow({ where: { customerId: customer.id } })).status).toBe("CANCELLED");
  });
});

describe("QR", () => {
  it("7. identifica al cliente y deja de aceptar la tarjeta revocada", async () => {
    const customer = await newCustomer(t.admin);
    const card = await db.customerCard.findFirstOrThrow({ where: { customerId: customer.id, status: "ACTIVE" } });
    expect(card.token).not.toContain(customer.phone);
    expect(await resolveQr(t.admin, qrPayload(card.token))).toEqual({ customerId: customer.id });
    await regenerateCard(t.admin, customer.id);
    await expect(resolveQr(t.admin, qrPayload(card.token))).rejects.toThrow(/tarjeta/i);
    await expect(resolveQr(t.admin, "texto cualquiera")).rejects.toThrow();
  });
});

describe("canjes", () => {
  const request = (customerId: string, rewardId: string, idempotencyKey = key()) =>
    requestRedemption(t.admin, { customerId, rewardId, branchId: t.branch.id, idempotencyKey });

  it("desde el portal, un cliente solo cancela sus propios canjes", async () => {
    const prize = await saveReward(t.admin, reward({ pointsCost: 5 }));
    const [owner, other] = [await newCustomer(t.admin), await newCustomer(t.admin)];
    await purchase(owner.id, 100);
    const result = await requestRedemption(customerContext(t.tenant.id, "Dueño"), {
      customerId: owner.id, rewardId: prize.id, idempotencyKey: key(),
    });
    await expect(cancelRedemption(customerContext(t.tenant.id, "Otro"), result.redemptionId, other.id)).rejects.toThrow(/permiso/);
    await cancelRedemption(customerContext(t.tenant.id, "Dueño"), result.redemptionId, owner.id);
    expect((await ledgerInvariant(owner.id)).balance).toBe(10);
  });

  it("registra la devolución de una compra", async () => {
    const customer = await newCustomer(t.admin);
    const sale = await purchase(customer.id, 100);
    await reverseTransaction(t.admin, { transactionId: sale.transactionId, reason: "Producto devuelto", kind: "REFUND" });
    expect((await ledgerInvariant(customer.id)).balance).toBe(0);
    expect(await db.loyaltyLedger.count({ where: { customerId: customer.id, type: "REFUND" } })).toBe(1);
  });

  it("8. canjea, entrega y audita", async () => {
    const prize = await saveReward(t.admin, reward({ stock: 2 }));
    const customer = await newCustomer(t.admin);
    await purchase(customer.id, 100);
    const result = await request(customer.id, prize.id);
    expect(Number(result.balance)).toBe(5);
    await confirmRedemption(t.admin, { redemptionId: result.redemptionId, branchId: t.branch.id });
    const stored = await db.rewardRedemption.findUniqueOrThrow({ where: { id: result.redemptionId } });
    expect(stored.status).toBe("CONFIRMED");
    expect((await db.reward.findUniqueOrThrow({ where: { id: prize.id } })).stock).toBe(1);
    expect(await db.auditLog.count({ where: { entityId: result.redemptionId } })).toBe(2);
    await expect(cancelRedemption(t.admin, result.redemptionId)).rejects.toThrow(/pendiente/);
  });

  it("9. rechaza el canje sin saldo y no deja rastro", async () => {
    const prize = await saveReward(t.admin, reward({ pointsCost: 1000, stock: 1 }));
    const customer = await newCustomer(t.admin);
    await expect(request(customer.id, prize.id)).rejects.toThrow(/puntos suficientes/);
    expect((await db.reward.findUniqueOrThrow({ where: { id: prize.id } })).stock).toBe(1);
    expect(await db.loyaltyLedger.count({ where: { customerId: customer.id } })).toBe(0);
  });

  it("cancelar y vencer devuelven puntos y stock", async () => {
    const prize = await saveReward(t.admin, reward({ stock: 3 }));
    const customer = await newCustomer(t.admin);
    await purchase(customer.id, 100);
    const first = await request(customer.id, prize.id);
    await cancelRedemption(t.admin, first.redemptionId);
    await request(customer.id, prize.id);
    expect(await expireRedemptions(t.tenant.id, addDays(new Date(), 30))).toBeGreaterThanOrEqual(1);
    expect(await ledgerInvariant(customer.id)).toEqual({ balance: 10, ledger: 10, lots: 10 });
    expect((await db.reward.findUniqueOrThrow({ where: { id: prize.id } })).stock).toBe(3);
  });

  it("16. dos canjes simultáneos no gastan dos veces el mismo saldo", async () => {
    const prize = await saveReward(t.admin, reward({ pointsCost: 10, stock: 10 }));
    const customer = await newCustomer(t.admin);
    await purchase(customer.id, 100);
    const results = await Promise.allSettled([request(customer.id, prize.id), request(customer.id, prize.id)]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await ledgerInvariant(customer.id)).toEqual({ balance: 0, ledger: 0, lots: 0 });
    expect((await db.reward.findUniqueOrThrow({ where: { id: prize.id } })).stock).toBe(9);
  });

  it("dos clientes no pueden llevarse la última unidad", async () => {
    const prize = await saveReward(t.admin, reward({ pointsCost: 5, stock: 1 }));
    const customers = [await newCustomer(t.admin), await newCustomer(t.admin)];
    for (const c of customers) await purchase(c.id, 100);
    const results = await Promise.allSettled(customers.map((c) => request(c.id, prize.id)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await db.reward.findUniqueOrThrow({ where: { id: prize.id } })).stock).toBe(0);
    const spent = await withTenant(t.tenant.id, (tx) => tx.rewardRedemption.count({ where: { rewardId: prize.id } }));
    expect(spent).toBe(1);
  });
});
