/** Tarjetas digitales. El QR solo contiene un token aleatorio revocable. */
import QRCode from "qrcode";
import { withTenant, type Tx } from "@/lib/prisma";
import { assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { notFound } from "@/lib/errors";
import { randomToken } from "@/lib/utils/crypto";

const PREFIX = "LH1:";

export const qrPayload = (token: string) => `${PREFIX}${token}`;

export const qrSvg = (token: string) => QRCode.toString(qrPayload(token), { type: "svg", margin: 1, errorCorrectionLevel: "M" });

export async function ensureCard(tx: Tx, tenantId: string, customerId: string) {
  const active = await tx.customerCard.findFirst({ where: { tenantId, customerId, status: "ACTIVE" } });
  return active ?? tx.customerCard.create({ data: { tenantId, customerId, token: randomToken(24) } });
}

/** Revoca la tarjeta actual y emite otra (pérdida o uso indebido). */
export function regenerateCard(ctx: TenantContext, customerId: string) {
  assertCan(ctx, "customers.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const customer = await tx.customer.findFirst({ where: { id: customerId, tenantId: ctx.tenantId } });
    if (!customer) throw notFound("El cliente");
    await tx.customerCard.updateMany({
      where: { tenantId: ctx.tenantId, customerId, status: "ACTIVE" },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
    const card = await ensureCard(tx, ctx.tenantId, customerId);
    await audit(tx, ctx, "card.regenerated", "customer", customerId);
    return card;
  });
}

/** Identifica al cliente de un QR dentro del negocio del empleado (RLS impide otros). */
export function resolveQr(ctx: TenantContext, scanned: string): Promise<{ customerId: string }> {
  assertCan(ctx, "customers.view");
  const token = scanned.trim().startsWith(PREFIX) ? scanned.trim().slice(PREFIX.length) : "";
  return withTenant(ctx.tenantId, async (tx) => {
    const card = token
      ? await tx.customerCard.findFirst({ where: { token, tenantId: ctx.tenantId, status: "ACTIVE" } })
      : null;
    if (!card) throw notFound("La tarjeta escaneada (no es válida, fue revocada o es de otro negocio)");
    return { customerId: card.customerId };
  });
}
