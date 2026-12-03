"use client";

import { useState, useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action";

type Props = {
  action: () => Promise<ActionResult>;
  children: React.ReactNode;
  variant?: "default" | "outline" | "ghost" | "destructive";
  size?: "default" | "sm";
  confirm?: { title: string; description: string };
  /** Título para mostrar el código que devuelva la acción. */
  codeTitle?: string;
};

export function ActionButton({ action, children, variant = "outline", size = "sm", confirm, codeTitle }: Props) {
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState<string | null>(null);

  const run = () =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) return void toast.error(result.error);
      if (result.message) toast.success(result.message);
      const value = (result.data as { code?: string } | undefined)?.code;
      if (codeTitle && value) setCode(value);
    });

  return (
    <>
      <Button type="button" variant={variant} size={size} disabled={pending} onClick={() => (confirm ? setAsking(true) : run())}>
        {pending && <LoaderCircle className="animate-spin" />}
        {children}
      </Button>
      {confirm && (
        <AlertDialog open={asking} onOpenChange={setAsking}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
              <AlertDialogDescription>{confirm.description}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Volver</AlertDialogCancel>
              <AlertDialogAction onClick={run}>Confirmar</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      <AlertDialog open={code !== null} onOpenChange={(open) => !open && setCode(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{codeTitle}</AlertDialogTitle>
            <AlertDialogDescription>Entréguelo al cliente. No se volverá a mostrar.</AlertDialogDescription>
          </AlertDialogHeader>
          <p className="rounded-md border bg-muted py-4 text-center font-mono text-2xl tracking-[0.3em]">{code}</p>
          <AlertDialogFooter>
            <AlertDialogAction>Listo</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
