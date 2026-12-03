import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ResourceForm } from "@/components/shared/resource-form";
import { getCurrentUser } from "@/lib/tenant-context";
import { loginAction } from "@/modules/auth/actions";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ registered?: string; reset?: string }> }) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  if (user) redirect(user.isSuperAdmin ? "/superadmin" : "/dashboard");
  return (
    <>
      <h1 className="text-lg font-semibold">Iniciar sesión</h1>
      <p className="mb-5 text-sm text-muted-foreground">Acceso para negocios y personal.</p>
      {params.registered && <p className="mb-4 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">Cuenta creada. Verifique su correo para ingresar.</p>}
      {params.reset && <p className="mb-4 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">Contraseña actualizada.</p>}
      <ResourceForm schema="login" action={loginAction} columns={1} submitLabel="Ingresar" fields={[
        { name: "email", label: "Correo", type: "email", autoComplete: "email" },
        { name: "password", label: "Contraseña", type: "password", autoComplete: "current-password" },
      ]} />
      <div className="mt-4 flex justify-between text-sm">
        <Link href="/forgot-password" className="text-primary hover:underline">¿Olvidó su contraseña?</Link>
        <Link href="/register" className="text-primary hover:underline">Registrar mi negocio</Link>
      </div>
    </>
  );
}
