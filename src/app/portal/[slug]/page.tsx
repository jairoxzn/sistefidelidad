import Link from "next/link";
import { LoyaltyCard } from "@/components/customers/loyalty-card";
import { ResourceForm } from "@/components/shared/resource-form";
import { Panel } from "@/components/shared/ui-bits";
import { Progress } from "@/components/ui/progress";
import { getPortalCustomer, getPortalTenant } from "@/lib/tenant-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/utils/format";
import { portalLoginAction } from "@/modules/portal/actions";
import { getPortalOverview } from "@/modules/portal/queries";

export default async function PortalHome({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tenant = await getPortalTenant(slug);
  const session = await getPortalCustomer(slug);

  if (!session) {
    return (
      <div className="grid gap-4">
        {tenant.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- origen definido por el negocio
          <img src={tenant.coverUrl} alt="" className="h-44 w-full rounded-3xl object-cover" />
        )}
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{tenant.programName}</h1>
          <p className="text-sm text-muted-foreground">{tenant.welcomeMessage ?? `Acumule ${tenant.pointsLabel} y canjéelos por premios.`}</p>
        </div>
        <Panel title="Ingresar">
          <div className="p-4">
            <ResourceForm schema="portalLogin" action={portalLoginAction.bind(null, slug)} columns={1} submitLabel="Ver mi tarjeta" fields={[
              { name: "phone", label: "Teléfono", type: "tel", autoComplete: "tel" },
              { name: "password", label: "Contraseña", type: "password", autoComplete: "current-password" },
            ]} />
            <p className="mt-3 text-center text-sm">
              <Link href={`/portal/${slug}/register`} className="font-medium text-primary underline">Crear o activar mi acceso</Link>
            </p>
            <p className="mt-1 text-center text-xs text-muted-foreground">¿Olvidó su contraseña? Pida un código en el local.</p>
          </div>
        </Panel>
      </div>
    );
  }

  const data = await getPortalOverview(tenant.id, session.customerId);
  const { account, rule, nextTier, program } = data;
  const bySpend = program?.tierBasis === "LIFETIME_SPEND";

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">Hola, <span className="font-medium text-foreground">{session.firstName}</span>.</p>
      <LoyaltyCard logoUrl={tenant.logoUrl} programName={tenant.programName} tradeName={tenant.tradeName}
        customerName={`${data.customer.firstName} ${data.customer.lastName}`} balance={formatNumber(data.balance)}
        pointsLabel={tenant.pointsLabel} tier={account?.tier?.name ?? null} qrSvg={data.qr} />

      {nextTier && (
        <Panel>
          <div className="p-4">
            <p className="mb-2 text-sm">
              Le faltan <strong>{bySpend ? formatMoney(Number(nextTier.threshold) - data.tierValue) : `${formatNumber(Number(nextTier.threshold) - data.tierValue)} ${tenant.pointsLabel}`}</strong> para el nivel {nextTier.name}.
            </p>
            <Progress value={Math.min(100, (data.tierValue / Number(nextTier.threshold)) * 100)} aria-label="Progreso al siguiente nivel" />
          </div>
        </Panel>
      )}

      {program && program.type !== "POINTS" && rule && (
        <Panel title="Visitas">
          <div className="p-4">
            <div className="flex flex-wrap gap-2" aria-label={`${account?.visitProgress ?? 0} de ${rule.visitsRequired} visitas`}>
              {Array.from({ length: rule.visitsRequired }, (_, i) => (
                <span key={i} className={`size-6 rounded-full border-2 border-primary ${i < (account?.visitProgress ?? 0) ? "bg-primary" : ""}`} />
              ))}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{account?.visitProgress ?? 0} de {rule.visitsRequired} visitas para su premio.</p>
          </div>
        </Panel>
      )}

      {data.pending.length > 0 && (
        <Panel title="Premios por recoger">
          <ul className="divide-y">
            {data.pending.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>{p.reward.name}<span className="block text-xs text-muted-foreground">Vence {formatDate(p.expiresAt)}</span></span>
                <span className="font-mono text-lg font-semibold tracking-widest">{p.code}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {data.promotions.length > 0 && (
        <Panel title="Promociones">
          <ul className="divide-y">
            {data.promotions.map((p) => (
              <li key={p.id} className="px-4 py-3 text-sm">
                <p className="font-medium">{p.name}</p>
                <p className="text-muted-foreground">{p.description} Hasta el {formatDate(p.endsAt)}.</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Link href={`/portal/${slug}/rewards`} className="rounded-2xl border border-black/5 bg-card shadow-card p-4 text-center text-sm font-semibold text-primary">Ver recompensas</Link>
      {tenant.terms && (
        <details className="rounded-2xl border border-black/5 bg-card shadow-card p-4 text-sm">
          <summary className="cursor-pointer font-medium">Condiciones del programa</summary>
          <p className="mt-2 whitespace-pre-line text-muted-foreground">{tenant.terms}</p>
        </details>
      )}
    </div>
  );
}
