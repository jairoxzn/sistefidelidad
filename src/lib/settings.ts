import { z } from "zod";
import type { Tx } from "@/lib/prisma";

export const platformSettingsSchema = z.object({
  trialDays: z.coerce.number().int().min(0).max(90),
  redemptionHours: z.coerce.number().int().min(1).max(720),
  supportEmail: z.union([z.literal(""), z.email("Correo inválido")]),
  allowSignups: z.boolean(),
});

export type PlatformSettings = z.infer<typeof platformSettingsSchema>;

export const DEFAULT_SETTINGS: PlatformSettings = { trialDays: 14, redemptionHours: 72, supportEmail: "", allowSignups: true };

export async function getPlatformSettings(client: Tx): Promise<PlatformSettings> {
  const row = await client.platformSetting.findUnique({ where: { key: "general" } });
  const parsed = platformSettingsSchema.partial().safeParse(row?.value ?? {});
  return { ...DEFAULT_SETTINGS, ...(parsed.success ? parsed.data : {}) };
}
