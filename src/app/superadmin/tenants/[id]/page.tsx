import { notFound } from "next/navigation";
import { ActionButton } from "@/components/shared/action-button";
import { FormDialog } from "@/components/shared/form-dialog";
import { ShareLink } from "@/components/shared/share-link";
import { EmptyState, PageHeader, Panel, StatGrid, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { appUrl } from "@/lib/email";
import { BILLING_CYCLES, PAYMENT_METHODS, STATUS, toOptions } from "@/lib/labels";
import { ROLE_LABELS } from "@/lib/permissions";
import { isUuid } from "@/lib/prisma";
import { requireSuperadmin } from "@/lib/tenant-context";
import { formatDate, formatDateTime, formatMoney, formatNumber, limaDateKey } from "@/lib/utils/format";
import { BUSINESS_CATEGORIES } from "@/lib/validations/auth";
import { effectiveStatus } from "@/modules/subscriptions/service";
import { recordPaymentAction, setTenantStatusAction, updateSubscriptionAction, updateTenantAction } from "@/modules/tenants/platform-actions";
import { getTenantDetail, listPlans } from "@/modules/tenants/platform-service";

export default async function TenantDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSuperadmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [detail, plans] = await Promise.all([getTenantDetail(id), listPlans()]);
  const { tenant, usage, limits, payments, activity } = detail;
  const sub = tenant.subscriptions[0];
  const suspended = tenant.status === "SUSPENDED";
  const of = (used: number, limit: number | null) => `${formatNumber(used)} / ${limit == null ? "∞" : formatNumber(limit)}`;

  return (
    <>
      <PageHeader title={tenant.tradeName} description={`${tenant.category} · alta ${formatDate(tenant.createdAt)}`}>
        <StatusBadge status={tenant.status} />
        <FormDialog trigger="Editar" icon="edit" variant="outline" size="sm" title="Editar empresa" schema="tenantEdit"
          action={updateTenantAction.bind(null, tenant.id)} defaultValues={{ tradeName: tenant.tradeName, category: tenant.category }}
          fields={[
            { name: "tradeName", label: "Nombre comercial" },
            { name: "category", label: "Rubro", type: "select", options: BUSINESS_CATEGORIES.map((c) => ({ value: c, label: c })) },
          ]} />
        <ActionButton variant={suspended ? "default" : "destructive"}
          action={setTenantStatusAction.bind(null, tenant.id, suspended ? "ACTIVE" : "SUSPENDED")}
          confirm={{
            title: suspended ? "¿Reactivar la empresa?" : "¿Suspender la empresa?",
            description: suspended ? "Su equipo y sus clientes recuperarán el acceso." : "Se bloqueará el panel y el portal. Los datos se conservan.",
          }}>
          {suspended ? "Reactivar" : "Suspender"}
        </ActionButton>
      </PageHeader>

      <div className="grid gap-4">
        <Panel title="Enlace de la tarjeta de fidelidad" description="Envíelo a la empresa para que lo comparta con sus clientes.">
          <div className="px-4 py-3">
            <ShareLink url={appUrl(`/portal/${tenant.slug}`)} businessName={tenant.tradeName} />
          </div>
        </Panel>
        <StatGrid stats={[
          { label: "Clientes activos", value: of(usage.customers, limits.customers) },
          { label: "Sucursales", value: of(usage.branches, limits.branches) },
          { label: "Empleados", value: of(usage.staff, limits.staff) },
          { label: "Operaciones", value: formatNumber(detail.transactions) },
          { label: "Ventas registradas", value: formatMoney(detail.sales) },
          { label: "Premios entregados", value: formatNumber(detail.redemptions) },
          { label: "Plan", value: sub?.plan.name ?? "—", hint: sub ? `${formatMoney(sub.price)} · ${BILLING_CYCLES[sub.billingCycle]}` : undefined },
          { label: "Vence", value: formatDate(sub?.currentPeriodEnd), hint: sub ? STATUS[effectiveStatus(sub)].label : undefined },
        ]} />

        {sub && (
          <div className="flex flex-wrap gap-2">
            <FormDialog trigger="Registrar pago" title="Registrar pago aprobado" description="Activa y extiende la suscripción."
              schema="payment" action={recordPaymentAction.bind(null, tenant.id)}
              defaultValues={{ amount: String(sub.price), billingCycle: sub.billingCycle }}
              fields={[
                { name: "amount", label: "Monto (S/)", type: "number" },
                { name: "billingCycle", label: "Ciclo", type: "select", options: toOptions(BILLING_CYCLES) },
                { name: "method", label: "Medio de pago", type: "select", options: toOptions(PAYMENT_METHODS) },
                { name: "reference", label: "Referencia" },
              ]} />
            <FormDialog trigger="Ajustar suscripción" icon="edit" variant="outline" title="Ajustar suscripción" schema="subscription"
              action={updateSubscriptionAction.bind(null, tenant.id)}
              defaultValues={{
                planId: sub.planId, status: sub.status, billingCycle: sub.billingCycle, price: String(sub.price),
                currentPeriodEnd: limaDateKey(sub.currentPeriodEnd), maxBranches: sub.maxBranches?.toString() ?? "",
                maxCustomers: sub.maxCustomers?.toString() ?? "", maxStaff: sub.maxStaff?.toString() ?? "",
              }}
              fields={[
                { name: "planId", label: "Plan", type: "select", options: plans.map((p) => ({ value: p.id, label: p.name })) },
                { name: "status", label: "Estado", type: "select", options: ["TRIALING", "ACTIVE", "SUSPENDED", "CANCELLED", "EXPIRED"].map((v) => ({ value: v, label: STATUS[v].label })) },
                { name: "billingCycle", label: "Ciclo", type: "select", options: toOptions(BILLING_CYCLES) },
                { name: "price", label: "Precio (S/)", type: "number" },
                { name: "currentPeriodEnd", label: "Vigente hasta", type: "date" },
                { name: "maxBranches", label: "Límite de sucursales", type: "number", help: "Vacío = el del plan" },
                { name: "maxCustomers", label: "Límite de clientes", type: "number", help: "Vacío = el del plan" },
                { name: "maxStaff", label: "Límite de empleados", type: "number", help: "Vacío = el del plan" },
              ]} />
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Pagos">
            {payments.length === 0 ? <EmptyState title="Sin pagos registrados" /> : (
              <Table>
                <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Medio</TableHead><TableHead className="text-right">Monto</TableHead><TableHead>Estado</TableHead></TableRow></TableHeader>
                <TableBody>{payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{formatDate(p.createdAt)}</TableCell><TableCell>{PAYMENT_METHODS[p.method]}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(p.amount)}</TableCell><TableCell><StatusBadge status={p.status} /></TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            )}
          </Panel>
          <Panel title="Usuarios">
            <Table>
              <TableHeader><TableRow><TableHead>Nombre</TableHead><TableHead>Rol</TableHead><TableHead>Último ingreso</TableHead></TableRow></TableHeader>
              <TableBody>{tenant.members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell>{m.user.name}<p className="text-xs text-muted-foreground">{m.user.email}</p></TableCell>
                  <TableCell>{ROLE_LABELS[m.role.code]}</TableCell><TableCell>{formatDateTime(m.user.lastLoginAt)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </Panel>
        </div>
        <Panel title="Actividad reciente">
          <Table>
            <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Usuario</TableHead><TableHead>Acción</TableHead></TableRow></TableHeader>
            <TableBody>{activity.map((a) => (
              <TableRow key={a.id}><TableCell>{formatDateTime(a.createdAt)}</TableCell><TableCell>{a.actorName ?? "—"}</TableCell><TableCell className="font-mono text-xs">{a.action}</TableCell></TableRow>
            ))}</TableBody>
          </Table>
        </Panel>
      </div>
    </>
  );
}
