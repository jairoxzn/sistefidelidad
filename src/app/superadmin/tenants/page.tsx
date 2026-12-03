import Link from "next/link";
import { FormDialog } from "@/components/shared/form-dialog";
import { ShareLink } from "@/components/shared/share-link";
import { EmptyState, FilterBar, FilterInput, FilterSelect, PageHeader, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { appUrl } from "@/lib/email";
import { requireSuperadmin } from "@/lib/tenant-context";
import { formatDate, formatMoney } from "@/lib/utils/format";
import { BUSINESS_CATEGORIES } from "@/lib/validations/auth";
import { effectiveStatus } from "@/modules/subscriptions/service";
import { createTenantAction } from "@/modules/tenants/platform-actions";
import { listPlans, listTenants } from "@/modules/tenants/platform-service";

export default async function TenantsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireSuperadmin();
  const filters = await searchParams;
  const [tenants, plans] = await Promise.all([listTenants(filters), listPlans()]);
  return (
    <>
      <PageHeader title="Empresas" description="Negocios registrados en la plataforma.">
        <FormDialog trigger="Registrar empresa" title="Registrar empresa" schema="tenantCreate" action={createTenantAction} fields={[
          { name: "tradeName", label: "Nombre comercial" },
          { name: "category", label: "Rubro", type: "select", options: BUSINESS_CATEGORIES.map((c) => ({ value: c, label: c })) },
          { name: "ownerName", label: "Nombre del administrador" },
          { name: "ownerEmail", label: "Correo del administrador", type: "email", autoComplete: "off" },
          { name: "ownerPassword", label: "Contraseña inicial", type: "password", autoComplete: "new-password" },
          { name: "planId", label: "Plan", type: "select", options: plans.filter((p) => p.isActive).map((p) => ({ value: p.id, label: p.name })) },
        ]} />
      </PageHeader>
      <FilterBar>
        <FilterInput name="q" label="Buscar" value={filters.q} placeholder="Nombre, enlace o RUC" />
        <FilterSelect name="status" label="Estado" value={filters.status}
          options={[{ value: "ACTIVE", label: "Activas" }, { value: "SUSPENDED", label: "Suspendidas" }]} />
      </FilterBar>
      <Panel>
        {tenants.length === 0 ? <EmptyState title="No hay empresas con esos filtros" /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Empresa</TableHead><TableHead>Plan</TableHead><TableHead>Suscripción</TableHead>
              <TableHead className="text-right">Clientes</TableHead><TableHead className="text-right">Sucursales</TableHead>
              <TableHead>Alta</TableHead><TableHead>Estado</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {tenants.map((t) => {
                const sub = t.subscriptions[0];
                return (
                  <TableRow key={t.id}>
                    <TableCell>
                      <Link href={`/superadmin/tenants/${t.id}`} className="font-medium text-primary hover:underline">{t.tradeName}</Link>
                      <p className="mb-1 text-xs text-muted-foreground">{t.category}</p>
                      <ShareLink url={appUrl(`/portal/${t.slug}`)} businessName={t.tradeName} />
                    </TableCell>
                    <TableCell>{sub ? `${sub.plan.name} · ${formatMoney(sub.price)}` : "—"}</TableCell>
                    <TableCell>{sub ? <StatusBadge status={effectiveStatus(sub)} /> : "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{t._count.customers}</TableCell>
                    <TableCell className="text-right tabular-nums">{t._count.branches}</TableCell>
                    <TableCell>{formatDate(t.createdAt)}</TableCell>
                    <TableCell><StatusBadge status={t.status} /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Panel>
    </>
  );
}
