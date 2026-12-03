import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { expireSubscriptions } from "@/modules/tenants/platform-service";
import { expirePoints } from "@/services/loyalty-engine";
import { dispatchPendingEmails } from "@/services/notification-service";
import { expireRedemptions } from "@/services/redemption-service";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Vence canjes, puntos y suscripciones; envía correos en cola; limpia datos temporales. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const summary = { redemptions: 0, accountsWithExpiredPoints: 0, emails: 0, subscriptions: 0, failedTenants: 0 };
  const tenants = await db.tenant.findMany({ where: { status: "ACTIVE" }, select: { id: true } });
  for (const { id } of tenants) {
    try {
      // Primero canjes: sus puntos devueltos pueden estar ya vencidos.
      summary.redemptions += await expireRedemptions(id);
      summary.accountsWithExpiredPoints += await expirePoints(id);
      summary.emails += await dispatchPendingEmails(id);
    } catch (error) {
      summary.failedTenants += 1;
      console.error(`Mantenimiento falló para el tenant ${id}`, error);
    }
  }
  summary.subscriptions = await expireSubscriptions();
  const dayAgo = new Date(Date.now() - 86_400_000);
  await db.rateLimit.deleteMany({ where: { windowStart: { lt: dayAgo } } });
  await db.authToken.deleteMany({ where: { expiresAt: { lt: dayAgo } } });
  return NextResponse.json(summary);
}
