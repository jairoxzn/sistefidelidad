"use server";

import { z } from "zod";
import { runAction } from "@/lib/action";
import { requireStaff } from "@/lib/tenant-context";
import { withTenant } from "@/lib/prisma";
import { formatMemberNumber } from "@/lib/utils/format";
import { uuid } from "@/lib/validations/common";
import { adjustSchema, programSchema, purchaseSchema, reverseSchema, ruleSchema, tierSchema, visitSchema } from "@/lib/validations/loyalty";
import { loadCustomerSummary, searchCustomers } from "@/modules/customers/service";
import { deleteTier, publishRule, saveTier, updateProgram } from "@/modules/loyalty/service";
import { adjustPoints, registerPurchase, registerVisit, reverseTransaction } from "@/services/loyalty-engine";
import { resolveQr } from "@/services/qr-service";

// ── Caja ────────────────────────────────────────────────────────────

export async function searchCustomersAction(query: string) {
  return runAction(z.string().max(80), query, async (q) => {
    const { ctx } = await requireStaff("customers.view");
    return searchCustomers(ctx, q);
  });
}

export async function resolveQrAction(scanned: string) {
  return runAction(z.string().max(200), scanned, async (value) => {
    const { ctx } = await requireStaff("customers.view");
    return resolveQr(ctx, value);
  });
}

/** Ficha operativa del cliente, con valores planos para el navegador. */
export async function operationCustomerAction(customerId: string) {
  return runAction(uuid, customerId, async (id) => {
    const { ctx } = await requireStaff("customers.view");
    return withTenant(ctx.tenantId, async (tx) => {
      const summary = await loadCustomerSummary(tx, ctx.tenantId, id);
      const rewards = await tx.reward.findMany({
        where: { tenantId: ctx.tenantId, status: "ACTIVE" },
        orderBy: { pointsCost: "asc" },
      });
      const pending = await tx.rewardRedemption.findMany({
        where: { tenantId: ctx.tenantId, customerId: id, status: "PENDING", expiresAt: { gt: new Date() } },
        include: { reward: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      });
      const now = new Date();
      return {
        id: summary.customer.id,
        name: `${summary.customer.firstName} ${summary.customer.lastName}`,
        phone: summary.customer.phone,
        memberNumber: formatMemberNumber(summary.customer.memberNumber),
        status: summary.customer.status,
        balance: Number(summary.balance),
        tier: summary.account?.tier?.name ?? null,
        programType: summary.program?.type ?? "POINTS",
        visitProgress: summary.account?.visitProgress ?? 0,
        visitsRequired: summary.rule?.visitsRequired ?? 0,
        rewards: rewards
          .filter((r) => (!r.validFrom || r.validFrom <= now) && (!r.validTo || r.validTo >= now))
          .map((r) => ({ id: r.id, name: r.name, cost: Number(r.pointsCost), stock: r.stock })),
        pending: pending.map((p) => ({ id: p.id, code: p.code, reward: p.reward.name })),
      };
    });
  });
}

export async function purchaseAction(values: unknown) {
  return runAction(purchaseSchema, values, async (data) => {
    const { ctx } = await requireStaff("operations.register");
    return registerPurchase(ctx, data);
  });
}

export async function visitAction(values: unknown) {
  return runAction(visitSchema, values, async (data) => {
    const { ctx } = await requireStaff("operations.register");
    return registerVisit(ctx, data);
  });
}

export async function adjustAction(values: unknown) {
  return runAction(adjustSchema, values, async (data) => {
    const { ctx } = await requireStaff("operations.adjust");
    await adjustPoints(ctx, data);
  }, "Ajuste registrado");
}

export async function reverseAction(transactionId: string, kind: "REVERSAL" | "REFUND", values: unknown) {
  const reason = (values as { reason?: unknown })?.reason;
  return runAction(reverseSchema, { transactionId, kind, reason }, async (data) => {
    const { ctx } = await requireStaff("operations.reverse");
    await reverseTransaction(ctx, data);
  }, kind === "REFUND" ? "Devolución registrada" : "Operación revertida");
}

// ── Configuración del programa ──────────────────────────────────────

export async function saveProgramAction(values: unknown) {
  return runAction(programSchema, values, async (data) => {
    const { ctx } = await requireStaff("program.manage");
    await updateProgram(ctx, data);
  }, "Programa actualizado");
}

export async function publishRuleAction(values: unknown) {
  return runAction(ruleSchema, values, async (data) => {
    const { ctx } = await requireStaff("program.manage");
    await publishRule(ctx, data);
  }, "Nueva versión de reglas publicada");
}

export async function saveTierAction(id: string | null, values: unknown) {
  return runAction(tierSchema, values, async (data) => {
    const { ctx } = await requireStaff("program.manage");
    await saveTier(ctx, data, id ? uuid.parse(id) : undefined);
  }, "Nivel guardado");
}

export async function deleteTierAction(tierId: string) {
  return runAction(uuid, tierId, async (id) => {
    const { ctx } = await requireStaff("program.manage");
    await deleteTier(ctx, id);
  }, "Nivel eliminado");
}
