import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div>
        <p className="text-sm font-medium text-muted-foreground">404</p>
        <h1 className="mt-1 text-2xl font-semibold">No encontramos esa página</h1>
        <Button asChild className="mt-4"><Link href="/">Ir al inicio</Link></Button>
      </div>
    </main>
  );
}
