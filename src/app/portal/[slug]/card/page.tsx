import { LoyaltyCard } from "@/components/customers/loyalty-card";
import { requireCustomer } from "@/lib/tenant-context";
import { formatNumber } from "@/lib/utils/format";
import { getPortalOverview } from "@/modules/portal/queries";

export default async function CardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { tenant, customerId } = await requireCustomer(slug);
  const data = await getPortalOverview(tenant.id, customerId);
  return (
    <div className="grid gap-4 text-center">
      <LoyaltyCard logoUrl={tenant.logoUrl} programName={tenant.programName} tradeName={tenant.tradeName}
        customerName={`${data.customer.firstName} ${data.customer.lastName}`} balance={formatNumber(data.balance)}
        pointsLabel={tenant.pointsLabel} tier={data.account?.tier?.name ?? null} qrSvg={data.qr} />
      <div className="mx-auto w-full max-w-xs rounded-3xl border border-black/5 bg-white p-5 shadow-float [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label="Código QR ampliado"
        dangerouslySetInnerHTML={{ __html: data.qr }} />
      <p className="text-sm text-muted-foreground">Muestre este código en caja. Si pierde el control de su tarjeta, pida en el local que la reemplacen.</p>
    </div>
  );
}
