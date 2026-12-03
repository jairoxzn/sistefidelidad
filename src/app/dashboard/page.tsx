import Link from "next/link";
import { ExternalLink, ScanLine } from "lucide-react";
import { Chart } from "@/components/dashboard/chart";
import { EmptyState, PageHeader, Panel, StatGrid } from "@/components/shared/ui-bits";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can } from "@/lib/context";
import { TRANSACTION_TYPES } from "@/lib/labels";
import { requireStaff } from "@/lib/tenant-context";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/utils/format";
import { getReport, listTransactions } from "@/modules/analytics/service";

export default async function DashboardHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { ctx, tenant } = await requireStaff("dashboard.view");
  const { denied } = await searchParams;
  const [report, recent] = await Promise.all([getReport(ctx, {}), listTransactions(ctx, {}, 8)]);
  const m = report.metrics;

  return (
    <>
      <PageHeader title="Resumen" description="Últimos 30 días.">
        {/* Enlace normal: se abre en otra pestaña, y precargarlo traería imágenes que aquí no se usan. */}
        <Button asChild variant="outline"><a href={`/portal/${tenant.slug}`} target="_blank" rel="noreferrer"><ExternalLink /> Portal de clientes</a></Button>
        {can(ctx, "operations.register") && <Button asChild><Link href="/dashboard/operate"><ScanLine /> Abrir caja</Link></Button>}
      </PageHeader>
      {denied && <p role="alert" className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Su rol no tiene acceso a esa sección.</p>}
      <div className="grid gap-4">
        <StatGrid stats={[
          { label: "Clientes", value: formatNumber(m.totalCustomers), hint: `${m.newCustomers} nuevos` },
          { label: "Clientes activos", value: formatNumber(m.activeCustomers), hint: `${m.recurringCustomers} recurrentes` },
          { label: "Ventas registradas", value: formatMoney(m.sales), hint: `${formatNumber(m.operations)} operaciones` },
          { label: "Premios entregados", value: formatNumber(m.rewardsDelivered) },
        ]} />
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Ventas registradas por día">
            <Chart data={report.series} x="day" series={[{ key: "ventas", label: "Ventas" }]} kind="area" money />
          </Panel>
          <Panel title={`${tenant.pointsLabel[0].toUpperCase()}${tenant.pointsLabel.slice(1)} emitidos y canjeados`}>
            <Chart data={report.series} x="day" series={[{ key: "emitidos", label: "Emitidos" }, { key: "canjeados", label: "Canjeados" }]} />
          </Panel>
        </div>
        <Panel title="Actividad reciente" actions={<Button asChild variant="link" size="sm"><Link href="/dashboard/movements">Ver todo</Link></Button>}>
          {recent.rows.length === 0 ? (
            <EmptyState title="Aún no hay movimientos" description="Registre un cliente y su primera compra desde Caja." />
          ) : (
            <Table>
              <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Cliente</TableHead><TableHead>Operación</TableHead><TableHead className="text-right capitalize">{tenant.pointsLabel}</TableHead></TableRow></TableHeader>
              <TableBody>{recent.rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{formatDateTime(r.createdAt)}</TableCell>
                  <TableCell><Link href={`/dashboard/customers/${r.customer.id}`} className="hover:underline">{r.customer.firstName} {r.customer.lastName}</Link></TableCell>
                  <TableCell>{TRANSACTION_TYPES[r.type]}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(r.points)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
