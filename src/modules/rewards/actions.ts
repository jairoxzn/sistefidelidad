"use server";

import { z } from "zod";
import { runAction } from "@/lib/action";
import { requireStaff } from "@/lib/tenant-context";
import { uuid } from "@/lib/validations/common";
import { redemptionRequestSchema, rewardSchema } from "@/lib/validations/loyalty";
import { saveReward } from "@/modules/rewards/service";
import { cancelRedemption, confirmRedemption, requestRedemption } from "@/services/redemption-service";

export async function saveRewardAction(id: string | null, values: unknown) {
  return runAction(rewardSchema, values, async (data) => {
    const { ctx } = await requireStaff("rewards.manage");
    await saveReward(ctx, data, id ? uuid.parse(id) : undefined);
  }, "Recompensa guardada");
}

export async function redeemAction(values: unknown) {
  return runAction(redemptionRequestSchema, values, async (data) => {
    const { ctx } = await requireStaff("redemptions.manage");
    const result = await requestRedemption(ctx, data);
    return { code: result.code, redemptionId: result.redemptionId };
  });
}

export async function confirmRedemptionAction(redemptionId: string, branchId: string) {
  return runAction(z.object({ redemptionId: uuid, branchId: uuid }), { redemptionId, branchId }, async (data) => {
    const { ctx } = await requireStaff("redemptions.manage");
    await confirmRedemption(ctx, data);
  }, "Entrega confirmada");
}

export async function cancelRedemptionAction(redemptionId: string) {
  return runAction(uuid, redemptionId, async (id) => {
    const { ctx } = await requireStaff("redemptions.manage");
    await cancelRedemption(ctx, id);
  }, "Canje cancelado y puntos devueltos");
}
