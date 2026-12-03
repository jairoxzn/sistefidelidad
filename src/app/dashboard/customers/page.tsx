import Link from "next/link";
import { Download } from "lucide-react";
import { FormDialog } from "@/components/shared/form-dialog";
import { EmptyState, FilterBar, FilterInput, FilterSelect, PageHeader, Pagination, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can } from "@/lib/context";
import { requireStaff } from "@/lib/tenant-context";
import { formatDate, formatNumber } from "@/lib/utils/format";
import { saveCustomerAction } from "@/modules/customers/actions";
import { listCustomers, PAGE_SIZE } from "@/modules/customers/service";
import { CUSTOMER_FIELDS } from "./fields";

type Params = { q?: string; status?: string; tierId?: string; page?: string };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { ctx, tenant } = await requireStaff("customers.view");
  const params = await searchParams;
  const data = await listCustomers(ctx, { ...params, tierId: params.tierId || undefined, page: Number(params.page) || 1 });
  const query = new URLSearchParams(Object.entries({ q: params.q, status: params.status, tierId: params.tierId }).filter((e): e is [string, string] => Boolean(e[1])));

  return (
    <>
      <PageHeader title="Clientes">
        {can(ctx, "customers.export") && (
          <Button asChild variant="outline"><a href={`/api/exports/customers?${query}`}><Download /> Exportar Excel</a></Button>
        )}
        {can(ctx, "customers.manage") && (
          <FormDialog trigger="Nuevo cliente" title="Registrar cliente" schema="customer" action={saveCustomerAction.bind(null, null)}
            fields={CUSTOMER_FIELDS} defaultValues={{ status: "ACTIVE" }} />
        )}
      </PageHeader>
      <FilterBar>
        <FilterInput name="q" label="Buscar" value={params.q} placeholder="Nombre, teléfono, DNI" />
        <FilterSelect name="status" label="Estado" value={params.status} options={[{ value: "ACTIVE", label: "Activos" }, { value: "INACTIVE", label: "Inactivos" }]} />
        {data.tiers.length > 0 && <FilterSelect name="tierId" label="Nivel" value={params.tierId} options={data.tiers.map((t) => ({ value: t.id, label: t.name }))} />}
      </FilterBar>
      <Panel>
        {data.rows.length === 0 ? <EmptyState title="No hay clientes" description="Registre el primero o cambie los filtros." /> : (
          <>
            <Table>
              <TableHeader><TableRow>
                <TableHead>Cliente</TableHead><TableHead>Teléfono</TableHead><TableHead>Nivel</TableHead>
                <TableHead className="text-right">{tenant.pointsLabel}</TableHead><TableHead className="text-right">Visitas</TableHead>
                <TableHead>Última actividad</TableHead><TableHead>Estado</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {data.rows.map((c) => {
                  const account = c.accounts[0];
                  return (
                    <TableRow key={c.id}>
                      <TableCell>
                        <Link href={`/dashboard/customers/${c.id}`} className="font-medium text-primary hover:underline">{c.firstName} {c.lastName}</Link>
                        <p className="text-xs text-muted-foreground">{c.email}</p>
                      </TableCell>
                      <TableCell>{c.phone}</TableCell>
                      <TableCell>{account?.tier?.name ?? "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatNumber(account?.balance)}</TableCell>
                      <TableCell className="text-right tabular-nums">{account?.visitCount ?? 0}</TableCell>
                      <TableCell>{formatDate(c.lastActivityAt)}</TableCell>
                      <TableCell><StatusBadge status={c.status} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pagination page={data.page} pageSize={PAGE_SIZE} total={data.total} params={params} />
          </>
        )}
      </Panel>
    </>
  );
}
