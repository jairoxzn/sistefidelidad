import { ResourceForm } from "@/components/shared/resource-form";
import { PageHeader, Panel } from "@/components/shared/ui-bits";
import { db } from "@/lib/prisma";
import { getPlatformSettings } from "@/lib/settings";
import { requireSuperadmin } from "@/lib/tenant-context";
import { saveSettingsAction } from "@/modules/tenants/platform-actions";

export default async function SettingsPage() {
  await requireSuperadmin();
  const settings = await getPlatformSettings(db);
  return (
    <>
      <PageHeader title="Configuración general" description="Parámetros globales de la plataforma." />
      <Panel className="max-w-2xl">
        <div className="p-4">
          <ResourceForm schema="settings" action={saveSettingsAction}
            defaultValues={{ ...settings, trialDays: String(settings.trialDays), redemptionHours: String(settings.redemptionHours) }}
            fields={[
              { name: "trialDays", label: "Días de prueba", type: "number" },
              { name: "redemptionHours", label: "Horas para recoger un canje", type: "number" },
              { name: "supportEmail", label: "Correo de soporte", type: "email", full: true },
              { name: "allowSignups", label: "Permitir el registro público de negocios", type: "checkbox" },
            ]} />
        </div>
      </Panel>
    </>
  );
}
