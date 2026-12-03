import { Chart } from "@/components/dashboard/chart";
import { PageHeader, Panel, StatGrid } from "@/components/shared/ui-bits";
import { requireSuperadmin } from "@/lib/tenant-context";
import { formatMoney, formatNumber } from "@/lib/utils/format";
import { getPlatformOverview } from "@/modules/tenants/platform-service";

export default async function SuperadminHome() {
  await requireSuperadmin();
  const data = await getPlatformOverview();
  return (
    <>
      <PageHeader title="Resumen de la plataforma" description="Datos globales de todas las empresas." />
      <div className="grid gap-4">
        <StatGrid stats={[
          { label: "Empresas registradas", value: formatNumber(data.totalTenants) },
          { label: "Empresas activas", value: formatNumber(data.activeTenants) },
          { label: "Empresas suspendidas", value: formatNumber(data.suspendedTenants) },
          { label: "Clientes totales", value: formatNumber(data.customers) },
          { label: "Movimientos en ledger", value: formatNumber(data.movements) },
          { label: "Ingreso recurrente mensual", value: formatMoney(data.mrr), hint: "Suscripciones activas" },
          { label: "Suscripciones activas", value: formatNumber(data.activeSubscriptions), hint: `${data.trialSubscriptions} en prueba` },
          { label: "Suscripciones vencidas", value: formatNumber(data.expiredSubscriptions) },
        ]} />
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Empresas acumuladas" description="Últimos 6 meses">
            <Chart data={data.growth} x="month" series={[{ key: "empresas", label: "Empresas" }]} kind="area" />
          </Panel>
          <Panel title="Pagos aprobados" description="Cobrado por mes">
            <Chart data={data.growth} x="month" series={[{ key: "ingresos", label: "Ingresos" }]} money />
          </Panel>
        </div>
      </div>
    </>
  );
}
