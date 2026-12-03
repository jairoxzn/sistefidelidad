import Link from "next/link";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState, FilterBar, FilterSelect, PageHeader, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BILLING_CYCLES, PAYMENT_METHODS } from "@/lib/labels";
import { requireSuperadmin } from "@/lib/tenant-context";
import { formatDate, formatDateTime, formatMoney } from "@/lib/utils/format";
import { reviewPaymentAction } from "@/modules/tenants/platform-actions";
import { listPayments } from "@/modules/tenants/platform-service";

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireSuperadmin();
  const { status } = await searchParams;
  const payments = await listPayments(status);
  return (
    <>
      <PageHeader title="Pagos" description="Pagos informados por las empresas. La activación es manual." />
      <FilterBar>
        <FilterSelect name="status" label="Estado" value={status}
          options={[{ value: "PENDING", label: "Pendientes" }, { value: "APPROVED", label: "Aprobados" }, { value: "REJECTED", label: "Rechazados" }]} />
      </FilterBar>
      <Panel>
        {payments.length === 0 ? <EmptyState title="No hay pagos" /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Informado</TableHead><TableHead>Empresa</TableHead><TableHead>Medio / referencia</TableHead>
              <TableHead className="text-right">Monto</TableHead><TableHead>Período</TableHead><TableHead>Estado</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {payments.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{formatDateTime(p.createdAt)}</TableCell>
                  <TableCell><Link href={`/superadmin/tenants/${p.tenant.id}`} className="text-primary hover:underline">{p.tenant.tradeName}</Link></TableCell>
                  <TableCell>{PAYMENT_METHODS[p.method]}<p className="text-xs text-muted-foreground">{p.reference ?? "—"}</p></TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(p.amount)}<p className="text-xs text-muted-foreground">{BILLING_CYCLES[p.billingCycle]}</p></TableCell>
                  <TableCell>{p.periodEnd ? `${formatDate(p.periodStart)} – ${formatDate(p.periodEnd)}` : "—"}</TableCell>
                  <TableCell><StatusBadge status={p.status} /></TableCell>
                  <TableCell>
                    {p.status === "PENDING" && (
                      <div className="flex justify-end gap-2">
                        <ActionButton variant="default" action={reviewPaymentAction.bind(null, p.id, true)}
                          confirm={{ title: "¿Aprobar el pago?", description: `Se activará la suscripción de ${p.tenant.tradeName}.` }}>Aprobar</ActionButton>
                        <ActionButton action={reviewPaymentAction.bind(null, p.id, false)}
                          confirm={{ title: "¿Rechazar el pago?", description: "La suscripción no cambiará." }}>Rechazar</ActionButton>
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
