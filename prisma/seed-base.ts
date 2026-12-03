/** Datos de referencia necesarios en cualquier entorno (idempotente). */
import type { PrismaClient } from "../src/generated/prisma/client";
import { syncRolesAndPermissions } from "../src/modules/auth/roles";

// Límites iniciales; el superadministrador los edita desde el panel.
const PLANS = [
  { code: "STARTER", name: "Starter", description: "Para empezar a fidelizar", priceMonthly: 39, priceYearly: 390, maxBranches: 1, maxCustomers: 300, sortOrder: 1 },
  { code: "PRO", name: "Pro", description: "Negocios en crecimiento", priceMonthly: 79, priceYearly: 790, maxBranches: 3, maxCustomers: 2000, sortOrder: 2 },
  { code: "BUSINESS", name: "Business", description: "Cadenas con varias sedes", priceMonthly: 149, priceYearly: 1490, maxBranches: 5, maxCustomers: 10000, sortOrder: 3 },
  { code: "ENTERPRISE", name: "Enterprise", description: "Precio y límites a medida", priceMonthly: null, priceYearly: null, maxBranches: null, maxCustomers: null, sortOrder: 4 },
];

export async function seedBase(db: PrismaClient) {
  await syncRolesAndPermissions(db);
  // skipDuplicates: no sobrescribe planes que ya se hayan editado.
  await db.plan.createMany({ data: PLANS, skipDuplicates: true });
}
