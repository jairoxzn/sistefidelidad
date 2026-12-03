import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { STATUS } from "@/lib/labels";

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-[15px] text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Panel({ title, description, actions, children, className }: {
  title?: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-2xl border border-black/5 bg-card shadow-card", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-black/5 px-5 py-3.5">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export type Stat = { label: string; value: string; hint?: string; icon?: LucideIcon };

export function StatGrid({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {stats.map(({ label, value, hint, icon: Icon }) => (
        <div key={label} className="min-w-0 rounded-2xl border border-black/5 bg-card p-4 shadow-card sm:p-5">
          <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            {Icon && <Icon className="size-4 text-primary" aria-hidden />}
            {label}
          </dt>
          <dd className="mt-2 text-xl font-semibold tracking-tight break-words tabular-nums sm:text-3xl">{value}</dd>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
      ))}
    </dl>
  );
}

const TONES = {
  green: "bg-green-500/12 text-green-800",
  red: "bg-red-500/10 text-red-700",
  amber: "bg-amber-500/15 text-amber-800",
  blue: "bg-sky-500/12 text-sky-800",
  gray: "bg-black/5 text-neutral-600",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const config = STATUS[status] ?? { label: status, tone: "gray" as const };
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", TONES[config.tone])}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label ?? config.label}
    </span>
  );
}

export function EmptyState({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span className="mb-1 grid size-14 place-items-center rounded-2xl bg-muted">
        <Inbox className="size-6 text-muted-foreground" aria-hidden />
      </span>
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {children}
    </div>
  );
}

export function Pagination({ page, pageSize, total, params }: {
  page: number; pageSize: number; total: number; params: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));
    query.set("page", String(p));
    return `?${query}`;
  };
  return (
    <div className="flex items-center justify-between border-t border-black/5 px-5 py-3 text-sm text-muted-foreground">
      <span>{total} resultado(s) · página {page} de {pages}</span>
      <div className="flex gap-2">
        {page > 1 && (
          <Button asChild variant="outline" size="sm"><Link href={href(page - 1)}><ChevronLeft /> Anterior</Link></Button>
        )}
        {page < pages && (
          <Button asChild variant="outline" size="sm"><Link href={href(page + 1)}>Siguiente <ChevronRight /></Link></Button>
        )}
      </div>
    </div>
  );
}

export const controlClass =
  "h-10 w-full rounded-md border border-input bg-card px-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 disabled:opacity-50 md:text-sm";

/** Filtros por URL: un formulario GET que funciona sin JavaScript. */
export function FilterBar({ children }: { children: React.ReactNode }) {
  return (
    <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
      {children}
      <Button type="submit" variant="outline">Filtrar</Button>
    </form>
  );
}

export function FilterSelect({ name, value, options, label }: {
  name: string; value?: string; label: string; options: { value: string; label: string }[];
}) {
  return (
    <label className="grid gap-1 text-xs text-muted-foreground">
      {label}
      <select name={name} defaultValue={value ?? ""} className={cn(controlClass, "min-w-36 text-foreground")}>
        <option value="">Todos</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function FilterInput({ name, value, label, type = "search", placeholder }: {
  name: string; value?: string; label: string; type?: string; placeholder?: string;
}) {
  return (
    <label className="grid gap-1 text-xs text-muted-foreground">
      {label}
      <input name={name} type={type} defaultValue={value ?? ""} placeholder={placeholder} className={cn(controlClass, "text-foreground")} />
    </label>
  );
}
