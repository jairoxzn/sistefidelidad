/** Cuentas de usuarios (personal y plataforma): autenticación, verificación y recuperación. */
import type { TokenType } from "@/generated/prisma/enums";
import { db } from "@/lib/prisma";
import { AppError, invalid } from "@/lib/errors";
import { hashPassword, randomToken, sha256, verifyPassword } from "@/lib/utils/crypto";
import { rateLimit } from "@/lib/rate-limit";
import { appUrl, emailConfigured, sendMail } from "@/lib/email";

// Hash señuelo: iguala el tiempo de respuesta cuando el correo no existe.
const decoyHash = hashPassword("decoy-password-1");

export async function authenticateUser(email: string, password: string, ip: string) {
  await rateLimit(`login:${email}`, 8, 900);
  await rateLimit(`login-ip:${ip}`, 40, 900);
  const user = await db.user.findUnique({ where: { email } });
  const ok = await verifyPassword(user?.passwordHash ?? (await decoyHash), password);
  if (!user || !ok || user.status !== "ACTIVE") return null;
  // Las credenciales demo solo funcionan fuera de producción.
  if (user.isDemo && process.env.NODE_ENV === "production") return null;
  if (!user.emailVerifiedAt && emailConfigured()) {
    throw new AppError("FORBIDDEN", "Verifique su correo antes de ingresar");
  }
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return user;
}

const TOKEN_HOURS: Record<TokenType, number> = { EMAIL_VERIFICATION: 48, PASSWORD_RESET: 1 };

async function issueToken(userId: string, type: TokenType): Promise<string> {
  const token = randomToken(32);
  await db.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } });
  await db.authToken.create({
    data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + TOKEN_HOURS[type] * 3_600_000) },
  });
  return token;
}

/** Consume un token de un solo uso. */
async function consumeToken(token: string, type: TokenType): Promise<string> {
  const row = await db.authToken.findUnique({ where: { tokenHash: sha256(token) } });
  const claimed =
    row && row.type === type
      ? await db.authToken.updateMany({
          where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
          data: { usedAt: new Date() },
        })
      : { count: 0 };
  if (!row || claimed.count !== 1) throw invalid("El enlace no es válido o ya venció");
  return row.userId;
}

export async function sendVerificationEmail(user: { id: string; email: string; name: string }) {
  const token = await issueToken(user.id, "EMAIL_VERIFICATION");
  return sendMail({
    to: user.email,
    subject: "Verifique su correo · LoyaltyHub",
    text: `Hola ${user.name},\n\nConfirme su correo en este enlace (vence en 48 horas):\n${appUrl(`/verify-email?token=${token}`)}`,
  });
}

export async function verifyEmail(token: string) {
  const userId = await consumeToken(token, "EMAIL_VERIFICATION");
  await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
}

/** Responde igual exista o no la cuenta, para no revelar correos registrados. */
export async function requestPasswordReset(email: string, ip: string) {
  await rateLimit(`reset:${email}`, 3, 3600);
  await rateLimit(`reset-ip:${ip}`, 15, 3600);
  const user = await db.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE") return;
  const token = await issueToken(user.id, "PASSWORD_RESET");
  await sendMail({
    to: user.email,
    subject: "Restablecer contraseña · LoyaltyHub",
    text: `Hola ${user.name},\n\nCree una nueva contraseña (el enlace vence en 1 hora):\n${appUrl(`/reset-password?token=${token}`)}\n\nSi no lo solicitó, ignore este mensaje.`,
  });
}

export async function resetPassword(token: string, password: string) {
  const userId = await consumeToken(token, "PASSWORD_RESET");
  await db.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(password),
      sessionVersion: { increment: 1 }, // cierra todas las sesiones abiertas
      emailVerifiedAt: new Date(), // demostró control del correo
    },
  });
}
