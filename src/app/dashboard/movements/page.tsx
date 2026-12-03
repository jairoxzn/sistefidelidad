import Link from "next/link";
import { FormDialog } from "@/components/shared/form-dialog";
import { EmptyState, FilterBar, FilterInput, FilterSelect, PageHeader, Pagination, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can } from "@/lib/context";
import { toOptions, TRANSACTION_TYPES } from "@/lib/labels";
import { requireStaff } from "@/lib/tenant-context";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/utils/format";
import { listTransactions, type ReportFilters } from "@/modules/analytics/service";
import { reverseAction } from "@/modules/loyalty/actions";

export default async function MovementsPage({ searchParams }: { searchParams: Promise<ReportFilters & { page?: string }> }) {
  const { ctx, tenant } = await requireStaff("operations.view");
  const params = await searchParams;
  const data = await listTransactions(ctx, { ...params, page: Number(params.page) || 1 });
  const reversible = can(ctx, "operations.reverse");

  return (
    <>
      <PageHeader title="Movimientos" description="El historial no se edita ni se borra: los errores se corrigen con una reversión." />
      <FilterBar>
        <FilterInput name="from" label="Desde" type="date" value={data.filters.from} />
        <FilterInput name="to" label="Hasta" type="date" value={data.filters.to} />
        <FilterSelect name="branchId" label="Sucursal" value={data.filters.branchId ?? ""} options={data.branches.map((b) => ({ value: b.id, label: b.name }))} />
        <FilterSelect name="type" label="Tipo" value={data.filters.type ?? ""} options={toOptions(TRANSACTION_TYPES)} />
      </FilterBar>
      <Panel>
        {data.rows.length === 0 ? <EmptyState title="No hay movimientos en el período" /> : (
          <>
            <Table>
              <TableHeader><TableRow>
                <TableHead>Fecha</TableHead><TableHead>Cliente</TableHead><TableHead>Operación</TableHead><TableHead>Responsable</TableHead>
                <TableHead className="text-right">Monto</TableHead><TableHead className="text-right">{tenant.pointsLabel}</TableHead>
                <TableHead className="text-right">Saldo</TableHead><TableHead>Estado</TableHead><TableHead />
              </TableRow></TableHeader>
              <TableBody>
                {data.rows.map((r) => {
                  const canReverse = reversible && r.status === "COMPLETED" && ["PURCHASE", "VISIT", "ADJUSTMENT", "BONUS"].includes(r.type);
                  return (
                    <TableRow key={r.id}>
                      <TableCell>{formatDateTime(r.createdAt)}</TableCell>
                      <TableCell><Link href={`/dashboard/customers/${r.customer.id}`} className="hover:underline">{r.customer.firstName} {r.customer.lastName}</Link></TableCell>
                      <TableCell>{TRANSACTION_TYPES[r.type]}<p className="max-w-56 truncate text-xs text-muted-foreground">{r.description}{r.reference && ` · ${r.reference}`}</p></TableCell>
                      <TableCell className="text-xs">{r.userName ?? "Cliente / sistema"}<p className="text-muted-foreground">{r.branch?.name}</p></TableCell>
                      <TableCell className="text-right tabular-nums">{Number(r.amount) ? formatMoney(r.amount) : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatNumber(r.points)}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.entries[0] ? formatNumber(r.entries[0].balanceAfter) : "—"}</TableCell>
                      <TableCell><StatusBadge status={r.status} /></TableCell>
                      <TableCell>
                        {canReverse && (
                          <div className="flex justify-end gap-1">
                            <FormDialog trigger="Revertir" icon="none" variant="ghost" size="sm" title="Revertir operación" schema="reason" submitLabel="Revertir"
                              description="Genera un movimiento compensatorio." action={reverseAction.bind(null, r.id, "REVERSAL")} fields={[{ name: "reason", label: "Motivo", full: true }]} />
                            {r.type === "PURCHASE" && (
                              <FormDialog trigger="Devolución" icon="none" variant="ghost" size="sm" title="Registrar devolución" schema="reason" submitLabel="Registrar"
                                description="El cliente devolvió la compra: se descuentan sus puntos." action={reverseAction.bind(null, r.id, "REFUND")} fields={[{ name: "reason", label: "Motivo", full: true }]} />
                            )}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination page={data.page} pageSize={25} total={data.total}
              params={{ from: data.filters.from, to: data.filters.to, branchId: data.filters.branchId ?? undefined, type: data.filters.type ?? undefined }} />
          </>
        )}
      </Panel>
    </>
  );
}
