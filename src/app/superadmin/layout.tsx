import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import type { NavItem } from "@/components/layout/nav";
import { requireSuperadmin } from "@/lib/tenant-context";

export const metadata: Metadata = { title: "Superadministración", robots: { index: false } };

const NAV: NavItem[] = [
  { href: "/superadmin", label: "Resumen", icon: "dashboard" },
  { href: "/superadmin/tenants", label: "Empresas", icon: "tenants" },
  { href: "/superadmin/plans", label: "Planes", icon: "plans" },
  { href: "/superadmin/payments", label: "Pagos", icon: "payments" },
  { href: "/superadmin/activity", label: "Actividad", icon: "activity" },
  { href: "/superadmin/settings", label: "Configuración", icon: "settings" },
];

export default async function SuperadminLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireSuperadmin();
  return (
    <AppShell items={NAV} root="/superadmin" context="Plataforma LoyaltyHub" userName={actor.name} userRole="Superadministrador">
      {children}
    </AppShell>
  );
}
