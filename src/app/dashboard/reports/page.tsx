import { Download, FileText } from "lucide-react";
import { Chart } from "@/components/dashboard/chart";
import { EmptyState, FilterBar, FilterInput, FilterSelect, PageHeader, Panel, StatGrid } from "@/components/shared/ui-bits";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toOptions, TRANSACTION_TYPES } from "@/lib/labels";
import { requireStaff } from "@/lib/tenant-context";
import { formatMoney, formatNumber } from "@/lib/utils/format";
import { getReport, type ReportFilters } from "@/modules/analytics/service";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<ReportFilters> }) {
  const { ctx } = await requireStaff("reports.view");
  const report = await getReport(ctx, await searchParams);
  const { metrics: m, filters } = report;
  const query = new URLSearchParams({ from: filters.from, to: filters.to, branchId: filters.branchId ?? "", type: filters.type ?? "" });

  return (
    <>
      <PageHeader title="Reportes" description={`Del ${filters.from} al ${filters.to}`}>
        <Button asChild variant="outline"><a href={`/api/exports/report?format=xlsx&${query}`}><Download /> Excel</a></Button>
        <Button asChild variant="outline"><a href={`/api/exports/report?format=pdf&${query}`}><FileText /> PDF</a></Button>
      </PageHeader>
      <FilterBar>
        <FilterInput name="from" label="Desde" type="date" value={filters.from} />
        <FilterInput name="to" label="Hasta" type="date" value={filters.to} />
        <FilterSelect name="branchId" label="Sucursal" value={filters.branchId ?? ""} options={report.branches.map((b) => ({ value: b.id, label: b.name }))} />
        <FilterSelect name="type" label="Tipo de operación" value={filters.type ?? ""} options={toOptions(TRANSACTION_TYPES)} />
      </FilterBar>
      <div className="grid gap-4">
        <StatGrid stats={[
          { label: "Total de clientes", value: formatNumber(m.totalCustomers) },
          { label: "Clientes activos", value: formatNumber(m.activeCustomers), hint: "Con actividad en el período" },
          { label: "Nuevos clientes", value: formatNumber(m.newCustomers) },
          { label: "Clientes recurrentes", value: formatNumber(m.recurringCustomers), hint: "2 o más operaciones" },
          { label: "Puntos emitidos", value: formatNumber(m.pointsIssued) },
          { label: "Puntos canjeados", value: formatNumber(m.pointsRedeemed) },
          { label: "Recompensas entregadas", value: formatNumber(m.rewardsDelivered) },
          { label: "Frecuencia", value: formatNumber(m.frequency), hint: "Operaciones por cliente activo" },
          { label: "Clientes inactivos", value: formatNumber(m.inactiveCustomers), hint: `Más de ${m.inactiveDays} días` },
          { label: "Operaciones", value: formatNumber(m.operations) },
          { label: "Ventas registradas", value: formatMoney(m.sales) },
        ]} />
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Operaciones por día">
            <Chart data={report.series} x="day" series={[{ key: "operaciones", label: "Operaciones" }]} />
          </Panel>
          <Panel title="Puntos emitidos y canjeados">
            <Chart data={report.series} x="day" series={[{ key: "emitidos", label: "Emitidos" }, { key: "canjeados", label: "Canjeados" }]} />
          </Panel>
        </div>
        <Panel title="Actividad por sucursal">
          {report.byBranch.length === 0 ? <EmptyState title="Sin actividad en el período" /> : (
            <Table>
              <TableHeader><TableRow><TableHead>Sucursal</TableHead><TableHead className="text-right">Operaciones</TableHead><TableHead className="text-right">Ventas</TableHead><TableHead className="text-right">Puntos</TableHead></TableRow></TableHeader>
              <TableBody>{report.byBranch.map((b) => (
                <TableRow key={b.name}>
                  <TableCell>{b.name}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(b.operations)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(b.sales)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(b.points)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
