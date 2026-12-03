import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Cargando">
      <Skeleton className="h-48" />
      <Skeleton className="h-24" />
      <Skeleton className="h-40" />
    </div>
  );
}
