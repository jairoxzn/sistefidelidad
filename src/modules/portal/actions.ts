"use server";

import { AuthError } from "next-auth";
import { z } from "zod";
import { runAction } from "@/lib/action";
import { signIn, signOut } from "@/lib/auth";
import { withTenant } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { getClientIp, requireCustomer } from "@/lib/tenant-context";
import { portalLoginSchema, portalProfileSchema, portalRegisterSchema } from "@/lib/validations/auth";
import { idempotencyKey, uuid } from "@/lib/validations/common";
import { saveConsents } from "@/modules/customers/service";
import { registerCustomerAccess } from "@/modules/portal/service";
import { cancelRedemption, requestRedemption } from "@/services/redemption-service";

async function signInCustomer(slug: string, phone: string, password: string) {
  try {
    await signIn("customer", { slug, phone, password, redirect: false });
  } catch (error) {
    if (error instanceof AuthError) {
      const code = (error as { code?: string }).code;
      throw new AppError("UNAUTHENTICATED", code && code !== "credentials" ? code : "Teléfono o contraseña incorrectos");
    }
    throw error;
  }
}

export async function portalLoginAction(slug: string, values: unknown) {
  return runAction(portalLoginSchema, values, async ({ phone, password }) => {
    await signInCustomer(slug, phone, password);
    return { redirectTo: `/portal/${slug}` };
  });
}

export async function portalRegisterAction(slug: string, values: unknown) {
  return runAction(portalRegisterSchema, values, async (data) => {
    await registerCustomerAccess(slug, data, await getClientIp());
    await signInCustomer(slug, data.phone, data.password);
    return { redirectTo: `/portal/${slug}` };
  });
}

export async function portalProfileAction(slug: string, values: unknown) {
  return runAction(
    portalProfileSchema,
    values,
    async (data) => {
      const { customerId, tenant } = await requireCustomer(slug);
      await withTenant(tenant.id, async (tx) => {
        await tx.customer.update({
          where: { id: customerId },
          data: {
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            birthDate: data.birthDate ? new Date(`${data.birthDate}T00:00:00Z`) : null,
          },
        });
        await saveConsents(tx, tenant.id, customerId, data, "portal");
      });
    },
    "Datos actualizados",
  );
}

export async function portalRedeemAction(slug: string, rewardId: string, key: string) {
  return runAction(z.object({ rewardId: uuid, key: idempotencyKey }), { rewardId, key }, async (data) => {
    const { ctx, customerId } = await requireCustomer(slug);
    const result = await requestRedemption(ctx, { customerId, rewardId: data.rewardId, idempotencyKey: data.key });
    return { code: result.code };
  }, "Canje generado. Muestre el código en el local.");
}

export async function portalCancelRedemptionAction(slug: string, redemptionId: string) {
  return runAction(uuid, redemptionId, async (id) => {
    const { ctx, customerId } = await requireCustomer(slug);
    await cancelRedemption(ctx, id, customerId);
  }, "Canje cancelado y puntos devueltos");
}

export async function portalLogoutAction(slug: string) {
  await signOut({ redirectTo: `/portal/${slug}` });
}
