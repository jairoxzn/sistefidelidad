import { requireStaff } from "@/lib/tenant-context";
import { formatMoney, formatNumber } from "@/lib/utils/format";
import { download, toExcel, toPdf, type Sheet } from "@/modules/analytics/export";
import { getReport } from "@/modules/analytics/service";

export async function GET(request: Request) {
  const { ctx, tenant } = await requireStaff("reports.view");
  const params = new URL(request.url).searchParams;
  const report = await getReport(ctx, {
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    branchId: params.get("branchId") ?? undefined,
    type: params.get("type") ?? undefined,
  });
  const m = report.metrics;
  const sheets: Sheet[] = [
    {
      name: "Resumen",
      columns: ["Indicador", "Valor"],
      rows: [
        ["Total de clientes", m.totalCustomers], ["Clientes activos", m.activeCustomers], ["Nuevos clientes", m.newCustomers],
        ["Clientes recurrentes", m.recurringCustomers], ["Clientes inactivos", m.inactiveCustomers],
        ["Operaciones", m.operations], ["Frecuencia", formatNumber(m.frequency)], ["Ventas", formatMoney(m.sales)],
        ["Puntos emitidos", m.pointsIssued], ["Puntos canjeados", m.pointsRedeemed], ["Recompensas entregadas", m.rewardsDelivered],
      ],
    },
    {
      name: "Sucursales",
      columns: ["Sucursal", "Operaciones", "Ventas", "Puntos"],
      rows: report.byBranch.map((b) => [b.name, b.operations, b.sales, b.points]),
    },
    {
      name: "Por día",
      columns: ["Fecha", "Operaciones", "Ventas", "Emitidos", "Canjeados"],
      rows: report.series.map((d) => [d.day, d.operaciones, d.ventas, d.emitidos, d.canjeados]),
    },
  ];
  const { from, to } = report.filters;
  const name = `reporte-${tenant.slug}-${from}-${to}`;
  return params.get("format") === "pdf"
    ? download(await toPdf(`Reporte de ${tenant.name}`, `Del ${from} al ${to}`, sheets), name, "pdf")
    : download(await toExcel(sheets), name, "xlsx");
}
