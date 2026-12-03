import { FormDialog } from "@/components/shared/form-dialog";
import type { Field } from "@/components/shared/resource-form";
import { PageHeader, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can } from "@/lib/context";
import { ROLE_LABELS } from "@/lib/permissions";
import { requireStaff } from "@/lib/tenant-context";
import { formatMoney, formatNumber } from "@/lib/utils/format";
import { listBranches } from "@/modules/branches/service";
import { saveBranchAction } from "@/modules/tenants/actions";

const FIELDS: Field[] = [
  { name: "name", label: "Nombre" },
  { name: "phone", label: "Teléfono" },
  { name: "address", label: "Dirección", full: true },
  { name: "status", label: "Estado", type: "select", options: [{ value: "ACTIVE", label: "Activa" }, { value: "INACTIVE", label: "Inactiva" }] },
  { name: "allowEarn", label: "Permite acumular puntos y visitas", type: "checkbox" },
  { name: "allowRedeem", label: "Permite canjes", type: "checkbox" },
];

export default async function BranchesPage() {
  const { ctx } = await requireStaff("branches.view");
  const branches = await listBranches(ctx);
  const manage = can(ctx, "branches.manage");
  return (
    <>
      <PageHeader title="Sucursales" description="Estadísticas de los últimos 30 días. Los gerentes y operadores se asignan desde Empleados.">
        {manage && <FormDialog trigger="Nueva sucursal" title="Nueva sucursal" schema="branch" action={saveBranchAction.bind(null, null)} fields={FIELDS}
          defaultValues={{ status: "ACTIVE", allowEarn: true, allowRedeem: true }} />}
      </PageHeader>
      <Panel>
        <Table>
          <TableHeader><TableRow>
            <TableHead>Sucursal</TableHead><TableHead>Equipo</TableHead><TableHead className="text-right">Operaciones</TableHead>
            <TableHead className="text-right">Ventas</TableHead><TableHead className="text-right">Puntos</TableHead>
            <TableHead>Permisos</TableHead><TableHead>Estado</TableHead><TableHead />
          </TableRow></TableHeader>
          <TableBody>
            {branches.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-medium">{b.name}<p className="text-xs font-normal text-muted-foreground">{b.address}</p></TableCell>
                <TableCell className="text-xs">{b.team.map((m) => <p key={m.name}>{m.name} · {ROLE_LABELS[m.role]}</p>)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(b.operations)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(b.sales)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(b.points)}</TableCell>
                <TableCell className="text-xs">{[b.allowEarn && "Acumula", b.allowRedeem && "Canjea"].filter(Boolean).join(" · ") || "Ninguno"}</TableCell>
                <TableCell><StatusBadge status={b.status} /></TableCell>
                <TableCell className="text-right">
                  {manage && <FormDialog trigger="Editar" icon="edit" variant="ghost" size="sm" title={`Editar ${b.name}`} schema="branch"
                    action={saveBranchAction.bind(null, b.id)} fields={FIELDS}
                    defaultValues={{ name: b.name, phone: b.phone ?? "", address: b.address ?? "", status: b.status, allowEarn: b.allowEarn, allowRedeem: b.allowRedeem }} />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}
