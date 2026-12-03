import { randomUUID } from "node:crypto";
import { ActionButton } from "@/components/shared/action-button";
import { EmptyState, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { requireCustomer } from "@/lib/tenant-context";
import { formatDate, formatNumber } from "@/lib/utils/format";
import { portalCancelRedemptionAction, portalRedeemAction } from "@/modules/portal/actions";
import { getPortalRewards } from "@/modules/portal/queries";

export default async function PortalRewardsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { tenant, customerId } = await requireCustomer(slug);
  const data = await getPortalRewards(tenant.id, customerId);
  const balance = Number(data.balance);

  return (
    <div className="grid gap-4">
      <p className="text-sm">Tiene <strong>{formatNumber(balance)} {tenant.pointsLabel}</strong>.</p>
      {data.rewards.length === 0 && <Panel><EmptyState title="Aún no hay recompensas" /></Panel>}
      {data.rewards.map((r) => {
        const missingTier = r.minTier && data.tierValue < Number(r.minTier.threshold);
        const reason = r.stock === 0 ? "Agotado"
          : missingTier ? `Requiere nivel ${r.minTier!.name}`
          : balance < Number(r.pointsCost) ? `Le faltan ${formatNumber(Number(r.pointsCost) - balance)}`
          : null;
        return (
          <article key={r.id} className="overflow-hidden rounded-2xl border border-black/5 bg-card shadow-card">
            {r.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- origen definido por el negocio
              <img src={r.imageUrl} alt="" className="h-36 w-full object-cover" />
            )}
            <div className="flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <h2 className="font-semibold">{r.name}</h2>
                {r.description && <p className="text-sm text-muted-foreground">{r.description}</p>}
                <p className="mt-1 text-sm font-medium text-primary">{formatNumber(r.pointsCost)} {tenant.pointsLabel}</p>
                {!r.allBranches && <p className="text-xs text-muted-foreground">Solo en: {r.branches.map((b) => b.branch.name).join(", ")}</p>}
                {r.validTo && <p className="text-xs text-muted-foreground">Hasta {formatDate(r.validTo)}</p>}
              </div>
              {reason ? (
                <span className="shrink-0 text-xs text-muted-foreground">{reason}</span>
              ) : (
                <ActionButton variant="default" action={portalRedeemAction.bind(null, slug, r.id, randomUUID())} codeTitle={`Código para ${r.name}`}
                  confirm={{ title: `¿Canjear ${r.name}?`, description: `Se descontarán ${formatNumber(r.pointsCost)} ${tenant.pointsLabel}.` }}>
                  Canjear
                </ActionButton>
              )}
            </div>
          </article>
        );
      })}
      {data.redemptions.length > 0 && (
        <Panel title="Mis canjes">
          <ul className="divide-y">
            {data.redemptions.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  {r.reward.name}
                  <span className="block text-xs text-muted-foreground">{formatDate(r.createdAt)} · <span className="font-mono">{r.code}</span></span>
                </span>
                <span className="flex items-center gap-2">
                  <StatusBadge status={r.status} />
                  {r.status === "PENDING" && r.source === "POINTS" && (
                    <ActionButton variant="ghost" action={portalCancelRedemptionAction.bind(null, slug, r.id)}
                      confirm={{ title: "¿Cancelar el canje?", description: "Sus puntos serán devueltos." }}>Cancelar</ActionButton>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
