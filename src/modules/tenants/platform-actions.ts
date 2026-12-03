"use server";

import { z } from "zod";
import { runAction } from "@/lib/action";
import { requireSuperadmin } from "@/lib/tenant-context";
import { platformSettingsSchema } from "@/lib/settings";
import { text, uuid } from "@/lib/validations/common";
import { paymentSchema, planSchema, subscriptionAdminSchema, tenantCreateSchema } from "@/lib/validations/platform";
import {
  recordPayment, reviewPayment, savePlan, saveSettings, setTenantStatus, updateSubscription, updateTenantByPlatform,
} from "@/modules/tenants/platform-service";
import { createTenantWithOwner } from "@/modules/tenants/provisioning";

export async function createTenantAction(values: unknown) {
  return runAction(tenantCreateSchema, values, async (data) => {
    const actor = await requireSuperadmin();
    const { tenant } = await createTenantWithOwner({ ...data, emailVerified: true, actor });
    return { redirectTo: `/superadmin/tenants/${tenant.id}` };
  }, "Empresa registrada");
}

export async function updateTenantAction(tenantId: string, values: unknown) {
  return runAction(z.object({ tradeName: text(2, 80), category: text(2, 40) }), values, async (data) => {
    const actor = await requireSuperadmin();
    await updateTenantByPlatform(actor, uuid.parse(tenantId), data);
  }, "Empresa actualizada");
}

export async function setTenantStatusAction(tenantId: string, status: "ACTIVE" | "SUSPENDED") {
  const schema = z.object({ tenantId: uuid, status: z.enum(["ACTIVE", "SUSPENDED"]) });
  return runAction(schema, { tenantId, status }, async (data) => {
    const actor = await requireSuperadmin();
    await setTenantStatus(actor, data.tenantId, data.status);
  }, status === "SUSPENDED" ? "Empresa suspendida" : "Empresa reactivada");
}

export async function savePlanAction(id: string | null, values: unknown) {
  return runAction(planSchema, values, async (data) => {
    const actor = await requireSuperadmin();
    await savePlan(actor, data, id ? uuid.parse(id) : undefined);
  }, "Plan guardado");
}

export async function updateSubscriptionAction(tenantId: string, values: unknown) {
  return runAction(subscriptionAdminSchema, values, async (data) => {
    const actor = await requireSuperadmin();
    await updateSubscription(actor, uuid.parse(tenantId), data);
  }, "Suscripción actualizada");
}

export async function recordPaymentAction(tenantId: string, values: unknown) {
  return runAction(paymentSchema, values, async (data) => {
    const actor = await requireSuperadmin();
    await recordPayment(actor, uuid.parse(tenantId), data);
  }, "Pago registrado y suscripción activada");
}

export async function reviewPaymentAction(paymentId: string, approve: boolean) {
  return runAction(z.object({ paymentId: uuid, approve: z.boolean() }), { paymentId, approve }, async (data) => {
    const actor = await requireSuperadmin();
    await reviewPayment(actor, data.paymentId, data.approve);
  }, approve ? "Pago aprobado" : "Pago rechazado");
}

export async function saveSettingsAction(values: unknown) {
  return runAction(platformSettingsSchema, values, async (data) => {
    const actor = await requireSuperadmin();
    await saveSettings(actor, data);
  }, "Parámetros guardados");
}
