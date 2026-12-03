import { z } from "zod";
import {
  color, decimal, idempotencyKey, imageUrl, integer, optionalDate, optionalDecimal, optionalInteger, optionalText,
  optionalUuid, requiredDate, text, uuid,
} from "./common";

export const programSchema = z.object({
  name: text(2, 60),
  type: z.enum(["POINTS", "VISITS", "HYBRID"]),
  tierBasis: z.enum(["LIFETIME_POINTS", "LIFETIME_SPEND"]),
});
export type ProgramInput = z.output<typeof programSchema>;

export const ruleSchema = z.object({
  amountPerUnit: decimal(0.01, 100_000),
  pointsPerUnit: decimal(0, 100_000),
  minPurchaseAmount: decimal(0),
  bonusMinAmount: optionalDecimal(0.01),
  bonusPoints: decimal(0),
  pointsExpireDays: optionalInteger(1, 3650),
  visitsRequired: integer(1, 1000),
  maxVisitsPerDay: integer(1, 50),
  visitRewardId: optionalUuid,
  conditions: optionalText(1000),
  branchIds: z.array(uuid),
});
export type RuleInput = z.output<typeof ruleSchema>;

export const tierSchema = z.object({
  name: text(2, 30),
  threshold: decimal(0),
  color,
  benefits: optionalText(300),
});
export type TierInput = z.output<typeof tierSchema>;

export const rewardSchema = z
  .object({
    name: text(2, 80),
    description: optionalText(400),
    imageUrl,
    type: z.enum(["FREE_PRODUCT", "FREE_SERVICE", "PERCENT_DISCOUNT", "FIXED_DISCOUNT", "COUPON", "GIFT"]),
    discountValue: optionalDecimal(0.01),
    pointsCost: decimal(0),
    stock: optionalInteger(0),
    validFrom: optionalDate,
    validTo: optionalDate,
    minTierId: optionalUuid,
    branchIds: z.array(uuid),
    status: z.enum(["ACTIVE", "INACTIVE"]),
  })
  .refine((v) => !v.validFrom || !v.validTo || v.validFrom <= v.validTo, {
    path: ["validTo"],
    message: "Debe ser posterior al inicio",
  })
  .refine((v) => !["PERCENT_DISCOUNT", "FIXED_DISCOUNT"].includes(v.type) || v.discountValue !== null, {
    path: ["discountValue"],
    message: "Indique el valor del descuento",
  })
  .refine((v) => v.type !== "PERCENT_DISCOUNT" || (v.discountValue ?? 0) <= 100, {
    path: ["discountValue"],
    message: "Máximo 100%",
  });
export type RewardInput = z.output<typeof rewardSchema>;

export const campaignSchema = z
  .object({
    name: text(2, 80),
    description: optionalText(400),
    type: z.enum(["DOUBLE_POINTS", "FIRST_PURCHASE", "BIRTHDAY", "INACTIVE_CUSTOMERS", "SEASONAL"]),
    benefit: z.enum(["MULTIPLIER", "BONUS_POINTS"]),
    benefitValue: decimal(0.01, 100_000),
    startsAt: requiredDate,
    endsAt: requiredDate,
    minPurchase: optionalDecimal(0),
    inactiveDays: optionalInteger(1, 1000),
    maxUsesPerCustomer: optionalInteger(1),
    maxTotalUses: optionalInteger(1),
    status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "ENDED"]),
  })
  .refine((v) => v.startsAt <= v.endsAt, { path: ["endsAt"], message: "Debe ser posterior al inicio" })
  .refine((v) => v.benefit !== "MULTIPLIER" || (v.benefitValue > 1 && v.benefitValue <= 10), {
    path: ["benefitValue"],
    message: "El multiplicador debe estar entre 1 y 10",
  })
  .refine((v) => v.type !== "INACTIVE_CUSTOMERS" || v.inactiveDays !== null, {
    path: ["inactiveDays"],
    message: "Indique los días de inactividad",
  });
export type CampaignInput = z.output<typeof campaignSchema>;

export const purchaseSchema = z.object({
  customerId: uuid,
  branchId: uuid,
  amount: decimal(0.01, 1_000_000),
  reference: optionalText(60),
  idempotencyKey,
});

export const visitSchema = z.object({ customerId: uuid, branchId: uuid, idempotencyKey });

export const adjustSchema = z.object({
  customerId: uuid,
  points: decimal(-1_000_000, 1_000_000).refine((v) => v !== 0, "No puede ser cero"),
  reason: text(5, 200),
  idempotencyKey,
});

export const reverseSchema = z.object({
  transactionId: uuid,
  reason: text(5, 200),
  kind: z.enum(["REVERSAL", "REFUND"]),
});

export const redemptionRequestSchema = z.object({
  customerId: uuid,
  rewardId: uuid,
  branchId: optionalUuid,
  idempotencyKey,
});
