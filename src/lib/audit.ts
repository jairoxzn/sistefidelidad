import type { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/prisma";
import type { TenantContext } from "@/lib/context";

export function audit(tx: Tx, ctx: TenantContext, action: string, entity: string, entityId?: string, data?: Prisma.InputJsonValue) {
  return tx.auditLog.create({
    data: { tenantId: ctx.tenantId, userId: ctx.userId, actorName: ctx.actorName, action, entity, entityId, data, ip: ctx.ip },
  });
}
