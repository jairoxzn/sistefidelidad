"use client";

import { Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Enlace del portal de un negocio, listo para abrir, copiar o enviar. */
export function ShareLink({ url, businessName }: { url: string; businessName: string }) {
  const message = `Hola, este es el enlace de la tarjeta de fidelidad de ${businessName}: ${url}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace copiado");
    } catch {
      // El portapapeles solo está disponible en HTTPS o localhost.
      toast.error("No se pudo copiar. Seleccione el enlace y cópielo manualmente.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      <a href={url} target="_blank" rel="noreferrer" className="mr-1 text-xs break-all text-primary underline">
        {url}
      </a>
      <Button type="button" variant="outline" size="xs" onClick={copy} aria-label={`Copiar el enlace de ${businessName}`}>
        <Copy /> Copiar
      </Button>
      <Button asChild variant="outline" size="xs">
        <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"
          aria-label={`Enviar por WhatsApp el enlace de ${businessName}`}>
          <MessageCircle /> WhatsApp
        </a>
      </Button>
    </div>
  );
}
