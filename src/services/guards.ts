/** Comprobaciones de pertenencia compartidas por el motor y los canjes. */
import type { Tx } from "@/lib/prisma";
import { assertBranchScope, type TenantContext } from "@/lib/context";
import { conflict, notFound } from "@/lib/errors";

export async function assertBranch(tx: Tx, ctx: TenantContext, branchId: string, mode: "earn" | "redeem") {
  assertBranchScope(ctx, branchId);
  const branch = await tx.branch.findFirst({ where: { id: branchId, tenantId: ctx.tenantId } });
  if (!branch) throw notFound("La sucursal");
  if (branch.status !== "ACTIVE") throw conflict("La sucursal está inactiva");
  if (mode === "earn" && !branch.allowEarn) throw conflict("Esta sucursal no permite acumular");
  if (mode === "redeem" && !branch.allowRedeem) throw conflict("Esta sucursal no permite canjes");
  return branch;
}

export async function getActiveCustomer(tx: Tx, tenantId: string, customerId: string) {
  const customer = await tx.customer.findFirst({ where: { id: customerId, tenantId } });
  if (!customer) throw notFound("El cliente");
  if (customer.status !== "ACTIVE") throw conflict("El cliente está inactivo");
  return customer;
}
