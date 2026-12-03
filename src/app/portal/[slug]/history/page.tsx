import { EmptyState, Panel } from "@/components/shared/ui-bits";
import { requireCustomer } from "@/lib/tenant-context";
import { formatDateTime, formatNumber } from "@/lib/utils/format";
import { getPortalHistory } from "@/modules/portal/queries";

export default async function HistoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { tenant, customerId } = await requireCustomer(slug);
  const entries = await getPortalHistory(tenant.id, customerId);
  return (
    <Panel title="Historial">
      {entries.length === 0 ? <EmptyState title="Sin movimientos todavía" /> : (
        <ul className="divide-y">
          {entries.map((e) => {
            const points = Number(e.points);
            return (
              <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  {e.description}
                  <span className="block text-xs text-muted-foreground">{formatDateTime(e.createdAt)} · saldo {formatNumber(e.balanceAfter)}</span>
                </span>
                <span className={`shrink-0 font-semibold tabular-nums ${points > 0 ? "text-success" : ""}`}>
                  {points === 0 && e.visits !== 0 ? `${e.visits > 0 ? "+" : ""}${e.visits} visita` : `${points > 0 ? "+" : ""}${formatNumber(points)}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
