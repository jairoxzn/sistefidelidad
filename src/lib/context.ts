import type { RoleCode } from "@/generated/prisma/enums";
import type { Permission } from "@/lib/permissions";
import { forbidden } from "@/lib/errors";

/** Quién ejecuta una operación de negocio. Siempre se deriva de la sesión. */
export type TenantContext = {
  tenantId: string;
  userId: string | null;
  actorName: string;
  role: RoleCode;
  permissions: ReadonlySet<string>;
  /** null = todas las sucursales; en otro caso, solo las asignadas. */
  branchIds: string[] | null;
  ip?: string;
};

export const can = (ctx: TenantContext, permission: Permission) => ctx.permissions.has(permission);

export function assertCan(ctx: TenantContext, permission: Permission): void {
  if (!can(ctx, permission)) throw forbidden();
}

export function assertBranchScope(ctx: TenantContext, branchId: string | null): void {
  if (ctx.branchIds && (!branchId || !ctx.branchIds.includes(branchId))) {
    throw forbidden("Esa sucursal no está asignada a su usuario");
  }
}
