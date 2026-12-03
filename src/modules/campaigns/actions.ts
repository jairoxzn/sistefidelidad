"use server";

import { z } from "zod";
import { runAction } from "@/lib/action";
import { requireStaff } from "@/lib/tenant-context";
import { uuid } from "@/lib/validations/common";
import { campaignSchema } from "@/lib/validations/loyalty";
import { saveCampaign } from "@/modules/campaigns/service";
import { queueCampaignNotifications } from "@/services/notification-service";

export async function saveCampaignAction(id: string | null, values: unknown) {
  return runAction(campaignSchema, values, async (data) => {
    const { ctx } = await requireStaff("campaigns.manage");
    await saveCampaign(ctx, data, id ? uuid.parse(id) : undefined);
  }, "Campaña guardada");
}

export async function queueNotificationsAction(campaignId: string, channel: "EMAIL" | "WHATSAPP") {
  const schema = z.object({ campaignId: uuid, channel: z.enum(["EMAIL", "WHATSAPP"]) });
  return runAction(schema, { campaignId, channel }, async (data) => {
    const { ctx } = await requireStaff("campaigns.manage");
    return queueCampaignNotifications(ctx, data.campaignId, data.channel);
  }, "Mensajes en cola para clientes con consentimiento");
}
