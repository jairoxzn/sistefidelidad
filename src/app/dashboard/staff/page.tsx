import Link from "next/link";
import { FormDialog } from "@/components/shared/form-dialog";
import type { Field } from "@/components/shared/resource-form";
import { PageHeader, Panel, StatusBadge } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can } from "@/lib/context";
import { ROLE_LABELS } from "@/lib/permissions";
import { isUuid } from "@/lib/prisma";
import { requireStaff } from "@/lib/tenant-context";
import { formatDateTime } from "@/lib/utils/format";
import { getStaffActivity, listStaff } from "@/modules/staff/service";
import { listBranchOptions } from "@/modules/branches/service";
import { saveStaffAction } from "@/modules/tenants/actions";

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ activity?: string }> }) {
  const { ctx } = await requireStaff("staff.view");
  const { activity } = await searchParams;
  const [members, branches] = await Promise.all([listStaff(ctx), listBranchOptions(ctx)]);
  const selected = members.find((m) => m.userId === activity);
  const events = selected && isUuid(selected.userId) ? await getStaffActivity(ctx, selected.userId) : [];
  const manage = can(ctx, "staff.manage");

  const fields = (editing: boolean): Field[] => [
    { name: "name", label: "Nombre" },
    { name: "email", label: "Correo (usuario)", type: "email", autoComplete: "off" },
    { name: "password", label: editing ? "Nueva contraseña (opcional)" : "Contraseña inicial", type: "password", autoComplete: "new-password" },
    { name: "role", label: "Rol", type: "select", options: (["OPERATOR", "MANAGER", "BUSINESS_ADMIN"] as const).map((r) => ({ value: r, label: ROLE_LABELS[r] })) },
    { name: "phone", label: "Teléfono" },
    { name: "position", label: "Cargo" },
    { name: "branchIds", label: "Sucursales asignadas", type: "multicheck", options: branches.map((b) => ({ value: b.id, label: b.name })) },
    { name: "status", label: "Estado", type: "select", options: [{ value: "ACTIVE", label: "Activo" }, { value: "INACTIVE", label: "Inactivo" }] },
  ];

  return (
    <>
      <PageHeader title="Empleados" description="Cada persona ve solo lo que su rol y sus sucursales permiten.">
        {manage && <FormDialog trigger="Nuevo empleado" title="Registrar empleado" schema="staff" action={saveStaffAction.bind(null, null)} fields={fields(false)} defaultValues={{ status: "ACTIVE" }} />}
      </PageHeader>
      <div className="grid gap-4">
        <Panel>
          <Table>
            <TableHeader><TableRow>
              <TableHead>Empleado</TableHead><TableHead>Rol</TableHead><TableHead>Sucursales</TableHead>
              <TableHead className="text-right">Operaciones (30 d)</TableHead><TableHead>Último ingreso</TableHead><TableHead>Estado</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-medium">{m.user.name}<p className="text-xs font-normal text-muted-foreground">{m.user.email}</p></TableCell>
                  <TableCell>{ROLE_LABELS[m.role.code]}</TableCell>
                  <TableCell className="text-xs">{m.role.code === "BUSINESS_ADMIN" ? "Todas" : m.staff?.branches.map((b) => b.branch.name).join(", ")}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.operations}</TableCell>
                  <TableCell>{formatDateTime(m.user.lastLoginAt)}</TableCell>
                  <TableCell><StatusBadge status={m.status} /></TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-2">
                      <Link href={`?activity=${m.userId}`} className="text-sm text-primary hover:underline">Actividad</Link>
                      {manage && <FormDialog trigger="Editar" icon="edit" variant="ghost" size="sm" title={`Editar ${m.user.name}`} schema="staff"
                        action={saveStaffAction.bind(null, m.id)} fields={fields(true)}
                        defaultValues={{
                          name: m.user.name, email: m.user.email, password: "", role: m.role.code, phone: m.staff?.phone ?? "",
                          position: m.staff?.position ?? "", branchIds: m.staff?.branches.map((b) => b.branch.id) ?? [], status: m.status,
                        }} />}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
        {selected && (
          <Panel title={`Actividad de ${selected.user.name}`}>
            <Table>
              <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Acción</TableHead><TableHead>Entidad</TableHead></TableRow></TableHeader>
              <TableBody>{events.map((e) => (
                <TableRow key={e.id}><TableCell>{formatDateTime(e.createdAt)}</TableCell><TableCell className="font-mono text-xs">{e.action}</TableCell><TableCell>{e.entity}</TableCell></TableRow>
              ))}</TableBody>
            </Table>
          </Panel>
        )}
      </div>
    </>
  );
}
