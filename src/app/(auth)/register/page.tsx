import type { Metadata } from "next";
import Link from "next/link";
import { ResourceForm } from "@/components/shared/resource-form";
import { db } from "@/lib/prisma";
import { getPlatformSettings } from "@/lib/settings";
import { BUSINESS_CATEGORIES } from "@/lib/validations/auth";
import { registerAction } from "@/modules/auth/actions";

export const metadata: Metadata = { title: "Registrar negocio" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const { trialDays, allowSignups } = await getPlatformSettings(db);
  if (!allowSignups) {
    return <p className="text-sm">El registro de nuevos negocios está cerrado temporalmente.</p>;
  }
  return (
    <>
      <h1 className="text-lg font-semibold">Registre su negocio</h1>
      <p className="mb-5 text-sm text-muted-foreground">{trialDays} días de prueba, sin tarjeta.</p>
      <ResourceForm schema="register" action={registerAction} columns={1} submitLabel="Crear cuenta" fields={[
        { name: "businessName", label: "Nombre comercial", autoComplete: "organization" },
        { name: "category", label: "Rubro", type: "select", options: BUSINESS_CATEGORIES.map((c) => ({ value: c, label: c })) },
        { name: "name", label: "Su nombre", autoComplete: "name" },
        { name: "email", label: "Correo", type: "email", autoComplete: "email" },
        { name: "password", label: "Contraseña", type: "password", autoComplete: "new-password", help: "Mínimo 8 caracteres, con letras y números" },
        { name: "acceptTerms", label: "Acepto los términos y la política de privacidad", type: "checkbox" },
      ]} />
      <p className="mt-4 text-sm text-muted-foreground">
        <Link href="/privacidad" className="text-primary hover:underline">Política de privacidad</Link> ·{" "}
        <Link href="/login" className="text-primary hover:underline">Ya tengo cuenta</Link>
      </p>
    </>
  );
}
