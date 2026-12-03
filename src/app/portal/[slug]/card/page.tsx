import { Download } from "lucide-react";
import { LoyaltyCard } from "@/components/customers/loyalty-card";
import { Button } from "@/components/ui/button";
import { requireCustomer } from "@/lib/tenant-context";
import { getPortalOverview } from "@/modules/portal/queries";

export default async function CardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { tenant, customerId } = await requireCustomer(slug);
  const data = await getPortalOverview(tenant.id, customerId);
  return (
    <div className="grid gap-4 text-center">
      <LoyaltyCard card={data.view} logoUrl={tenant.logoUrl} coverUrl={tenant.coverUrl} tradeName={tenant.tradeName}
        programName={tenant.programName} primaryColor={tenant.primaryColor} qrSvg={data.qr} />
      {/* Enlace normal: es una descarga, no una navegación de la aplicación. */}
      <Button asChild size="lg" className="mx-auto w-full max-w-sm">
        <a href={`/portal/${slug}/card/pdf`} download><Download /> Descargar PDF</a>
      </Button>
      <div className="mx-auto w-full max-w-xs rounded-3xl border border-black/5 bg-white p-5 shadow-float [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label="Código QR ampliado"
        dangerouslySetInnerHTML={{ __html: data.qr }} />
      <p className="text-sm text-muted-foreground">Muestre este código en caja. Si pierde el control de su tarjeta, pida en el local que la reemplacen.</p>
    </div>
  );
}
