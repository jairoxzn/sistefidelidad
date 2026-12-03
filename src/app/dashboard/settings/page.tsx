import { ResourceForm } from "@/components/shared/resource-form";
import { PageHeader, Panel } from "@/components/shared/ui-bits";
import { appUrl } from "@/lib/email";
import { storageConfigured } from "@/lib/storage";
import { requireStaff } from "@/lib/tenant-context";
import { BUSINESS_CATEGORIES } from "@/lib/validations/auth";
import { saveBrandAction, saveBusinessAction } from "@/modules/tenants/actions";
import { getTenant } from "@/modules/tenants/service";

export default async function BusinessSettingsPage() {
  const { ctx } = await requireStaff("settings.manage");
  const t = await getTenant(ctx);
  const social = (t.social ?? {}) as Record<string, string | null>;
  const link = appUrl(`/portal/${t.slug}`);

  return (
    <>
      <PageHeader title="Empresa y marca" />
      <div className="grid gap-4">
        <Panel title="Enlace de su portal">
          <p className="p-4 text-sm">
            Comparta este enlace con sus clientes:{" "}
            <a href={link} target="_blank" rel="noreferrer" className="break-all font-medium text-primary underline">{link}</a>
          </p>
        </Panel>
        <Panel title="Identidad visual (White Label)" description="Se aplica al portal y la tarjeta de sus clientes.">
          <div className="p-4">
            {!storageConfigured() && (
              <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                El almacenamiento de imágenes no está configurado: pegue una URL https en lugar de subir archivos.
              </p>
            )}
            <ResourceForm schema="brand" action={saveBrandAction}
              defaultValues={{
                logoUrl: t.logoUrl ?? "", coverUrl: t.coverUrl ?? "", primaryColor: t.primaryColor, secondaryColor: t.secondaryColor,
                programName: t.programName, pointsLabel: t.pointsLabel, welcomeMessage: t.welcomeMessage ?? "", terms: t.terms ?? "",
              }}
              fields={[
                { name: "logoUrl", label: "Logotipo", type: "image" },
                { name: "coverUrl", label: "Imagen de portada", type: "image" },
                { name: "primaryColor", label: "Color principal", type: "color" },
                { name: "secondaryColor", label: "Color secundario", type: "color" },
                { name: "programName", label: "Nombre del programa" },
                { name: "pointsLabel", label: "Nombre de los puntos", help: "Ej.: puntos, estrellas, granos" },
                { name: "welcomeMessage", label: "Mensaje de bienvenida", type: "textarea" },
                { name: "terms", label: "Condiciones del programa", type: "textarea" },
              ]} />
          </div>
        </Panel>
        <Panel title="Datos de la empresa">
          <div className="p-4">
            <ResourceForm schema="business" action={saveBusinessAction}
              defaultValues={{
                tradeName: t.tradeName, legalName: t.legalName ?? "", taxId: t.taxId ?? "", category: t.category, address: t.address ?? "",
                phone: t.phone ?? "", email: t.email ?? "", facebook: social.facebook ?? "", instagram: social.instagram ?? "",
                tiktok: social.tiktok ?? "", website: social.website ?? "", whatsapp: social.whatsapp ?? "",
              }}
              fields={[
                { name: "tradeName", label: "Nombre comercial" },
                { name: "legalName", label: "Razón social" },
                { name: "taxId", label: "RUC" },
                { name: "category", label: "Rubro", type: "select", options: BUSINESS_CATEGORIES.map((c) => ({ value: c, label: c })) },
                { name: "address", label: "Dirección", full: true },
                { name: "phone", label: "Teléfono" },
                { name: "email", label: "Correo", type: "email" },
                { name: "facebook", label: "Facebook" },
                { name: "instagram", label: "Instagram" },
                { name: "tiktok", label: "TikTok" },
                { name: "website", label: "Sitio web" },
                { name: "whatsapp", label: "WhatsApp" },
              ]} />
          </div>
        </Panel>
      </div>
    </>
  );
}
