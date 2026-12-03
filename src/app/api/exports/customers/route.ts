import { requireStaff } from "@/lib/tenant-context";
import { formatDate, formatDay, limaDateKey } from "@/lib/utils/format";
import { download, toExcel } from "@/modules/analytics/export";
import { exportCustomers } from "@/modules/customers/service";

export async function GET(request: Request) {
  const { ctx, tenant } = await requireStaff("customers.export");
  const params = new URL(request.url).searchParams;
  const rows = await exportCustomers(ctx, {
    q: params.get("q") ?? undefined,
    status: params.get("status") ?? undefined,
    tierId: params.get("tierId") || undefined,
  });
  const file = await toExcel([
    {
      name: "Clientes",
      columns: ["Nombres", "Apellidos", "Teléfono", "Correo", "DNI", "Nacimiento", "Registro", "Estado", "Saldo", "Histórico", "Visitas", "Nivel"],
      rows: rows.map((c) => {
        const account = c.accounts[0];
        return [
          c.firstName, c.lastName, c.phone, c.email ?? "", c.documentId ?? "", c.birthDate ? formatDay(c.birthDate) : "",
          formatDate(c.createdAt), c.status === "ACTIVE" ? "Activo" : "Inactivo", Number(account?.balance ?? 0),
          Number(account?.lifetimePoints ?? 0), account?.visitCount ?? 0, account?.tier?.name ?? "",
        ];
      }),
    },
  ]);
  return download(file, `clientes-${tenant.slug}-${limaDateKey(new Date())}`, "xlsx");
}
