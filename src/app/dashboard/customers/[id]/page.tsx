import Link from "next/link";
import { notFound } from "next/navigation";
import { ScanLine } from "lucide-react";
import { ActionButton } from "@/components/shared/action-button";
import { FormDialog } from "@/components/shared/form-dialog";
import { EmptyState, PageHeader, Panel, StatGrid, StatusBadge } from "@/components/shared/ui-bits";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can } from "@/lib/context";
import { TRANSACTION_TYPES } from "@/lib/labels";
import { isUuid } from "@/lib/prisma";
import { requireStaff } from "@/lib/tenant-context";
import { formatDate, formatDateTime, formatDay, formatMemberNumber, formatMoney, formatNumber } from "@/lib/utils/format";
import { activationCodeAction, regenerateCardAction, saveCustomerAction } from "@/modules/customers/actions";
import { getCustomerDetail } from "@/modules/customers/service";
import { adjustAction } from "@/modules/loyalty/actions";
import { qrSvg } from "@/services/qr-service";
import { CUSTOMER_FIELDS } from "../fields";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx, tenant } = await requireStaff("customers.view");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const data = await getCustomerDetail(ctx, id).catch(() => null);
  if (!data) notFound();
  const { customer, account } = data;
  const svg = await qrSvg(data.card.token);

  return (
    <>
      <PageHeader title={`${customer.firstName} ${customer.lastName}`} description={`Socio N.º ${formatMemberNumber(customer.memberNumber)} · ${customer.phone}${customer.email ? ` · ${customer.email}` : ""}`}>
        <StatusBadge status={customer.status} />
        {can(ctx, "operations.register") && (
          <Button asChild size="sm"><Link href={`/dashboard/operate?customer=${customer.id}`}><ScanLine /> Operar</Link></Button>
        )}
        {can(ctx, "customers.manage") && (
          <FormDialog trigger="Editar" icon="edit" variant="outline" size="sm" title="Editar cliente" schema="customer"
            action={saveCustomerAction.bind(null, customer.id)} fields={CUSTOMER_FIELDS}
            defaultValues={{
              firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone, email: customer.email ?? "",
              documentId: customer.documentId ?? "", birthDate: customer.birthDate?.toISOString().slice(0, 10) ?? "",
              status: customer.status, consentEmail: data.consentEmail, consentWhatsapp: data.consentWhatsapp,
            }} />
        )}
        {can(ctx, "operations.adjust") && (
          <FormDialog trigger="Ajustar puntos" icon="none" variant="outline" size="sm" title="Ajuste manual de puntos"
            description="Queda registrado en el ledger y la auditoría. Use un número negativo para descontar."
            schema="adjust" idempotent action={adjustAction} defaultValues={{ customerId: customer.id }}
            fields={[
              { name: "points", label: "Puntos (+/-)", type: "number" },
              { name: "reason", label: "Motivo", full: true },
            ]} />
        )}
      </PageHeader>

      <div className="grid gap-4">
        <StatGrid stats={[
          { label: `Saldo (${tenant.pointsLabel})`, value: formatNumber(data.balance), hint: account?.tier ? `Nivel ${account.tier.name}` : "Sin nivel" },
          { label: "Acumulado histórico", value: formatNumber(account?.lifetimePoints) },
          { label: "Compras", value: formatNumber(data.purchaseCount), hint: formatMoney(data.purchaseTotal) },
          { label: "Visitas", value: formatNumber(account?.visitCount), hint: data.program?.type !== "POINTS" ? `Progreso ${account?.visitProgress ?? 0}/${data.rule?.visitsRequired ?? 0}` : undefined },
        ]} />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <Panel title="Historial de operaciones">
            {data.transactions.length === 0 ? <EmptyState title="Sin operaciones" /> : (
              <Table>
                <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Detalle</TableHead><TableHead>Sucursal</TableHead><TableHead className="text-right">Puntos</TableHead><TableHead>Estado</TableHead></TableRow></TableHeader>
                <TableBody>{data.transactions.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>{formatDateTime(t.createdAt)}</TableCell>
                    <TableCell>{TRANSACTION_TYPES[t.type]}<p className="text-xs text-muted-foreground">{t.description}</p></TableCell>
                    <TableCell>{t.branch?.name ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(t.points)}</TableCell>
                    <TableCell><StatusBadge status={t.status} /></TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            )}
          </Panel>

          <div className="grid content-start gap-4">
            <Panel title="Tarjeta digital">
              <div className="grid gap-3 p-4">
                <div className="mx-auto w-40 [&_svg]:h-auto [&_svg]:w-full" aria-label="Código QR del cliente" dangerouslySetInnerHTML={{ __html: svg }} />
                {can(ctx, "customers.manage") && (
                  <>
                    <ActionButton action={activationCodeAction.bind(null, customer.id)} codeTitle="Código de acceso al portal">
                      {customer.portalPasswordHash ? "Código para nueva contraseña" : "Código de activación del portal"}
                    </ActionButton>
                    <ActionButton action={regenerateCardAction.bind(null, customer.id)}
                      confirm={{ title: "¿Revocar la tarjeta actual?", description: "El QR anterior dejará de funcionar de inmediato." }}>
                      Revocar y emitir nueva
                    </ActionButton>
                  </>
                )}
              </div>
            </Panel>
            <Panel title="Datos">
              <dl className="grid gap-2 p-4 text-sm">
                {[
                  ["Registro", formatDate(customer.createdAt)],
                  ["Nacimiento", formatDay(customer.birthDate)],
                  ["DNI", customer.documentId ?? "—"],
                  ["Promos por correo", data.consentEmail ? "Autorizado" : "No"],
                  ["Promos por WhatsApp", data.consentWhatsapp ? "Autorizado" : "No"],
                  ["Acceso al portal", customer.portalPasswordHash ? "Activo" : "Sin activar"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            </Panel>
          </div>
        </div>

        <Panel title="Recompensas y canjes">
          {data.redemptions.length === 0 ? <EmptyState title="Sin canjes" /> : (
            <Table>
              <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Recompensa</TableHead><TableHead>Código</TableHead><TableHead>Estado</TableHead></TableRow></TableHeader>
              <TableBody>{data.redemptions.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{formatDateTime(r.createdAt)}</TableCell><TableCell>{r.reward.name}</TableCell>
                  <TableCell className="font-mono">{r.code}</TableCell><TableCell><StatusBadge status={r.status} /></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
