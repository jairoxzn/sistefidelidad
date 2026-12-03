import { z } from "zod";
import {
  color, email, imageUrl, optionalDate, optionalEmail, optionalText, optionalUuid, password, phone, text, uuid,
} from "./common";
import { BUSINESS_CATEGORIES } from "./auth";

const status = z.enum(["ACTIVE", "INACTIVE"]);

export const customerSchema = z.object({
  firstName: text(2, 60),
  lastName: text(2, 60),
  phone,
  email: optionalEmail,
  documentId: optionalText(15),
  birthDate: optionalDate,
  status,
  consentEmail: z.boolean(),
  consentWhatsapp: z.boolean(),
});
export type CustomerInput = z.output<typeof customerSchema>;

export const branchSchema = z.object({
  name: text(2, 60),
  address: optionalText(160),
  phone: optionalText(20),
  status,
  allowEarn: z.boolean(),
  allowRedeem: z.boolean(),
});
export type BranchInput = z.output<typeof branchSchema>;

export const staffSchema = z.object({
  name: text(2, 80),
  email,
  password: z.union([z.literal(""), password]).optional(),
  role: z.enum(["BUSINESS_ADMIN", "MANAGER", "OPERATOR"]),
  phone: optionalText(20),
  position: optionalText(60),
  branchIds: z.array(uuid),
  status,
});
export type StaffInput = z.output<typeof staffSchema>;

export const businessSchema = z.object({
  tradeName: text(2, 80),
  legalName: optionalText(120),
  taxId: z.union([z.literal(""), z.string().regex(/^\d{11}$/, "El RUC tiene 11 dígitos")]).nullish().transform((v) => v || null),
  category: z.enum(BUSINESS_CATEGORIES, "Seleccione un rubro"),
  address: optionalText(160),
  phone: optionalText(20),
  email: optionalEmail,
  facebook: optionalText(160),
  instagram: optionalText(160),
  tiktok: optionalText(160),
  website: optionalText(160),
  whatsapp: optionalText(20),
});
export type BusinessInput = z.output<typeof businessSchema>;

export const brandSchema = z.object({
  logoUrl: imageUrl,
  coverUrl: imageUrl,
  primaryColor: color,
  secondaryColor: color,
  programName: text(2, 60),
  pointsLabel: text(2, 20),
  welcomeMessage: optionalText(240),
  terms: optionalText(4000),
});
export type BrandInput = z.output<typeof brandSchema>;

export { optionalUuid };
