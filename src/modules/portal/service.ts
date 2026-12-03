/** Acceso de clientes al portal: credenciales independientes en cada negocio. */
import { db, withTenant } from "@/lib/prisma";
import type { TenantContext } from "@/lib/context";
import { ROLE_DEFINITIONS } from "@/lib/permissions";
import { AppError, conflict, isUniqueViolation, notFound } from "@/lib/errors";
import { hashPassword, sha256, verifyPassword } from "@/lib/utils/crypto";
import { rateLimit } from "@/lib/rate-limit";
import { createCustomerInTx, saveConsents } from "@/modules/customers/service";

const decoyHash = hashPassword("decoy-password-1");

/** Datos públicos de la marca; resuelve el negocio a partir del enlace. */
export function getPublicTenant(slug: string) {
  return db.tenant.findFirst({
    where: { slug, status: "ACTIVE" },
    select: {
      id: true, slug: true, tradeName: true, logoUrl: true, coverUrl: true, primaryColor: true, secondaryColor: true,
      programName: true, pointsLabel: true, welcomeMessage: true, terms: true, address: true, phone: true, email: true, social: true,
    },
  });
}

export const customerContext = (tenantId: string, name: string): TenantContext => ({
  tenantId,
  userId: null,
  actorName: `Cliente: ${name}`,
  role: "CUSTOMER",
  permissions: new Set(ROLE_DEFINITIONS.CUSTOMER.permissions),
  branchIds: null,
});

export async function authenticateCustomer(slug: string, phone: string, password: string, ip: string) {
  await rateLimit(`portal:${slug}:${phone}`, 8, 900);
  await rateLimit(`portal-ip:${ip}`, 40, 900);
  const tenant = await getPublicTenant(slug);
  const customer = tenant
    ? await withTenant(tenant.id, (tx) => tx.customer.findFirst({ where: { tenantId: tenant.id, phone, status: "ACTIVE" } }))
    : null;
  const ok = await verifyPassword(customer?.portalPasswordHash ?? (await decoyHash), password);
  if (!tenant || !customer?.portalPasswordHash || !ok) return null;
  // Los accesos de negocios demo solo funcionan fuera de producción.
  if (process.env.NODE_ENV === "production" && (await db.tenantMember.findFirst({ where: { tenantId: tenant.id, user: { isDemo: true } } }))) {
    return null;
  }
  return { tenant, customer };
}

export type PortalRegistration = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  password: string;
  activationCode?: string;
  consentEmail: boolean;
  consentWhatsapp: boolean;
};

/**
 * Registro o activación. Si el teléfono ya existe, solo el código que entrega el
 * negocio permite fijar la contraseña: conocer un teléfono no da acceso a la cuenta.
 */
export async function registerCustomerAccess(slug: string, input: PortalRegistration, ip: string) {
  await rateLimit(`portal-register:${slug}:${input.phone}`, 6, 3600);
  await rateLimit(`portal-register-ip:${ip}`, 20, 3600);
  const tenant = await getPublicTenant(slug);
  if (!tenant) throw notFound("El negocio");
  const portalPasswordHash = await hashPassword(input.password);
  const tenantId = tenant.id;

  await withTenant(tenantId, async (tx) => {
    const existing = await tx.customer.findFirst({ where: { tenantId, phone: input.phone } });
    if (existing) {
      const validCode =
        existing.status === "ACTIVE" &&
        input.activationCode &&
        existing.activationCodeHash === sha256(input.activationCode) &&
        existing.activationExpiresAt !== null &&
        existing.activationExpiresAt > new Date();
      if (!validCode) {
        throw new AppError("FORBIDDEN", "Este teléfono ya está registrado. Pida un código de activación en el local.");
      }
      await tx.customer.update({
        where: { id: existing.id },
        data: {
          portalPasswordHash,
          portalSessionVersion: { increment: 1 },
          activationCodeHash: null,
          activationExpiresAt: null,
          email: existing.email ?? input.email,
        },
      });
      await saveConsents(tx, tenantId, existing.id, input, "portal");
      return;
    }
    const customer = await createCustomerInTx(
      tx,
      tenantId,
      { ...input, documentId: null, birthDate: null, status: "ACTIVE" },
      "portal",
    );
    await tx.customer.update({ where: { id: customer.id }, data: { portalPasswordHash } });
  }).catch((error) => {
    if (isUniqueViolation(error)) throw conflict("Ese teléfono ya está registrado");
    // El cliente no necesita conocer los límites del plan del negocio.
    if (error instanceof AppError && ["LIMIT_REACHED", "SUBSCRIPTION_INACTIVE"].includes(error.code)) {
      throw conflict("Este negocio no admite nuevos registros por ahora. Consulte en el local.");
    }
    throw error;
  });
}
