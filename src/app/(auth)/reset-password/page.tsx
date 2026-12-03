import type { Metadata } from "next";
import { ResourceForm } from "@/components/shared/resource-form";
import { resetPasswordAction } from "@/modules/auth/actions";

export const metadata: Metadata = { title: "Nueva contraseña", referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <>
      <h1 className="mb-5 text-lg font-semibold">Crear nueva contraseña</h1>
      <ResourceForm schema="reset" action={resetPasswordAction} columns={1} defaultValues={{ token }} fields={[
        { name: "password", label: "Nueva contraseña", type: "password", autoComplete: "new-password", help: "Mínimo 8 caracteres, con letras y números" },
      ]} />
    </>
  );
}
