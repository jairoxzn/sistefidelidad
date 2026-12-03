/** Datos de la empresa y su marca (White Label). */
import { withTenant } from "@/lib/prisma";
import { assertCan, type TenantContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import type { BrandInput, BusinessInput } from "@/lib/validations/business";

export const getTenant = (ctx: TenantContext) =>
  withTenant(ctx.tenantId, (tx) => tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId } }));

export function updateBusiness(ctx: TenantContext, input: BusinessInput) {
  assertCan(ctx, "settings.manage");
  const { facebook, instagram, tiktok, website, whatsapp, ...data } = input;
  return withTenant(ctx.tenantId, async (tx) => {
    await tx.tenant.update({
      where: { id: ctx.tenantId },
      data: { ...data, social: { facebook, instagram, tiktok, website, whatsapp } },
    });
    await audit(tx, ctx, "tenant.updated", "tenant", ctx.tenantId);
  });
}

export function updateBrand(ctx: TenantContext, input: BrandInput) {
  assertCan(ctx, "settings.manage");
  return withTenant(ctx.tenantId, async (tx) => {
    await tx.tenant.update({ where: { id: ctx.tenantId }, data: input });
    await audit(tx, ctx, "tenant.brand_updated", "tenant", ctx.tenantId);
  });
}
