import { ActionButton } from "@/components/shared/action-button";
import { FormDialog } from "@/components/shared/form-dialog";
import { EmptyState, PageHeader, Panel, StatGrid, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BILLING_CYCLES, PAYMENT_METHODS, STATUS, toOptions } from "@/lib/labels";
import { requireStaff } from "@/lib/tenant-context";
import { formatDate, formatMoney, formatNumber } from "@/lib/utils/format";
import { cancelSubscriptionAction, changePlanAction, reportPaymentAction } from "@/modules/subscriptions/actions";
import { effectiveStatus, getSubscriptionOverview } from "@/modules/subscriptions/service";

export default async function SubscriptionPage() {
  const { ctx } = await requireStaff("subscription.manage");
  const { subscription: sub, limits, usage, payments, plans } = await getSubscriptionOverview(ctx);
  if (!sub) return <Panel><EmptyState title="Sin suscripción" /></Panel>;
  const status = effectiveStatus(sub);
  const of = (used: number, limit: number | null) => `${formatNumber(used)} / ${limit == null ? "∞" : formatNumber(limit)}`;

  return (
    <>
      <PageHeader title="Suscripción" description="El pago se registra manualmente y lo verifica el equipo de LoyaltyHub.">
        <FormDialog trigger="Informar pago" title="Informar un pago" description="Se activará cuando sea verificado." schema="payment"
          action={reportPaymentAction} defaultValues={{ amount: String(sub.price), billingCycle: sub.billingCycle }}
          fields={[
            { name: "amount", label: "Monto pagado (S/)", type: "number" },
            { name: "billingCycle", label: "Ciclo", type: "select", options: toOptions(BILLING_CYCLES) },
            { name: "method", label: "Medio de pago", type: "select", options: toOptions(PAYMENT_METHODS) },
            { name: "reference", label: "N.° de operación" },
          ]} />
        {(status === "ACTIVE" || status === "TRIALING") && (
          sub.cancelAtPeriodEnd
            ? <ActionButton size="default" action={cancelSubscriptionAction.bind(null, false)}>Reactivar renovación</ActionButton>
            : <ActionButton size="default" action={cancelSubscriptionAction.bind(null, true)}
                confirm={{ title: "¿Cancelar la suscripción?", description: `Seguirá activa hasta el ${formatDate(sub.currentPeriodEnd)}.` }}>Cancelar suscripción</ActionButton>
        )}
      </PageHeader>
      <div className="grid gap-4">
        <StatGrid stats={[
          { label: "Plan", value: sub.plan.name, hint: `${formatMoney(sub.price)} · ${BILLING_CYCLES[sub.billingCycle]}` },
          { label: "Estado", value: STATUS[status].label, hint: sub.cancelAtPeriodEnd ? "No se renovará" : undefined },
          { label: "Vence", value: formatDate(sub.currentPeriodEnd) },
          { label: "Clientes", value: of(usage.customers, limits.customers), hint: `Sucursales ${of(usage.branches, limits.branches)} · Empleados ${of(usage.staff, limits.staff)}` },
        ]} />
        <Panel title="Planes disponibles" description={status === "TRIALING" ? "Puede cambiar durante la prueba." : "El cambio de plan lo gestiona el equipo de LoyaltyHub."}>
          <ul className="divide-y">
            {plans.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  <span className="font-medium">{p.name}</span>{" "}
                  <span className="text-muted-foreground">
                    {p.priceMonthly ? `${formatMoney(p.priceMonthly)}/mes` : "A medida"} · {p.maxBranches ?? "∞"} sucursales · {p.maxCustomers ? formatNumber(p.maxCustomers) : "∞"} clientes
                  </span>
                </span>
                {p.id === sub.planId ? <StatusBadge status="ACTIVE" label="Plan actual" />
                  : status === "TRIALING" && p.priceMonthly && <ActionButton action={changePlanAction.bind(null, p.id)}>Elegir</ActionButton>}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Historial de pagos">
          {payments.length === 0 ? <EmptyState title="Aún no hay pagos" /> : (
            <Table>
              <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Medio</TableHead><TableHead className="text-right">Monto</TableHead><TableHead>Período cubierto</TableHead><TableHead>Estado</TableHead></TableRow></TableHeader>
              <TableBody>{payments.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{formatDate(p.createdAt)}</TableCell>
                  <TableCell>{PAYMENT_METHODS[p.method]}{p.reference && ` · ${p.reference}`}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(p.amount)}</TableCell>
                  <TableCell>{p.periodEnd ? `${formatDate(p.periodStart)} – ${formatDate(p.periodEnd)}` : "—"}</TableCell>
                  <TableCell><StatusBadge status={p.status} /></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
