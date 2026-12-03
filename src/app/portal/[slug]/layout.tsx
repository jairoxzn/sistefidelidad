import type { Metadata } from "next";
import { PortalNav } from "@/components/rewards/portal-nav";
import { getPortalCustomer, getPortalTenant } from "@/lib/tenant-context";
import { readableOn } from "@/lib/utils/color";

type Props = { children: React.ReactNode; params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tenant = await getPortalTenant((await params).slug);
  return { title: { absolute: `${tenant.programName} · ${tenant.tradeName}` }, robots: { index: false } };
}

export default async function PortalLayout({ children, params }: Props) {
  const { slug } = await params;
  const tenant = await getPortalTenant(slug);
  const session = await getPortalCustomer(slug);
  // White Label: los colores del negocio reemplazan los de LoyaltyHub solo dentro del portal.
  const theme = {
    "--primary": tenant.primaryColor,
    "--primary-foreground": readableOn(tenant.primaryColor),
    "--brand": tenant.secondaryColor,
    "--ring": tenant.secondaryColor,
    "--accent-foreground": tenant.primaryColor,
  } as React.CSSProperties;

  return (
    <div style={theme} className="min-h-screen pb-24">
      <header className="sticky top-0 z-20 border-b border-black/5 bg-card/75 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-14 max-w-lg items-center gap-3 px-4">
          {tenant.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- origen definido por el negocio
            <img src={tenant.logoUrl} alt="" className="size-8 rounded-lg object-contain" />
          )}
          <p className="truncate font-semibold tracking-tight text-primary">{tenant.tradeName}</p>
        </div>
      </header>
      <main className="mx-auto max-w-lg p-4">{children}</main>
      {session && <PortalNav slug={slug} />}
    </div>
  );
}
