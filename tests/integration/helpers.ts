import { randomUUID } from "node:crypto";
import type { RoleCode } from "@/generated/prisma/enums";
import { db } from "@/lib/prisma";
import type { TenantContext } from "@/lib/context";
import { ROLE_DEFINITIONS } from "@/lib/permissions";
import { createTenantWithOwner } from "@/modules/tenants/provisioning";
import { createCustomer } from "@/modules/customers/service";
import { seedBase } from "../../prisma/seed-base";

export const key = () => randomUUID();
export const suffix = () => randomUUID().slice(0, 8);

export function context(tenantId: string, userId: string | null, role: RoleCode, branchIds: string[] | null = null): TenantContext {
  return { tenantId, userId, actorName: role, role, permissions: new Set(ROLE_DEFINITIONS[role].permissions), branchIds };
}

export async function setupTenant(label = "Test") {
  await seedBase(db);
  const id = suffix();
  const created = await createTenantWithOwner({
    tradeName: `${label} ${id}`,
    category: "Otro",
    ownerName: `Dueño ${id}`,
    ownerEmail: `owner-${id}@test.local`,
    ownerPassword: "Secreta123",
  });
  const admin = context(created.tenant.id, created.user.id, "BUSINESS_ADMIN");
  return { ...created, admin };
}

export const newPhone = () => `9${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;

export function newCustomer(ctx: TenantContext, firstName = "Ana") {
  return createCustomer(ctx, {
    firstName,
    lastName: "Prueba",
    phone: newPhone(),
    email: null,
    documentId: null,
    birthDate: null,
    status: "ACTIVE",
    consentEmail: false,
    consentWhatsapp: false,
  });
}

export const getAccount = (customerId: string) => db.loyaltyAccount.findFirstOrThrow({ where: { customerId } });

/** Comprueba las invariantes: saldo = suma del ledger = suma restante de los lotes. */
export async function ledgerInvariant(customerId: string) {
  const account = await getAccount(customerId);
  const ledger = await db.loyaltyLedger.aggregate({ where: { accountId: account.id }, _sum: { points: true } });
  const lots = await db.pointLot.aggregate({ where: { accountId: account.id }, _sum: { remaining: true } });
  return {
    balance: Number(account.balance),
    ledger: Number(ledger._sum.points ?? 0),
    lots: Number(lots._sum.remaining ?? 0),
  };
}

export const reward = (overrides: Partial<Parameters<typeof import("@/modules/rewards/service").saveReward>[1]> = {}) => ({
  name: `Premio ${suffix()}`,
  description: null,
  imageUrl: null,
  type: "FREE_PRODUCT" as const,
  discountValue: null,
  pointsCost: 5,
  stock: null,
  validFrom: null,
  validTo: null,
  minTierId: null,
  branchIds: [],
  status: "ACTIVE" as const,
  ...overrides,
});
