import { z } from "zod";
import { email, password, phone, text, optionalEmail, optionalDate } from "./common";

export const BUSINESS_CATEGORIES = [
  "Barbería", "Restaurante", "Cafetería", "Tienda de ropa", "Minimarket", "Gimnasio", "Farmacia",
  "Hotel", "Salón de belleza", "Spa", "Clínica", "Ferretería", "Otro",
] as const;

export const loginSchema = z.object({ email, password: z.string().min(1, "Ingrese su contraseña").max(100) });

export const registerSchema = z.object({
  businessName: text(2, 80),
  category: z.enum(BUSINESS_CATEGORIES, "Seleccione un rubro"),
  name: text(2, 80),
  email,
  password,
  acceptTerms: z.boolean().refine((v) => v, "Debe aceptar los términos y la política de privacidad"),
});

export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password });

export const portalLoginSchema = z.object({ phone, password: z.string().min(1, "Ingrese su contraseña").max(100) });

export const portalRegisterSchema = z.object({
  firstName: text(2, 60),
  lastName: text(2, 60),
  phone,
  email: optionalEmail,
  password,
  activationCode: z.string().trim().toUpperCase().max(20).optional(),
  acceptTerms: z.boolean().refine((v) => v, "Debe aceptar el tratamiento de sus datos"),
  consentEmail: z.boolean(),
  consentWhatsapp: z.boolean(),
});

export const portalProfileSchema = z.object({
  firstName: text(2, 60),
  lastName: text(2, 60),
  email: optionalEmail,
  birthDate: optionalDate,
  consentEmail: z.boolean(),
  consentWhatsapp: z.boolean(),
});
