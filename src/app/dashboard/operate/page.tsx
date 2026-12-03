import { OperatePanel } from "@/components/loyalty/operate-panel";
import { EmptyState, PageHeader, Panel } from "@/components/shared/ui-bits";
import { requireStaff } from "@/lib/tenant-context";
import { listBranchOptions } from "@/modules/branches/service";

export default async function OperatePage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const { ctx, tenant } = await requireStaff("operations.register");
  const [branches, { customer }] = await Promise.all([listBranchOptions(ctx), searchParams]);
  return (
    <>
      <PageHeader title="Caja" description="Identifique al cliente y registre la operación." />
      {branches.length === 0 ? (
        <Panel><EmptyState title="No tiene sucursales asignadas" description="Pida a su administrador que le asigne una sucursal activa." /></Panel>
      ) : (
        <OperatePanel branches={branches} pointsLabel={tenant.pointsLabel} initialCustomerId={customer} />
      )}
    </>
  );
}
