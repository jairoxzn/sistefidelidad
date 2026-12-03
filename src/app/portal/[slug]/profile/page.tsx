import { ResourceForm } from "@/components/shared/resource-form";
import { Panel } from "@/components/shared/ui-bits";
import { Button } from "@/components/ui/button";
import { requireCustomer } from "@/lib/tenant-context";
import { portalLogoutAction, portalProfileAction } from "@/modules/portal/actions";
import { getPortalProfile } from "@/modules/portal/queries";

export default async function ProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { tenant, customerId } = await requireCustomer(slug);
  const { customer, consentEmail, consentWhatsapp } = await getPortalProfile(tenant.id, customerId);
  return (
    <div className="grid gap-4">
      <Panel title="Mi perfil" description={`Teléfono ${customer.phone}. Para cambiarlo, consulte en el local.`}>
        <div className="p-4">
          <ResourceForm schema="portalProfile" action={portalProfileAction.bind(null, slug)} columns={1}
            defaultValues={{
              firstName: customer.firstName, lastName: customer.lastName, email: customer.email ?? "",
              birthDate: customer.birthDate?.toISOString().slice(0, 10) ?? "", consentEmail, consentWhatsapp,
            }}
            fields={[
              { name: "firstName", label: "Nombres" },
              { name: "lastName", label: "Apellidos" },
              { name: "email", label: "Correo", type: "email" },
              { name: "birthDate", label: "Fecha de nacimiento", type: "date" },
              { name: "consentEmail", label: "Recibir promociones por correo", type: "checkbox" },
              { name: "consentWhatsapp", label: "Recibir promociones por WhatsApp", type: "checkbox" },
            ]} />
        </div>
      </Panel>
      <form action={portalLogoutAction.bind(null, slug)}>
        <Button type="submit" variant="outline" className="w-full">Cerrar sesión</Button>
      </form>
    </div>
  );
}
