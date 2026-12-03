import { describe, expect, it } from "vitest";
import { calculatePurchasePoints, campaignBonuses, matchesCampaign, type PurchaseFacts } from "@/services/loyalty-math";
import { D } from "@/services/ledger";
import { addMonths, normalizePhone, parseLimaDate, startOfLimaDay } from "@/lib/utils/format";
import { effectiveStatus } from "@/modules/subscriptions/service";
import { ROLE_DEFINITIONS } from "@/lib/permissions";

const rule = {
  amountPerUnit: D(10),
  pointsPerUnit: D(1),
  minPurchaseAmount: D(0),
  bonusMinAmount: null,
  bonusPoints: D(0),
};

describe("cálculo de puntos", () => {
  it("S/10 = 1 punto: una compra de S/100 genera 10", () => {
    expect(calculatePurchasePoints(D(100), rule).base.toNumber()).toBe(10);
  });
  it("solo cuenta unidades completas", () => {
    expect(calculatePurchasePoints(D("99.99"), rule).base.toNumber()).toBe(9);
  });
  it("respeta el monto mínimo y la bonificación por monto", () => {
    const custom = { ...rule, minPurchaseAmount: D(20), bonusMinAmount: D(200), bonusPoints: D(5) };
    expect(calculatePurchasePoints(D(19), custom).base.toNumber()).toBe(0);
    expect(calculatePurchasePoints(D(200), custom).bonus.toNumber()).toBe(5);
  });
});

describe("campañas", () => {
  const now = new Date("2026-12-10T17:00:00Z");
  const facts: PurchaseFacts = { amount: D(50), now, birthDate: new Date("1990-12-25"), lastActivityAt: null, previousPurchases: 0 };
  const base = { startsAt: new Date("2026-12-01"), endsAt: new Date("2026-12-31"), segment: {} };

  it("evalúa segmento y vigencia", () => {
    expect(matchesCampaign({ ...base, type: "BIRTHDAY" }, facts)).toBe(true);
    expect(matchesCampaign({ ...base, type: "FIRST_PURCHASE" }, { ...facts, previousPurchases: 2 })).toBe(false);
    expect(matchesCampaign({ ...base, type: "SEASONAL", segment: { minPurchase: 60 } }, facts)).toBe(false);
    expect(matchesCampaign({ ...base, type: "DOUBLE_POINTS", endsAt: new Date("2026-12-05") }, facts)).toBe(false);
  });
  it("no acumula multiplicadores pero sí bonos", () => {
    const result = campaignBonuses(D(10), [
      { id: "a", name: "x2", benefit: "MULTIPLIER", benefitValue: D(2) },
      { id: "b", name: "x3", benefit: "MULTIPLIER", benefitValue: D(3) },
      { id: "c", name: "+5", benefit: "BONUS_POINTS", benefitValue: D(5) },
    ]);
    expect(result.map((r) => [r.campaignId, r.points.toNumber()])).toEqual([["b", 20], ["c", 5]]);
  });
});

describe("utilidades y reglas de acceso", () => {
  it("normaliza teléfonos peruanos", () => expect(normalizePhone("+51 987-654-321")).toBe("987654321"));
  it("calcula días en hora de Lima", () => {
    expect(startOfLimaDay(new Date("2026-12-03T03:00:00Z")).toISOString()).toBe("2026-12-02T05:00:00.000Z");
    expect(parseLimaDate("2026-12-03", true).toISOString()).toBe("2026-12-04T04:59:59.999Z");
  });
  it("suma meses sin desbordar el mes", () => {
    expect(addMonths(new Date("2027-01-31T12:00:00Z"), 1).toISOString().slice(0, 10)).toBe("2027-02-28");
  });
  it("deriva el vencimiento de la suscripción", () => {
    const past = new Date(Date.now() - 1000);
    expect(effectiveStatus({ status: "ACTIVE", currentPeriodEnd: past, cancelAtPeriodEnd: false })).toBe("EXPIRED");
    expect(effectiveStatus({ status: "ACTIVE", currentPeriodEnd: past, cancelAtPeriodEnd: true })).toBe("CANCELLED");
  });
  it("el operador no puede ajustar, revertir ni configurar", () => {
    const operator = ROLE_DEFINITIONS.OPERATOR.permissions;
    for (const permission of ["operations.adjust", "operations.reverse", "program.manage", "staff.manage"] as const) {
      expect(operator).not.toContain(permission);
    }
    expect(ROLE_DEFINITIONS.CUSTOMER.permissions).toEqual(["portal.access"]);
  });
});
