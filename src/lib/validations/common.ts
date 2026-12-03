import { z } from "zod";
import { normalizePhone } from "@/lib/utils/format";

export const text = (min: number, max: number) =>
  z.string().trim().min(min, min <= 1 ? "Campo obligatorio" : `Mínimo ${min} caracteres`).max(max, `Máximo ${max} caracteres`);

export const optionalText = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres`).nullish().transform((v) => v || null);

export const email = z.string().trim().toLowerCase().pipe(z.email("Correo inválido"));

export const optionalEmail = z
  .union([z.literal(""), email])
  .nullish()
  .transform((v) => v || null);

export const password = z
  .string()
  .min(8, "Mínimo 8 caracteres")
  .max(100, "Máximo 100 caracteres")
  .regex(/[a-zA-Z]/, "Incluya al menos una letra")
  .regex(/\d/, "Incluya al menos un número");

export const phone = z
  .string()
  .transform(normalizePhone)
  .pipe(z.string().regex(/^\d{6,15}$/, "Teléfono inválido"));

export const uuid = z.uuid("Identificador inválido");

export const optionalUuid = z
  .union([z.literal(""), z.literal("none"), uuid])
  .nullish()
  .transform((v) => (v && v !== "none" ? v : null));

const blankToNull = (v: unknown) => (v === "" || v === undefined || v === null ? null : v);

export const decimal = (min = 0, max = 10_000_000) =>
  z.coerce
    .number("Ingrese un número")
    .min(min, `Mínimo ${min}`)
    .max(max, `Máximo ${max}`)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Máximo 2 decimales");

export const optionalDecimal = (min = 0, max = 10_000_000) => z.preprocess(blankToNull, decimal(min, max).nullable());

export const integer = (min = 0, max = 1_000_000) =>
  z.coerce.number("Ingrese un número").int("Debe ser un número entero").min(min, `Mínimo ${min}`).max(max, `Máximo ${max}`);

export const optionalInteger = (min = 0, max = 1_000_000) => z.preprocess(blankToNull, integer(min, max).nullable());

export const optionalDate = z
  .union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")])
  .nullish()
  .transform((v) => v || null);

export const requiredDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Seleccione una fecha");

export const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color hexadecimal, p. ej. #1C4E80");

/** URL https o archivo subido a la propia plataforma. */
export const imageUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || v.startsWith("/api/files/") || /^https:\/\/[^\s"'()]+$/.test(v), "Use una URL https o suba una imagen")
  .nullish()
  .transform((v) => v || null);

export const idempotencyKey = z.string().min(8).max(100);
