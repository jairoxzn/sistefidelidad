import { Button } from "@/components/ui/button";
import { logoutAction } from "@/modules/auth/actions";

export default async function BlockedPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <div className="text-center">
      <h1 className="text-lg font-semibold">Acceso no disponible</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {reason === "suspended"
          ? "La cuenta de su negocio está suspendida. Contacte al equipo de LoyaltyHub."
          : "Su usuario no tiene un negocio activo asignado."}
      </p>
      <form action={logoutAction}><Button type="submit" className="mt-4">Cerrar sesión</Button></form>
    </div>
  );
}
