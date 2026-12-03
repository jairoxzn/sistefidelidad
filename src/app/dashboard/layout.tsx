import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/shared/action-button";
import { AppShell } from "@/components/layout/app-shell";
import type { NavItem } from "@/components/layout/nav";
import { can } from "@/lib/context";
import { emailConfigured } from "@/lib/email";
import { ROLE_LABELS, type Permission } from "@/lib/permissions";
import { requireStaff } from "@/lib/tenant-context";
import { formatDate } from "@/lib/utils/format";
import { resendVerificationAction } from "@/modules/auth/actions";
import { isOperationalStatus } from "@/modules/subscriptions/service";

export const metadata: Metadata = { title: "Panel", robots: { index: false } };

const NAV: (NavItem & { permission: Permission })[] = [
  { href: "/dashboard", label: "Resumen", icon: "dashboard", permission: "dashboard.view" },
  { href: "/dashboard/operate", label: "Caja", icon: "operate", permission: "operations.register" },
  { href: "/dashboard/customers", label: "Clientes", icon: "customers", permission: "customers.view" },
  { href: "/dashboard/redemptions", label: "Canjes", icon: "redemptions", permission: "redemptions.manage" },
  { href: "/dashboard/movements", label: "Movimientos", icon: "movements", permission: "operations.view" },
  { href: "/dashboard/rewards", label: "Recompensas", icon: "rewards", permission: "rewards.view" },
  { href: "/dashboard/program", label: "Programa", icon: "program", permission: "program.manage" },
  { href: "/dashboard/campaigns", label: "Campañas", icon: "campaigns", permission: "campaigns.manage" },
  { href: "/dashboard/branches", label: "Sucursales", icon: "branches", permission: "branches.view" },
  { href: "/dashboard/staff", label: "Empleados", icon: "staff", permission: "staff.view" },
  { href: "/dashboard/reports", label: "Reportes", icon: "reports", permission: "reports.view" },
  { href: "/dashboard/settings", label: "Empresa y marca", icon: "settings", permission: "settings.manage" },
  { href: "/dashboard/subscription", label: "Suscripción", icon: "subscription", permission: "subscription.manage" },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { ctx, user, tenant, subscription } = await requireStaff();
  const items: NavItem[] = NAV.filter((item) => can(ctx, item.permission)).map(({ href, label, icon }) => ({ href, label, icon }));
  const inactive = !subscription || !isOperationalStatus(subscription.status);

  return (
    <AppShell items={items} root="/dashboard" context={tenant.name} userName={user.name} userRole={ROLE_LABELS[ctx.role]}
      banner={
        <>
          {inactive && (
            <p role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
              La suscripción no está vigente: no se pueden registrar operaciones.{" "}
              {can(ctx, "subscription.manage") && <Link href="/dashboard/subscription" className="font-medium underline">Regularizar</Link>}
            </p>
          )}
          {subscription?.status === "TRIALING" && (
            <p className="border-b bg-accent px-4 py-2 text-sm text-accent-foreground">
              Período de prueba hasta el {formatDate(subscription.currentPeriodEnd)}.
            </p>
          )}
          {!user.emailVerified && emailConfigured() && (
            <div className="flex flex-wrap items-center gap-2 border-b bg-amber-50 px-4 py-2 text-sm text-amber-900">
              Verifique su correo.
              <ActionButton action={resendVerificationAction}>Reenviar enlace</ActionButton>
            </div>
          )}
        </>
      }>
      {children}
    </AppShell>
  );
}
