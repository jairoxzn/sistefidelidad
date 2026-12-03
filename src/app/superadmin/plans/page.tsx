import { FormDialog } from "@/components/shared/form-dialog";
import type { Field } from "@/components/shared/resource-form";
import { PageHeader, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireSuperadmin } from "@/lib/tenant-context";
import { formatMoney, formatNumber } from "@/lib/utils/format";
import { savePlanAction } from "@/modules/tenants/platform-actions";
import { listPlans } from "@/modules/tenants/platform-service";

const FIELDS: Field[] = [
  { name: "code", label: "Código" },
  { name: "name", label: "Nombre" },
  { name: "description", label: "Descripción", full: true },
  { name: "priceMonthly", label: "Precio mensual (S/)", type: "number", help: "Vacío = a medida" },
  { name: "priceYearly", label: "Precio anual (S/)", type: "number" },
  { name: "maxBranches", label: "Máx. sucursales", type: "number", help: "Vacío = sin límite" },
  { name: "maxCustomers", label: "Máx. clientes", type: "number", help: "Vacío = sin límite" },
  { name: "maxStaff", label: "Máx. empleados", type: "number", help: "Vacío = sin límite" },
  { name: "sortOrder", label: "Orden", type: "number" },
  { name: "isActive", label: "Plan disponible", type: "checkbox" },
];

export default async function PlansPage() {
  await requireSuperadmin();
  const plans = await listPlans();
  const limit = (v: number | null) => (v == null ? "Sin límite" : formatNumber(v));
  const money = (v: unknown) => (v == null ? "A medida" : formatMoney(String(v)));
  return (
    <>
      <PageHeader title="Planes" description="Precios y límites que se aplican a las empresas.">
        <FormDialog trigger="Nuevo plan" title="Nuevo plan" schema="plan" action={savePlanAction.bind(null, null)}
          fields={FIELDS} defaultValues={{ isActive: true, sortOrder: "10" }} />
      </PageHeader>
      <Panel>
        <Table>
          <TableHeader><TableRow>
            <TableHead>Plan</TableHead><TableHead>Mensual</TableHead><TableHead>Anual</TableHead><TableHead>Sucursales</TableHead>
            <TableHead>Clientes</TableHead><TableHead>Empleados</TableHead><TableHead>Empresas</TableHead><TableHead>Estado</TableHead><TableHead />
          </TableRow></TableHeader>
          <TableBody>
            {plans.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}<p className="text-xs font-normal text-muted-foreground">{p.code}</p></TableCell>
                <TableCell>{money(p.priceMonthly)}</TableCell><TableCell>{money(p.priceYearly)}</TableCell>
                <TableCell>{limit(p.maxBranches)}</TableCell><TableCell>{limit(p.maxCustomers)}</TableCell><TableCell>{limit(p.maxStaff)}</TableCell>
                <TableCell>{p._count.subscriptions}</TableCell>
                <TableCell><StatusBadge status={p.isActive ? "ACTIVE" : "INACTIVE"} /></TableCell>
                <TableCell className="text-right">
                  <FormDialog trigger="Editar" icon="edit" variant="ghost" size="sm" title={`Editar ${p.name}`} schema="plan"
                    action={savePlanAction.bind(null, p.id)} fields={FIELDS}
                    defaultValues={{
                      code: p.code, name: p.name, description: p.description ?? "", priceMonthly: p.priceMonthly?.toString() ?? "",
                      priceYearly: p.priceYearly?.toString() ?? "", maxBranches: p.maxBranches?.toString() ?? "",
                      maxCustomers: p.maxCustomers?.toString() ?? "", maxStaff: p.maxStaff?.toString() ?? "",
                      sortOrder: String(p.sortOrder), isActive: p.isActive,
                    }} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}
