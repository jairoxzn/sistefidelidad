/** Lecturas del portal. customerId proviene siempre de la sesión del cliente. */
import { withTenant } from "@/lib/prisma";
import { loadCustomerSummary } from "@/modules/customers/service";
import { ensureCard, qrSvg } from "@/services/qr-service";

export async function getPortalOverview(tenantId: string, customerId: string) {
  const data = await withTenant(tenantId, async (tx) => {
    const summary = await loadCustomerSummary(tx, tenantId, customerId);
    const card = await ensureCard(tx, tenantId, customerId);
    const now = new Date();
    const promotions = await tx.campaign.findMany({
      where: { tenantId, status: "ACTIVE", startsAt: { lte: now }, endsAt: { gte: now } },
      select: { id: true, name: true, description: true, endsAt: true },
    });
    const pending = await tx.rewardRedemption.findMany({
      where: { tenantId, customerId, status: "PENDING", expiresAt: { gt: now } },
      include: { reward: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    return { ...summary, card, promotions, pending };
  });
  return { ...data, qr: await qrSvg(data.card.token) };
}

export function getPortalRewards(tenantId: string, customerId: string) {
  return withTenant(tenantId, async (tx) => {
    const summary = await loadCustomerSummary(tx, tenantId, customerId);
    const now = new Date();
    const rewards = await tx.reward.findMany({
      where: {
        tenantId,
        status: "ACTIVE",
        // Las de costo 0 se ganan por visitas, no se solicitan.
        pointsCost: { gt: 0 },
        AND: [{ OR: [{ validFrom: null }, { validFrom: { lte: now } }] }, { OR: [{ validTo: null }, { validTo: { gte: now } }] }],
      },
      include: { minTier: true, branches: { include: { branch: { select: { name: true } } } } },
      orderBy: { pointsCost: "asc" },
    });
    const redemptions = await tx.rewardRedemption.findMany({
      where: { tenantId, customerId },
      include: { reward: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return { ...summary, rewards, redemptions };
  });
}

export function getPortalHistory(tenantId: string, customerId: string) {
  return withTenant(tenantId, (tx) =>
    tx.loyaltyLedger.findMany({ where: { tenantId, customerId }, orderBy: { seq: "desc" }, take: 100 }),
  );
}

export function getPortalProfile(tenantId: string, customerId: string) {
  return withTenant(tenantId, async (tx) => {
    const customer = await tx.customer.findFirstOrThrow({ where: { id: customerId, tenantId } });
    const consents = await tx.customerConsent.findMany({ where: { tenantId, customerId }, orderBy: { createdAt: "desc" } });
    const latest = (channel: string) => consents.find((c) => c.channel === channel)?.granted ?? false;
    return { customer, consentEmail: latest("EMAIL"), consentWhatsapp: latest("WHATSAPP") };
  });
}
