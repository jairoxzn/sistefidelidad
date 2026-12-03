"use server";

import { z } from "zod";
import { runAction } from "@/lib/action";
import { requireStaff } from "@/lib/tenant-context";
import { uuid } from "@/lib/validations/common";
import { paymentSchema } from "@/lib/validations/platform";
import { changePlan, reportPayment, setCancelAtPeriodEnd } from "@/modules/subscriptions/service";

export async function reportPaymentAction(values: unknown) {
  return runAction(paymentSchema, values, async (data) => {
    const { ctx } = await requireStaff("subscription.manage");
    await reportPayment(ctx, data);
  }, "Pago informado. Se activará al ser verificado.");
}

export async function changePlanAction(planId: string) {
  return runAction(uuid, planId, async (id) => {
    const { ctx } = await requireStaff("subscription.manage");
    await changePlan(ctx, id);
  }, "Plan actualizado");
}

export async function cancelSubscriptionAction(cancel: boolean) {
  return runAction(z.boolean(), cancel, async (value) => {
    const { ctx } = await requireStaff("subscription.manage");
    await setCancelAtPeriodEnd(ctx, value);
  }, cancel ? "La suscripción no se renovará" : "Suscripción reactivada");
}
