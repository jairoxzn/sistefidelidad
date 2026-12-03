import { Prisma, withTenant } from "@/lib/prisma";
import { assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { notFound } from "@/lib/errors";
import { parseLimaDate } from "@/lib/utils/format";
import type { CampaignInput } from "@/lib/validations/loyalty";

export function listCampaigns(ctx: TenantContext) {
  assertCan(ctx, "campaigns.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const { tenantId } = ctx;
    const campaigns = await tx.campaign.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } });
    const participation = await tx.campaignParticipant.groupBy({
      by: ["campaignId"],
      where: { tenantId, revokedAt: null },
      _count: true,
      _sum: { bonusPoints: true },
    });
    const notifications = await tx.notification.groupBy({ by: ["campaignId", "status"], where: { tenantId }, _count: true });
    return campaigns.map((campaign) => {
      const stats = participation.find((p) => p.campaignId === campaign.id);
      return {
        ...campaign,
        uses: stats?._count ?? 0,
        bonusPoints: Number(stats?._sum.bonusPoints ?? 0),
        notifications: notifications
          .filter((n) => n.campaignId === campaign.id)
          .map((n) => ({ status: n.status, count: n._count })),
      };
    });
  });
}

export function saveCampaign(ctx: TenantContext, input: CampaignInput, campaignId?: string) {
  assertCan(ctx, "campaigns.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const { tenantId } = ctx;
    const { startsAt, endsAt, minPurchase, inactiveDays, benefitValue, ...rest } = input;
    const segment: Prisma.InputJsonObject = {
      ...(minPurchase ? { minPurchase } : {}),
      ...(inactiveDays ? { inactiveDays } : {}),
    };
    const data = {
      ...rest,
      benefitValue: new Prisma.Decimal(benefitValue),
      startsAt: parseLimaDate(startsAt),
      endsAt: parseLimaDate(endsAt, true),
      segment,
    };
    let id = campaignId;
    if (id) {
      const result = await tx.campaign.updateMany({ where: { id, tenantId }, data });
      if (result.count !== 1) throw notFound("La campaña");
    } else {
      id = (await tx.campaign.create({ data: { ...data, tenantId } })).id;
    }
    await audit(tx, ctx, campaignId ? "campaign.updated" : "campaign.created", "campaign", id, {
      name: input.name,
      status: input.status,
    });
    return { id };
  });
}
