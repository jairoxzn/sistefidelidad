"use server";

import { AuthError } from "next-auth";
import { z } from "zod";
import { runAction } from "@/lib/action";
import { signIn, signOut } from "@/lib/auth";
import { db } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { emailConfigured } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { getPlatformSettings } from "@/lib/settings";
import { getClientIp, getCurrentUser } from "@/lib/tenant-context";
import { forgotSchema, loginSchema, registerSchema, resetSchema } from "@/lib/validations/auth";
import { requestPasswordReset, resetPassword, sendVerificationEmail } from "@/modules/auth/service";
import { createTenantWithOwner } from "@/modules/tenants/provisioning";

async function signInStaff(email: string, password: string) {
  try {
    await signIn("staff", { email, password, redirect: false });
  } catch (error) {
    if (error instanceof AuthError) {
      const code = (error as { code?: string }).code;
      throw new AppError("UNAUTHENTICATED", code && code !== "credentials" ? code : "Correo o contraseña incorrectos");
    }
    throw error;
  }
}

export async function loginAction(values: unknown) {
  return runAction(loginSchema, values, async ({ email, password }) => {
    await signInStaff(email, password);
    const user = await db.user.findUnique({ where: { email }, select: { isSuperAdmin: true } });
    return { redirectTo: user?.isSuperAdmin ? "/superadmin" : "/dashboard" };
  });
}

export async function registerAction(values: unknown) {
  return runAction(registerSchema, values, async (data) => {
    await rateLimit(`signup:${await getClientIp()}`, 5, 3600);
    if (!(await getPlatformSettings(db)).allowSignups) throw new AppError("FORBIDDEN", "El registro de nuevos negocios está cerrado");
    const { user } = await createTenantWithOwner({
      tradeName: data.businessName,
      category: data.category,
      ownerName: data.name,
      ownerEmail: data.email,
      ownerPassword: data.password,
    });
    await sendVerificationEmail(user);
    if (emailConfigured()) return { redirectTo: "/login?registered=1" };
    await signInStaff(data.email, data.password);
    return { redirectTo: "/dashboard" };
  });
}

export async function forgotPasswordAction(values: unknown) {
  return runAction(
    forgotSchema,
    values,
    async ({ email }) => requestPasswordReset(email, await getClientIp()),
    emailConfigured()
      ? "Si el correo existe, recibirá un enlace para restablecer su contraseña."
      : "El servicio de correo no está configurado. En desarrollo, el enlace aparece en la consola del servidor.",
  );
}

export async function resetPasswordAction(values: unknown) {
  return runAction(resetSchema, values, async ({ token, password }) => {
    await resetPassword(token, password);
    return { redirectTo: "/login?reset=1" };
  });
}

export async function resendVerificationAction() {
  return runAction(
    z.any(),
    null,
    async () => {
      const user = await getCurrentUser();
      if (!user) throw new AppError("UNAUTHENTICATED", "Inicie sesión");
      await rateLimit(`verify:${user.id}`, 3, 3600);
      await sendVerificationEmail(user);
    },
    emailConfigured() ? "Enlace de verificación enviado" : "Correo no configurado: revise la consola del servidor",
  );
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
