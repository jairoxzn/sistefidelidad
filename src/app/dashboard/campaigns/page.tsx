import { ActionButton } from "@/components/shared/action-button";
import { FormDialog } from "@/components/shared/form-dialog";
import type { Field } from "@/components/shared/resource-form";
import { EmptyState, PageHeader, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { emailConfigured } from "@/lib/email";
import { CAMPAIGN_TYPES, STATUS, toOptions } from "@/lib/labels";
import { requireStaff } from "@/lib/tenant-context";
import { formatDate, formatNumber, limaDateKey } from "@/lib/utils/format";
import { queueNotificationsAction, saveCampaignAction } from "@/modules/campaigns/actions";
import { listCampaigns } from "@/modules/campaigns/service";
import type { CampaignSegment } from "@/services/loyalty-math";

const FIELDS: Field[] = [
  { name: "name", label: "Nombre" },
  { name: "type", label: "Tipo", type: "select", options: toOptions(CAMPAIGN_TYPES) },
  { name: "description", label: "Descripción (se usa en los mensajes)", type: "textarea" },
  { name: "benefit", label: "Beneficio", type: "select", options: [{ value: "MULTIPLIER", label: "Multiplicador de puntos" }, { value: "BONUS_POINTS", label: "Puntos fijos de bono" }] },
  { name: "benefitValue", label: "Valor", type: "number", help: "2 = puntos dobles, o puntos del bono" },
  { name: "startsAt", label: "Inicio", type: "date" },
  { name: "endsAt", label: "Fin", type: "date" },
  { name: "minPurchase", label: "Segmento: compra mínima (S/)", type: "number", help: "Opcional" },
  { name: "inactiveDays", label: "Segmento: días sin comprar", type: "number", help: "Solo para clientes inactivos" },
  { name: "maxUsesPerCustomer", label: "Usos máximos por cliente", type: "number" },
  { name: "maxTotalUses", label: "Usos máximos totales", type: "number" },
  { name: "status", label: "Estado", type: "select", options: ["DRAFT", "ACTIVE", "PAUSED", "ENDED"].map((v) => ({ value: v, label: STATUS[v].label })) },
];

export default async function CampaignsPage() {
  const { ctx } = await requireStaff("campaigns.manage");
  const campaigns = await listCampaigns(ctx);
  return (
    <>
      <PageHeader title="Campañas" description="Los beneficios se aplican automáticamente al registrar compras.">
        <FormDialog trigger="Nueva campaña" title="Nueva campaña" schema="campaign" action={saveCampaignAction.bind(null, null)} fields={FIELDS}
          defaultValues={{ benefitValue: "2", startsAt: limaDateKey(new Date()), status: "DRAFT" }} />
      </PageHeader>
      {!emailConfigured() && (
        <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          El correo no está configurado: los mensajes quedan en cola sin enviarse. WhatsApp aún no está integrado.
        </p>
      )}
      <Panel>
        {campaigns.length === 0 ? <EmptyState title="No hay campañas" description="Cree puntos dobles, bonos de cumpleaños o de reactivación." /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Campaña</TableHead><TableHead>Beneficio</TableHead><TableHead>Vigencia</TableHead>
              <TableHead className="text-right">Usos</TableHead><TableHead className="text-right">Puntos extra</TableHead>
              <TableHead>Mensajes</TableHead><TableHead>Estado</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {campaigns.map((c) => {
                const segment = c.segment as CampaignSegment;
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}<p className="text-xs font-normal text-muted-foreground">{CAMPAIGN_TYPES[c.type]}</p></TableCell>
                    <TableCell>{c.benefit === "MULTIPLIER" ? `×${formatNumber(c.benefitValue)}` : `+${formatNumber(c.benefitValue)}`}</TableCell>
                    <TableCell>{formatDate(c.startsAt)} – {formatDate(c.endsAt)}</TableCell>
                    <TableCell className="text-right">{c.uses}</TableCell>
                    <TableCell className="text-right">{formatNumber(c.bonusPoints)}</TableCell>
                    <TableCell className="text-xs">{c.notifications.map((n) => `${n.count} ${n.status === "PENDING" ? "en cola" : n.status === "SENT" ? "enviados" : n.status === "FAILED" ? "con error" : "omitidos"}`).join(", ") || "—"}</TableCell>
                    <TableCell><StatusBadge status={c.status} /></TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        {c.status === "ACTIVE" && (
                          <ActionButton variant="ghost" action={queueNotificationsAction.bind(null, c.id, "EMAIL")}
                            confirm={{ title: "¿Notificar por correo?", description: "Se encolará un mensaje solo para quienes dieron su consentimiento." }}>
                            Notificar
                          </ActionButton>
                        )}
                        <FormDialog trigger="Editar" icon="edit" variant="ghost" size="sm" title={`Editar ${c.name}`} schema="campaign"
                          action={saveCampaignAction.bind(null, c.id)} fields={FIELDS}
                          defaultValues={{
                            name: c.name, type: c.type, description: c.description ?? "", benefit: c.benefit, benefitValue: c.benefitValue.toString(),
                            startsAt: limaDateKey(c.startsAt), endsAt: limaDateKey(c.endsAt), minPurchase: segment.minPurchase?.toString() ?? "",
                            inactiveDays: segment.inactiveDays?.toString() ?? "", maxUsesPerCustomer: c.maxUsesPerCustomer?.toString() ?? "",
                            maxTotalUses: c.maxTotalUses?.toString() ?? "", status: c.status,
                          }} />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Panel>
    </>
  );
}
