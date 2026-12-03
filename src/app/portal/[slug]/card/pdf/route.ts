import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { getPortalCustomer, getPortalTenant } from "@/lib/tenant-context";
import { formatDate } from "@/lib/utils/format";
import { brandImageSizes, loadBrandImage, renderCardPdf } from "@/modules/portal/card-pdf";
import { getPortalOverview } from "@/modules/portal/queries";
import { qrPayload } from "@/services/qr-service";

/** PDF de la tarjeta del cliente que tiene la sesión: no recibe identificadores. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await getPortalTenant(slug);
  const session = await getPortalCustomer(slug);
  // Sin sesión (o vencida) se vuelve al ingreso del portal.
  if (!session) return Response.redirect(new URL(`/portal/${slug}`, request.url), 303);
  try {
    await rateLimit(`card-pdf:${session.customerId}`, 20, 3600);
  } catch (error) {
    if (error instanceof AppError) return new Response(error.message, { status: 429 });
    throw error;
  }

  const data = await getPortalOverview(tenant.id, session.customerId);
  const [logo, cover] = await Promise.all([
    loadBrandImage(tenant.logoUrl, brandImageSizes.logo.width, brandImageSizes.logo.height, "contain"),
    loadBrandImage(tenant.coverUrl, brandImageSizes.cover.width, brandImageSizes.cover.height, "cover"),
  ]);
  const pdf = await renderCardPdf({
    view: data.view,
    tradeName: tenant.tradeName,
    programName: tenant.programName,
    primaryColor: tenant.primaryColor,
    secondaryColor: tenant.secondaryColor,
    qrText: qrPayload(data.card.token),
    logo,
    cover,
    issuedOn: formatDate(new Date()),
  });

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="tarjeta-${tenant.slug}-${data.view.memberNumber}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
