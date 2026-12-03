import { PageHeader, Panel } from "@/components/shared/ui-bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireSuperadmin } from "@/lib/tenant-context";
import { formatDateTime } from "@/lib/utils/format";
import { listPlatformActivity } from "@/modules/tenants/platform-service";

export default async function ActivityPage() {
  await requireSuperadmin();
  const activity = await listPlatformActivity();
  return (
    <>
      <PageHeader title="Actividad de la plataforma" description="Últimos 150 eventos auditados." />
      <Panel>
        <Table>
          <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Empresa</TableHead><TableHead>Usuario</TableHead><TableHead>Acción</TableHead></TableRow></TableHeader>
          <TableBody>
            {activity.map((a) => (
              <TableRow key={a.id}>
                <TableCell>{formatDateTime(a.createdAt)}</TableCell><TableCell>{a.tenant?.tradeName ?? "Plataforma"}</TableCell>
                <TableCell>{a.actorName ?? "—"}</TableCell><TableCell className="font-mono text-xs">{a.action}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}
