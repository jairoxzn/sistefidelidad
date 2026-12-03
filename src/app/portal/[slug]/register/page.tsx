import Link from "next/link";
import { redirect } from "next/navigation";
import { ResourceForm } from "@/components/shared/resource-form";
import { Panel } from "@/components/shared/ui-bits";
import { getPortalCustomer, getPortalTenant } from "@/lib/tenant-context";
import { portalRegisterAction } from "@/modules/portal/actions";

export default async function PortalRegisterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await getPortalTenant(slug);
  if (await getPortalCustomer(slug)) redirect(`/portal/${slug}`);
  return (
    <Panel title={`Únase a ${tenant.programName}`}>
      <div className="p-4">
        <p className="mb-4 text-sm text-muted-foreground">
          Si ya es cliente del local, pida su código de activación en caja e ingréselo abajo.
        </p>
        <ResourceForm schema="portalRegister" action={portalRegisterAction.bind(null, slug)} columns={1} submitLabel="Crear mi acceso" fields={[
          { name: "firstName", label: "Nombres", autoComplete: "given-name" },
          { name: "lastName", label: "Apellidos", autoComplete: "family-name" },
          { name: "phone", label: "Teléfono", type: "tel", autoComplete: "tel" },
          { name: "email", label: "Correo (opcional)", type: "email", autoComplete: "email" },
          { name: "password", label: "Contraseña", type: "password", autoComplete: "new-password", help: "Mínimo 8 caracteres, con letras y números" },
          { name: "activationCode", label: "Código de activación (si ya es cliente)" },
          { name: "acceptTerms", label: `Acepto que ${tenant.tradeName} trate mis datos para administrar el programa`, type: "checkbox" },
          { name: "consentEmail", label: "Quiero recibir promociones por correo", type: "checkbox" },
          { name: "consentWhatsapp", label: "Quiero recibir promociones por WhatsApp", type: "checkbox" },
        ]} />
        <p className="mt-3 text-center text-sm">
          <Link href="/privacidad" className="text-primary underline">Política de privacidad</Link> ·{" "}
          <Link href={`/portal/${slug}`} className="text-primary underline">Ya tengo acceso</Link>
        </p>
      </div>
    </Panel>
  );
}
