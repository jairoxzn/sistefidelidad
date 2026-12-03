import Link from "next/link";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState, FilterBar, FilterInput, FilterSelect, PageHeader, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStaff } from "@/lib/tenant-context";
import { formatDateTime, formatNumber } from "@/lib/utils/format";
import { listBranchOptions } from "@/modules/branches/service";
import { cancelRedemptionAction, confirmRedemptionAction } from "@/modules/rewards/actions";
import { listRedemptions } from "@/modules/rewards/service";

export default async function RedemptionsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; branch?: string }> }) {
  const { ctx } = await requireStaff("redemptions.manage");
  const params = await searchParams;
  const [rows, branches] = await Promise.all([listRedemptions(ctx, params), listBranchOptions(ctx)]);
  const redeemable = branches.filter((b) => b.allowRedeem);
  const branch = redeemable.find((b) => b.id === params.branch) ?? redeemable[0];

  return (
    <>
      <PageHeader title="Canjes" description={branch ? `Las entregas se confirman en: ${branch.name}` : "No tiene una sucursal habilitada para canjes."} />
      <FilterBar>
        <FilterInput name="q" label="Código o teléfono" value={params.q} />
        <FilterSelect name="status" label="Estado" value={params.status} options={[
          { value: "PENDING", label: "Pendientes" }, { value: "CONFIRMED", label: "Entregados" },
          { value: "EXPIRED", label: "Vencidos" }, { value: "CANCELLED", label: "Cancelados" },
        ]} />
        {redeemable.length > 1 && <FilterSelect name="branch" label="Sucursal de entrega" value={branch?.id} options={redeemable.map((b) => ({ value: b.id, label: b.name }))} />}
      </FilterBar>
      <Panel>
        {rows.length === 0 ? <EmptyState title="No hay canjes" /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Código</TableHead><TableHead>Recompensa</TableHead><TableHead>Cliente</TableHead><TableHead className="text-right">Puntos</TableHead>
              <TableHead>Creado</TableHead><TableHead>Vence</TableHead><TableHead>Estado</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono font-medium">{r.code}</TableCell>
                  <TableCell>{r.reward.name}<p className="text-xs text-muted-foreground">{r.source === "VISITS" ? "Premio por visitas" : r.branch?.name}</p></TableCell>
                  <TableCell>
                    <Link href={`/dashboard/customers/${r.customer.id}`} className="hover:underline">{r.customer.firstName} {r.customer.lastName}</Link>
                    <p className="text-xs text-muted-foreground">{r.customer.phone}</p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(r.pointsSpent)}</TableCell>
                  <TableCell>{formatDateTime(r.createdAt)}</TableCell>
                  <TableCell>{formatDateTime(r.expiresAt)}</TableCell>
                  <TableCell><StatusBadge status={r.status} /></TableCell>
                  <TableCell>
                    {r.status === "PENDING" && (
                      <div className="flex justify-end gap-2">
                        {branch && (
                          <ActionButton variant="default" action={confirmRedemptionAction.bind(null, r.id, branch.id)}
                            confirm={{ title: "¿Confirmar la entrega?", description: `${r.reward.name} para ${r.customer.firstName} (código ${r.code}).` }}>
                            Entregar
                          </ActionButton>
                        )}
                        <ActionButton action={cancelRedemptionAction.bind(null, r.id)}
                          confirm={{ title: "¿Cancelar el canje?", description: "Se devolverán los puntos al cliente." }}>
                          Cancelar
                        </ActionButton>
                      </div>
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
