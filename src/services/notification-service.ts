/**
 * Cola de notificaciones. Solo se encola a clientes con consentimiento vigente.
 * Correo: se envía por SMTP si está configurado. WhatsApp: aún no integrado
 * (los mensajes quedan pendientes, no se simulan como enviados).
 */
import type { ConsentChannel } from "@/generated/prisma/enums";
import { withTenant, type Tx } from "@/lib/prisma";
import { assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { conflict, notFound } from "@/lib/errors";
import { emailConfigured, sendMail } from "@/lib/email";

/** El consentimiento vigente es el registro más reciente de cada cliente en el canal. */
export async function consentingCustomerIds(tx: Tx, tenantId: string, channel: ConsentChannel): Promise<Set<string>> {
  const rows = await tx.customerConsent.findMany({
    where: { tenantId, channel },
    orderBy: [{ customerId: "asc" }, { createdAt: "desc" }],
    distinct: ["customerId"],
    select: { customerId: true, granted: true },
  });
  return new Set(rows.filter((r) => r.granted).map((r) => r.customerId));
}

export function queueCampaignNotifications(ctx: TenantContext, campaignId: string, channel: ConsentChannel) {
  assertCan(ctx, "campaigns.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    const { tenantId } = ctx;
    const campaign = await tx.campaign.findFirst({ where: { id: campaignId, tenantId } });
    if (!campaign) throw notFound("La campaña");
    if (campaign.status !== "ACTIVE") throw conflict("Active la campaña antes de notificar");
    const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    const consenting = await consentingCustomerIds(tx, tenantId, channel);
    const already = await tx.notification.findMany({ where: { tenantId, campaignId, channel }, select: { customerId: true } });
    const skip = new Set(already.map((n) => n.customerId));
    const customers = await tx.customer.findMany({
      where: {
        tenantId,
        status: "ACTIVE",
        id: { in: [...consenting].filter((id) => !skip.has(id)) },
        ...(channel === "EMAIL" ? { email: { not: null } } : {}),
      },
      select: { id: true, firstName: true },
    });
    await tx.notification.createMany({
      data: customers.map((c) => ({
        tenantId,
        customerId: c.id,
        campaignId,
        channel,
        subject: `${tenant.tradeName}: ${campaign.name}`,
        body: `Hola ${c.firstName}, ${campaign.description ?? campaign.name}.\n\nPara dejar de recibir mensajes, desactívelos en su perfil del portal.`,
      })),
    });
    await audit(tx, ctx, "campaign.notifications_queued", "campaign", campaignId, { channel, count: customers.length });
    return { queued: customers.length };
  });
}

/** Envía los correos pendientes de un negocio (tarea programada). */
export async function dispatchPendingEmails(tenantId: string, limit = 50): Promise<number> {
  if (!emailConfigured()) return 0;
  const pending = await withTenant(tenantId, (tx) =>
    tx.notification.findMany({
      where: { tenantId, status: "PENDING", channel: "EMAIL" },
      include: { customer: { select: { id: true, email: true } } },
      take: limit,
    }),
  );
  const consenting = await withTenant(tenantId, (tx) => consentingCustomerIds(tx, tenantId, "EMAIL"));
  let sent = 0;
  for (const item of pending) {
    let status: "SENT" | "FAILED" | "SKIPPED" = "SKIPPED";
    let error: string | null = null;
    // El consentimiento se vuelve a comprobar al enviar: pudo revocarse.
    if (item.customer.email && consenting.has(item.customer.id)) {
      try {
        await sendMail({ to: item.customer.email, subject: item.subject, text: item.body });
        status = "SENT";
        sent += 1;
      } catch (cause) {
        status = "FAILED";
        error = cause instanceof Error ? cause.message.slice(0, 300) : "Error de envío";
      }
    }
    await withTenant(tenantId, (tx) =>
      tx.notification.update({ where: { id: item.id }, data: { status, error, sentAt: status === "SENT" ? new Date() : null } }),
    );
  }
  return sent;
}
