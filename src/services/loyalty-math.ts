/** Cálculos puros del motor: sin base de datos, fáciles de probar. */
import type { Campaign, LoyaltyRule } from "@/generated/prisma/client";
import { D, type Decimal } from "@/services/ledger";
import { limaDateKey } from "@/lib/utils/format";

type PointsRule = Pick<LoyaltyRule, "amountPerUnit" | "pointsPerUnit" | "minPurchaseAmount" | "bonusMinAmount" | "bonusPoints">;

export function calculatePurchasePoints(amount: Decimal, rule: PointsRule): { base: Decimal; bonus: Decimal } {
  if (amount.lessThan(rule.minPurchaseAmount)) return { base: D(0), bonus: D(0) };
  const units = amount.dividedBy(rule.amountPerUnit).floor();
  const base = units.times(rule.pointsPerUnit).toDecimalPlaces(2);
  const bonus = rule.bonusMinAmount && amount.greaterThanOrEqualTo(rule.bonusMinAmount) ? rule.bonusPoints : D(0);
  return { base, bonus };
}

export type CampaignSegment = { minPurchase?: number; inactiveDays?: number };

export type PurchaseFacts = {
  amount: Decimal;
  now: Date;
  birthDate: Date | null;
  lastActivityAt: Date | null;
  previousPurchases: number;
};

export function matchesCampaign(campaign: Pick<Campaign, "type" | "segment" | "startsAt" | "endsAt">, facts: PurchaseFacts): boolean {
  if (facts.now < campaign.startsAt || facts.now > campaign.endsAt) return false;
  const segment = (campaign.segment ?? {}) as CampaignSegment;
  if (segment.minPurchase && facts.amount.lessThan(segment.minPurchase)) return false;
  switch (campaign.type) {
    case "FIRST_PURCHASE":
      return facts.previousPurchases === 0;
    case "BIRTHDAY":
      return facts.birthDate !== null && facts.birthDate.toISOString().slice(5, 7) === limaDateKey(facts.now).slice(5, 7);
    case "INACTIVE_CUSTOMERS":
      return (
        facts.lastActivityAt !== null &&
        facts.now.getTime() - facts.lastActivityAt.getTime() >= (segment.inactiveDays ?? 30) * 86_400_000
      );
    default:
      return true;
  }
}

/** Los multiplicadores no se acumulan (se usa el mayor); los bonos fijos sí. */
export function campaignBonuses(base: Decimal, campaigns: Pick<Campaign, "id" | "name" | "benefit" | "benefitValue">[]) {
  const bonuses: { campaignId: string; name: string; points: Decimal }[] = [];
  const best = campaigns
    .filter((c) => c.benefit === "MULTIPLIER")
    .sort((a, b) => b.benefitValue.comparedTo(a.benefitValue))[0];
  if (best && base.greaterThan(0)) {
    bonuses.push({ campaignId: best.id, name: best.name, points: base.times(best.benefitValue.minus(1)).toDecimalPlaces(2) });
  }
  for (const c of campaigns.filter((c) => c.benefit === "BONUS_POINTS")) {
    bonuses.push({ campaignId: c.id, name: c.name, points: c.benefitValue });
  }
  return bonuses.filter((b) => b.points.greaterThan(0));
}
