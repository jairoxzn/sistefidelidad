import { FormDialog } from "@/components/shared/form-dialog";
import type { Field } from "@/components/shared/resource-form";
import { EmptyState, PageHeader, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can } from "@/lib/context";
import { REWARD_TYPES, toOptions } from "@/lib/labels";
import { requireStaff } from "@/lib/tenant-context";
import { formatDate, formatNumber, limaDateKey } from "@/lib/utils/format";
import { saveRewardAction } from "@/modules/rewards/actions";
import { listRewards } from "@/modules/rewards/service";

export default async function RewardsPage() {
  const { ctx, tenant } = await requireStaff("rewards.view");
  const { rewards, tiers, branches } = await listRewards(ctx);
  const manage = can(ctx, "rewards.manage");
  const fields: Field[] = [
    { name: "name", label: "Nombre" },
    { name: "type", label: "Tipo", type: "select", options: toOptions(REWARD_TYPES) },
    { name: "description", label: "Descripción", type: "textarea" },
    { name: "imageUrl", label: "Imagen", type: "image" },
    { name: "pointsCost", label: `Costo en ${tenant.pointsLabel}`, type: "number", help: "0 para premios por visitas" },
    { name: "discountValue", label: "Valor del descuento", type: "number", help: "Porcentaje o soles, según el tipo" },
    { name: "stock", label: "Stock", type: "number", help: "Vacío = ilimitado" },
    { name: "minTierId", label: "Nivel requerido", type: "select", options: [{ value: "none", label: "Cualquiera" }, ...tiers.map((t) => ({ value: t.id, label: t.name }))] },
    { name: "validFrom", label: "Vigente desde", type: "date" },
    { name: "validTo", label: "Vigente hasta", type: "date" },
    { name: "branchIds", label: "Sucursales disponibles (ninguna marcada = todas)", type: "multicheck", options: branches.map((b) => ({ value: b.id, label: b.name })) },
    { name: "status", label: "Estado", type: "select", options: [{ value: "ACTIVE", label: "Activa" }, { value: "INACTIVE", label: "Inactiva" }] },
  ];
  const day = (d: Date | null) => (d ? limaDateKey(d) : "");

  return (
    <>
      <PageHeader title="Recompensas">
        {manage && <FormDialog trigger="Nueva recompensa" title="Nueva recompensa" schema="reward" action={saveRewardAction.bind(null, null)} fields={fields} defaultValues={{ status: "ACTIVE" }} />}
      </PageHeader>
      <Panel>
        {rewards.length === 0 ? <EmptyState title="Aún no hay recompensas" description="Cree la primera para que sus clientes puedan canjear." /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Recompensa</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Costo</TableHead>
              <TableHead className="text-right">Stock</TableHead><TableHead>Nivel</TableHead><TableHead>Vigencia</TableHead>
              <TableHead className="text-right">Canjes</TableHead><TableHead>Estado</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {rewards.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}<p className="max-w-64 truncate text-xs font-normal text-muted-foreground">{r.description}</p></TableCell>
                  <TableCell>{REWARD_TYPES[r.type]}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(r.pointsCost)}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.stock ?? "∞"}</TableCell>
                  <TableCell>{r.minTier?.name ?? "—"}</TableCell>
                  <TableCell>{r.validTo ? `Hasta ${formatDate(r.validTo)}` : "Sin límite"}</TableCell>
                  <TableCell className="text-right tabular-nums">{r._count.redemptions}</TableCell>
                  <TableCell><StatusBadge status={r.status} /></TableCell>
                  <TableCell className="text-right">
                    {manage && (
                      <FormDialog trigger="Editar" icon="edit" variant="ghost" size="sm" title={`Editar ${r.name}`} schema="reward"
                        action={saveRewardAction.bind(null, r.id)} fields={fields}
                        defaultValues={{
                          name: r.name, type: r.type, description: r.description ?? "", imageUrl: r.imageUrl ?? "",
                          pointsCost: r.pointsCost.toString(), discountValue: r.discountValue?.toString() ?? "",
                          stock: r.stock?.toString() ?? "", minTierId: r.minTierId ?? "none", validFrom: day(r.validFrom),
                          validTo: day(r.validTo), branchIds: r.branches.map((b) => b.branchId), status: r.status,
                        }} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </>
  );
}
