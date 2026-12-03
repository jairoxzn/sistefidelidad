import { z } from "zod";
import { decimal, email, integer, optionalDecimal, optionalInteger, optionalText, password, text, uuid } from "./common";
import { BUSINESS_CATEGORIES } from "./auth";

export const tenantCreateSchema = z.object({
  tradeName: text(2, 80),
  category: z.enum(BUSINESS_CATEGORIES, "Seleccione un rubro"),
  ownerName: text(2, 80),
  ownerEmail: email,
  ownerPassword: password,
  planId: uuid,
});
export type TenantCreateInput = z.output<typeof tenantCreateSchema>;

export const planSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,20}$/, "Solo letras, números y _"),
  name: text(2, 40),
  description: optionalText(200),
  priceMonthly: optionalDecimal(0),
  priceYearly: optionalDecimal(0),
  maxBranches: optionalInteger(1),
  maxCustomers: optionalInteger(1),
  maxStaff: optionalInteger(1),
  isActive: z.boolean(),
  sortOrder: integer(0, 1000),
});
export type PlanInput = z.output<typeof planSchema>;

export const subscriptionAdminSchema = z.object({
  planId: uuid,
  status: z.enum(["TRIALING", "ACTIVE", "SUSPENDED", "CANCELLED", "EXPIRED"]),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]),
  price: decimal(0),
  currentPeriodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Seleccione una fecha"),
  maxBranches: optionalInteger(1),
  maxCustomers: optionalInteger(1),
  maxStaff: optionalInteger(1),
});
export type SubscriptionAdminInput = z.output<typeof subscriptionAdminSchema>;

export const paymentSchema = z.object({
  amount: decimal(0.01),
  method: z.enum(["CASH", "BANK_TRANSFER", "YAPE", "PLIN", "CARD", "OTHER"]),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]),
  reference: optionalText(80),
});
export type PaymentInput = z.output<typeof paymentSchema>;
