"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-[60vh] place-items-center p-6 text-center">
      <div>
        <h1 className="text-xl font-semibold">Algo salió mal</h1>
        <p className="mt-1 text-sm text-muted-foreground">No pudimos completar la solicitud. Vuelva a intentarlo.</p>
        <Button className="mt-4" onClick={reset}>Reintentar</Button>
      </div>
    </main>
  );
}
