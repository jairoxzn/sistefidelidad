/**
 * Punto único de autorización de la interfaz y las APIs: el negocio y el rol se
 * obtienen de la sesión y la membresía en la base, nunca de datos del cliente.
 */
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db, withTenant } from "@/lib/prisma";
import { can, type TenantContext } from "@/lib/context";
import type { Permission } from "@/lib/permissions";
import { clientIpFrom } from "@/lib/request-ip";
import { getRolePermissions } from "@/modules/auth/roles";
import { customerContext, getPublicTenant } from "@/modules/portal/service";
import { effectiveStatus } from "@/modules/subscriptions/service";

export const getClientIp = async () => clientIpFrom(await headers());

export const getCurrentUser = cache(async () => {
  const session = await auth();
  if (session?.user?.kind !== "staff") return null;
  const user = await db.user.findUnique({ where: { id: session.user.id } });
  if (!user || user.status !== "ACTIVE" || user.sessionVersion !== session.user.sessionVersion) return null;
  return { id: user.id, name: user.name, email: user.email, isSuperAdmin: user.isSuperAdmin, emailVerified: Boolean(user.emailVerifiedAt) };
});

export async function requireSuperadmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.isSuperAdmin) redirect("/dashboard");
  return { userId: user.id, name: user.name, email: user.email };
}

const loadMembership = cache(async (userId: string) => {
  const member = await db.tenantMember.findFirst({
    where: { userId, status: "ACTIVE" },
    include: { role: true, tenant: { include: { subscriptions: true } }, staff: { include: { branches: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (!member) return null;
  return { member, permissions: await getRolePermissions(member.role.code) };
});

export async function requireStaff(permission?: Permission) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.isSuperAdmin) redirect("/superadmin");
  const found = await loadMembership(user.id);
  if (!found) redirect("/account-blocked?reason=membership");
  const { member, permissions } = found;
  if (member.tenant.status !== "ACTIVE") redirect("/account-blocked?reason=suspended");

  const ctx: TenantContext = {
    tenantId: member.tenantId,
    userId: user.id,
    actorName: user.name,
    role: member.role.code,
    permissions,
    branchIds: member.role.code === "BUSINESS_ADMIN" ? null : (member.staff?.branches.map((b) => b.branchId) ?? []),
    ip: await getClientIp(),
  };
  if (permission && !can(ctx, permission)) redirect("/dashboard?denied=1");

  const subscription = member.tenant.subscriptions[0] ?? null;
  return {
    ctx,
    user,
    tenant: { id: member.tenant.id, name: member.tenant.tradeName, slug: member.tenant.slug, logoUrl: member.tenant.logoUrl, pointsLabel: member.tenant.pointsLabel },
    subscription: subscription
      ? { status: effectiveStatus(subscription), currentPeriodEnd: subscription.currentPeriodEnd }
      : null,
  };
}

export const getPortalTenant = cache(async (slug: string) => {
  const tenant = await getPublicTenant(slug);
  if (!tenant) notFound();
  return tenant;
});

/** Sesión de cliente válida para ESTE negocio, o null. */
export const getPortalCustomer = cache(async (slug: string) => {
  const tenant = await getPortalTenant(slug);
  const session = await auth();
  if (session?.user?.kind !== "customer" || session.user.tenantId !== tenant.id) return null;
  const customer = await withTenant(tenant.id, (tx) =>
    tx.customer.findFirst({ where: { id: session.user.id, tenantId: tenant.id, status: "ACTIVE" } }),
  );
  if (!customer || customer.portalSessionVersion !== session.user.sessionVersion) return null;
  return {
    tenant,
    customerId: customer.id,
    firstName: customer.firstName,
    ctx: customerContext(tenant.id, `${customer.firstName} ${customer.lastName}`),
  };
});

export async function requireCustomer(slug: string) {
  const session = await getPortalCustomer(slug);
  if (!session) redirect(`/portal/${slug}`);
  return session;
}
