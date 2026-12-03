import { ActionButton } from "@/components/shared/action-button";
import { FormDialog } from "@/components/shared/form-dialog";
import { ResourceForm, type Field } from "@/components/shared/resource-form";
import { EmptyState, PageHeader, Panel } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PROGRAM_TYPES, toOptions } from "@/lib/labels";
import { requireStaff } from "@/lib/tenant-context";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/utils/format";
import { deleteTierAction, publishRuleAction, saveProgramAction, saveTierAction } from "@/modules/loyalty/actions";
import { getProgramConfig } from "@/modules/loyalty/service";

const TIER_FIELDS: Field[] = [
  { name: "name", label: "Nombre" },
  { name: "threshold", label: "Desde (según el criterio)", type: "number" },
  { name: "color", label: "Color", type: "color" },
  { name: "benefits", label: "Beneficios", type: "textarea" },
];

export default async function ProgramPage() {
  const { ctx, tenant } = await requireStaff("program.manage");
  const { program, current, rules, tiers, rewards, branches } = await getProgramConfig(ctx);
  const text = (v: { toString(): string } | number | null | undefined) => v?.toString() ?? "";

  return (
    <>
      <PageHeader title="Programa de fidelización" description="Los cambios de reglas crean una versión nueva; el historial no se modifica." />
      <div className="grid gap-4">
        <Panel title="Modalidad">
          <div className="p-4">
            <ResourceForm schema="program" action={saveProgramAction}
              defaultValues={{ name: program.name, type: program.type, tierBasis: program.tierBasis }}
              fields={[
                { name: "name", label: "Nombre interno" },
                { name: "type", label: "Tipo de programa", type: "select", options: toOptions(PROGRAM_TYPES) },
                { name: "tierBasis", label: "Niveles según", type: "select", options: [
                  { value: "LIFETIME_POINTS", label: "Puntos históricos" }, { value: "LIFETIME_SPEND", label: "Gasto acumulado (S/)" },
                ] },
              ]} />
          </div>
        </Panel>

        <Panel title={`Reglas vigentes${current ? ` · versión ${current.version}` : ""}`}>
          <div className="p-4">
            {/* key: al publicar, el formulario se reinicia con la versión nueva. */}
            <ResourceForm key={current?.id} schema="rule" action={publishRuleAction} submitLabel="Publicar nueva versión"
              defaultValues={{
                amountPerUnit: text(current?.amountPerUnit ?? 10), pointsPerUnit: text(current?.pointsPerUnit ?? 1),
                minPurchaseAmount: text(current?.minPurchaseAmount ?? 0), bonusMinAmount: text(current?.bonusMinAmount),
                bonusPoints: text(current?.bonusPoints ?? 0), pointsExpireDays: text(current?.pointsExpireDays),
                visitsRequired: text(current?.visitsRequired ?? 10), maxVisitsPerDay: text(current?.maxVisitsPerDay ?? 1),
                visitRewardId: current?.visitRewardId ?? "none", conditions: current?.conditions ?? "",
                branchIds: current?.branches.map((b) => b.branchId) ?? [],
              }}
              fields={[
                { name: "amountPerUnit", label: "Cada S/ de compra", type: "number" },
                { name: "pointsPerUnit", label: `Otorga (${tenant.pointsLabel})`, type: "number" },
                { name: "minPurchaseAmount", label: "Compra mínima (S/)", type: "number" },
                { name: "pointsExpireDays", label: "Vigencia de los puntos (días)", type: "number", help: "Vacío = no vencen" },
                { name: "bonusMinAmount", label: "Bono por compras desde (S/)", type: "number", help: "Opcional" },
                { name: "bonusPoints", label: "Puntos adicionales del bono", type: "number" },
                { name: "visitsRequired", label: "Visitas para el premio", type: "number" },
                { name: "maxVisitsPerDay", label: "Máximo de visitas por día", type: "number" },
                { name: "visitRewardId", label: "Premio por visitas", type: "select", full: true, help: "Obligatorio en programas por visitas o híbridos", options: [{ value: "none", label: "Sin premio" }, ...rewards.map((r) => ({ value: r.id, label: r.name }))] },
                { name: "branchIds", label: "Sucursales participantes (ninguna marcada = todas)", type: "multicheck", options: branches.map((b) => ({ value: b.id, label: b.name })) },
                { name: "conditions", label: "Condiciones y restricciones", type: "textarea" },
              ]} />
          </div>
        </Panel>

        <Panel title="Niveles de clientes" actions={
          <FormDialog trigger="Nuevo nivel" size="sm" title="Nuevo nivel" schema="tier" action={saveTierAction.bind(null, null)} fields={TIER_FIELDS} />
        }>
          {tiers.length === 0 ? <EmptyState title="Sin niveles" description="Por ejemplo Bronze, Silver, Gold y Platinum." /> : (
            <Table>
              <TableHeader><TableRow><TableHead>Nivel</TableHead><TableHead className="text-right">Desde</TableHead><TableHead>Beneficios</TableHead><TableHead className="text-right">Clientes</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>{tiers.map((t) => (
                <TableRow key={t.id}>
                  <TableCell><span className="mr-2 inline-block size-3 rounded-full" style={{ background: t.color }} />{t.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{program.tierBasis === "LIFETIME_SPEND" ? formatMoney(t.threshold) : formatNumber(t.threshold)}</TableCell>
                  <TableCell>{t.benefits ?? "—"}</TableCell>
                  <TableCell className="text-right">{t._count.accounts}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <FormDialog trigger="Editar" icon="edit" variant="ghost" size="sm" title={`Editar ${t.name}`} schema="tier"
                        action={saveTierAction.bind(null, t.id)} fields={TIER_FIELDS}
                        defaultValues={{ name: t.name, threshold: t.threshold.toString(), color: t.color, benefits: t.benefits ?? "" }} />
                      <ActionButton variant="ghost" action={deleteTierAction.bind(null, t.id)}
                        confirm={{ title: `¿Eliminar el nivel ${t.name}?`, description: "Los clientes se reclasificarán." }}>Eliminar</ActionButton>
                    </div>
                  </TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          )}
        </Panel>

        <Panel title="Historial de versiones">
          <Table>
            <TableHeader><TableRow><TableHead>Versión</TableHead><TableHead>Conversión</TableHead><TableHead>Visitas</TableHead><TableHead>Desde</TableHead><TableHead>Hasta</TableHead></TableRow></TableHeader>
            <TableBody>{rules.map((r) => (
              <TableRow key={r.id}>
                <TableCell>v{r.version}</TableCell>
                <TableCell>{formatMoney(r.amountPerUnit)} → {formatNumber(r.pointsPerUnit)}</TableCell>
                <TableCell>{r.visitsRequired}{r.visitReward ? ` → ${r.visitReward.name}` : ""}</TableCell>
                <TableCell>{formatDateTime(r.effectiveFrom)}</TableCell>
                <TableCell>{r.effectiveTo ? formatDateTime(r.effectiveTo) : "Vigente"}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </Panel>
      </div>
    </>
  );
}
