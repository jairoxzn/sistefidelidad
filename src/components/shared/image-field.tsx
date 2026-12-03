"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Sube al almacenamiento S3 si está configurado; también admite una URL https. */
export function ImageField({ id, value, onChange }: { id: string; value: string; onChange: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/upload", { method: "POST", body });
      const result = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !result.url) throw new Error(result.error ?? "No se pudo subir la imagen");
      onChange(result.url);
      toast.success("Imagen subida. Guarde para aplicar el cambio.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo subir la imagen");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-2">
      {value && (
        // eslint-disable-next-line @next/next/no-img-element -- origen definido por el negocio
        <img src={value} alt="Vista previa" className="size-9 shrink-0 rounded-md border object-cover" />
      )}
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://… o suba un archivo" className="bg-card" />
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        <Upload /> {busy ? "Subiendo…" : "Subir"}
      </Button>
    </div>
  );
}
