import { beforeAll, describe, expect, it } from "vitest";
import { db, withTenant } from "@/lib/prisma";
import { getCustomerDetail, listCustomers, updateCustomer } from "@/modules/customers/service";
import { createBranch } from "@/modules/branches/service";
import { createStaff, updateStaff } from "@/modules/staff/service";
import { saveReward } from "@/modules/rewards/service";
import { adjustPoints, registerPurchase, reverseTransaction } from "@/services/loyalty-engine";
import { requestRedemption } from "@/services/redemption-service";
import { qrPayload, resolveQr } from "@/services/qr-service";
import { context, key, newCustomer, reward, setupTenant, suffix } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
let a: Tenant;
let b: Tenant;
let customerB: Awaited<ReturnType<typeof newCustomer>>;

beforeAll(async () => {
  a = await setupTenant("Alfa");
  b = await setupTenant("Beta");
  customerB = await newCustomer(b.admin, "Privado");
});

describe("12. aislamiento entre empresas", () => {
  it("RLS oculta las filas de otra empresa aunque la consulta no filtre", async () => {
    const seen = await withTenant(a.tenant.id, async (tx) => ({
      customers: await tx.customer.findMany(),
      tenants: await tx.tenant.findMany(),
      byId: await tx.customer.findUnique({ where: { id: customerB.id } }),
    }));
    expect(seen.byId).toBeNull();
    expect(seen.customers.every((c) => c.tenantId === a.tenant.id)).toBe(true);
    expect(seen.tenants.map((t) => t.id)).toEqual([a.tenant.id]);
  });

  it("RLS impide escribir en otra empresa", async () => {
    await expect(
      withTenant(a.tenant.id, (tx) => tx.branch.create({ data: { tenantId: b.tenant.id, name: "Intrusa" } })),
    ).rejects.toThrow();
    const result = await withTenant(a.tenant.id, (tx) =>
      tx.customer.updateMany({ where: { id: customerB.id }, data: { firstName: "Hackeado" } }),
    );
    expect(result.count).toBe(0);
  });

  it("el rol de negocio no puede leer hashes de contraseña ni borrar el ledger", async () => {
    await expect(withTenant(a.tenant.id, (tx) => tx.user.findMany())).rejects.toThrow();
    await expect(withTenant(a.tenant.id, (tx) => tx.loyaltyLedger.deleteMany())).rejects.toThrow();
  });

  it("las claves compuestas impiden referencias cruzadas incluso sin RLS", async () => {
    const programA = a.program.id;
    await expect(
      db.loyaltyAccount.create({ data: { tenantId: a.tenant.id, customerId: customerB.id, programId: programA } }),
    ).rejects.toThrow();
  });

  it("los servicios no aceptan identificadores de otra empresa", async () => {
    await expect(getCustomerDetail(a.admin, customerB.id)).rejects.toThrow(/no existe/);
    await expect(
      updateCustomer(a.admin, customerB.id, {
        firstName: "X1", lastName: "Y1", phone: "999999999", email: null, documentId: null,
        birthDate: null, status: "ACTIVE", consentEmail: false, consentWhatsapp: false,
      }),
    ).rejects.toThrow();
    await expect(
      registerPurchase(a.admin, { customerId: customerB.id, branchId: a.branch.id, amount: 100, idempotencyKey: key() }),
    ).rejects.toThrow();
    const customerA = await newCustomer(a.admin);
    await expect(
      registerPurchase(a.admin, { customerId: customerA.id, branchId: b.branch.id, amount: 100, idempotencyKey: key() }),
    ).rejects.toThrow(/sucursal/i);
    const prizeB = await saveReward(b.admin, reward({ pointsCost: 0 }));
    await expect(
      requestRedemption(a.admin, { customerId: customerA.id, rewardId: prizeB.id, idempotencyKey: key() }),
    ).rejects.toThrow(/no existe/);
    const cardB = await db.customerCard.findFirstOrThrow({ where: { customerId: customerB.id } });
    await expect(resolveQr(a.admin, qrPayload(cardB.token))).rejects.toThrow();
    expect((await listCustomers(a.admin, { q: "Privado" })).total).toBe(0);
  });

  it("el mismo teléfono tiene perfiles independientes en cada empresa", async () => {
    const { createCustomer } = await import("@/modules/customers/service");
    const copy = await createCustomer(a.admin, {
      firstName: "Mismo", lastName: "Teléfono", phone: customerB.phone, email: null, documentId: null,
      birthDate: null, status: "ACTIVE", consentEmail: false, consentWhatsapp: false,
    });
    expect(copy.id).not.toBe(customerB.id);
  });
});

describe("13. permisos y límites", () => {
  it("el operador no ajusta ni revierte, y solo opera en su sucursal", async () => {
    // El plan Starter permite una sucursal.
    await expect(
      createBranch(a.admin, { name: "Segunda", address: null, phone: null, status: "ACTIVE", allowEarn: true, allowRedeem: true }),
    ).rejects.toThrow(/plan permite/);

    const operator = context(a.tenant.id, a.user.id, "OPERATOR", ["00000000-0000-4000-8000-000000000000"]);
    const customer = await newCustomer(a.admin);
    await expect(
      Promise.resolve().then(() => adjustPoints(operator, { customerId: customer.id, points: 5, reason: "No debe", idempotencyKey: key() })),
    ).rejects.toThrow(/permiso/);
    await expect(
      Promise.resolve().then(() => reverseTransaction(operator, { transactionId: customer.id, reason: "No debe", kind: "REVERSAL" })),
    ).rejects.toThrow(/permiso/);
    await expect(
      registerPurchase(operator, { customerId: customer.id, branchId: a.branch.id, amount: 10, idempotencyKey: key() }),
    ).rejects.toThrow(/asignada/);
  });

  it("2. registra empleados con rol y sucursales propias", async () => {
    const input = {
      name: "Cajero Uno", email: `cajero-${suffix()}@test.local`, password: "Secreta123", role: "OPERATOR" as const,
      phone: null, position: null, branchIds: [a.branch.id], status: "ACTIVE" as const,
    };
    const user = await createStaff(a.admin, input);
    const member = await db.tenantMember.findFirstOrThrow({ where: { userId: user.id }, include: { role: true } });
    expect([member.tenantId, member.role.code]).toEqual([a.tenant.id, "OPERATOR"]);
    await expect(createStaff(a.admin, { ...input, email: `x-${suffix()}@test.local`, branchIds: [b.branch.id] })).rejects.toThrow();
    // Un administrador de otra empresa no puede editarlo.
    await expect(updateStaff(b.admin, member.id, { ...input, branchIds: [b.branch.id] })).rejects.toThrow(/no existe/);
  });

  it("una suscripción vencida bloquea operaciones", async () => {
    const c = await setupTenant("Vencida");
    const customer = await newCustomer(c.admin);
    await db.subscription.update({ where: { tenantId: c.tenant.id }, data: { currentPeriodEnd: new Date(Date.now() - 1000) } });
    await expect(
      registerPurchase(c.admin, { customerId: customer.id, branchId: c.branch.id, amount: 10, idempotencyKey: key() }),
    ).rejects.toThrow(/suscripción/i);
  });
});
