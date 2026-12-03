import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AppError } from "@/lib/errors";
import { verifyEmail } from "@/modules/auth/service";

export const metadata: Metadata = { title: "Verificar correo", referrer: "no-referrer" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string; done?: string }> }) {
  const { token, done } = await searchParams;

  // La verificación requiere un clic: así los antivirus que abren enlaces no consumen el token.
  async function confirm() {
    "use server";
    const { redirect } = await import("next/navigation");
    let result = "ok";
    try {
      await verifyEmail(token ?? "");
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      result = "error";
    }
    redirect(`/verify-email?done=${result}`);
  }

  return (
    <div className="text-center">
      <h1 className="text-lg font-semibold">Verificación de correo</h1>
      {done ? (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            {done === "ok" ? "Su correo quedó verificado." : "El enlace no es válido o ya venció."}
          </p>
          <Button asChild className="mt-4"><Link href="/login">Continuar</Link></Button>
        </>
      ) : (
        <form action={confirm}>
          <p className="mt-2 text-sm text-muted-foreground">Confirme que este correo es suyo.</p>
          <Button type="submit" className="mt-4">Verificar mi correo</Button>
        </form>
      )}
    </div>
  );
}
