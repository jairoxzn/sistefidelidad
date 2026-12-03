"use client";

import { useEffect, useRef, useState } from "react";
import QrScanner from "qr-scanner";

/** Lector de cámara. Requiere HTTPS o localhost y permiso del navegador. */
export function QrCamera({ onScan }: { onScan: (value: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const handler = useRef(onScan);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    handler.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!video.current) return;
    let done = false;
    const scanner = new QrScanner(
      video.current,
      (result) => {
        if (done) return;
        done = true;
        handler.current(result.data);
      },
      { returnDetailedScanResult: true, highlightScanRegion: true, preferredCamera: "environment" },
    );
    scanner.start().catch(() => setError("No se pudo usar la cámara. Revise los permisos o busque por teléfono."));
    return () => {
      scanner.destroy();
    };
  }, []);

  return (
    <div className="grid gap-2">
      <video ref={video} muted playsInline className="aspect-square w-full max-w-xs rounded-2xl bg-black object-cover" />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
