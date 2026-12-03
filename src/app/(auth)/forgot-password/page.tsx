import type { Metadata } from "next";
import Link from "next/link";
import { ResourceForm } from "@/components/shared/resource-form";
import { forgotPasswordAction } from "@/modules/auth/actions";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-lg font-semibold">Recuperar contraseña</h1>
      <p className="mb-5 text-sm text-muted-foreground">Le enviaremos un enlace válido por 1 hora.</p>
      <ResourceForm schema="forgot" action={forgotPasswordAction} columns={1} submitLabel="Enviar enlace" resetOnSuccess
        fields={[{ name: "email", label: "Correo", type: "email", autoComplete: "email" }]} />
      <p className="mt-4 text-sm"><Link href="/login" className="text-primary hover:underline">Volver</Link></p>
    </>
  );
}
