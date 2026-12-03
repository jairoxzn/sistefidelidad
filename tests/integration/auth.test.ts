import { describe, expect, it, vi } from "vitest";
import { db } from "@/lib/prisma";
import { verifyPassword } from "@/lib/utils/crypto";
import { authenticateUser, requestPasswordReset, resetPassword, sendVerificationEmail, verifyEmail } from "@/modules/auth/service";
import { rateLimit } from "@/lib/rate-limit";
import { key, setupTenant } from "./helpers";

/** Sin SMTP, en desarrollo el enlace se imprime en consola: de ahí se toma el token. */
async function captureToken(run: () => Promise<unknown>) {
  const spy = vi.spyOn(console, "info").mockImplementation(() => {});
  try {
    await run();
    return spy.mock.calls.flat().join(" ").match(/token=([\w-]+)/)?.[1];
  } finally {
    spy.mockRestore();
  }
}

describe("autenticación", () => {
  it("inicia sesión solo con la contraseña correcta", async () => {
    const t = await setupTenant("Acceso");
    expect((await authenticateUser(t.user.email, "Secreta123", key()))?.id).toBe(t.user.id);
    expect(await authenticateUser(t.user.email, "otra-clave-1", key())).toBeNull();
    expect(await authenticateUser(`nadie-${key()}@test.local`, "Secreta123", key())).toBeNull();
  });

  it("recupera la contraseña con un enlace de un solo uso y cierra sesiones", async () => {
    const t = await setupTenant("Reset");
    const token = await captureToken(() => requestPasswordReset(t.user.email, key()));
    expect(token).toBeTruthy();
    await resetPassword(token!, "NuevaClave456");
    const user = await db.user.findUniqueOrThrow({ where: { id: t.user.id } });
    expect(await verifyPassword(user.passwordHash, "NuevaClave456")).toBe(true);
    expect(user.sessionVersion).toBe(1);
    await expect(resetPassword(token!, "OtraClave789")).rejects.toThrow(/no es válido/);
  });

  it("verifica el correo", async () => {
    const t = await setupTenant("Verifica");
    const token = await captureToken(() => sendVerificationEmail(t.user));
    await verifyEmail(token!);
    expect((await db.user.findUniqueOrThrow({ where: { id: t.user.id } })).emailVerifiedAt).not.toBeNull();
    await expect(verifyEmail(token!)).rejects.toThrow();
  });

  it("limita los intentos repetidos", async () => {
    const bucket = `test:${key()}`;
    await rateLimit(bucket, 2, 60);
    await rateLimit(bucket, 2, 60);
    await expect(rateLimit(bucket, 2, 60)).rejects.toThrow(/Demasiados intentos/);
  });
});
