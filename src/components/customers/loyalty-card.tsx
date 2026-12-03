import { Check, Gift } from "lucide-react";
import { cn } from "cn";
import { readableOn } from "@/lib/utils/color";
import type { CardView } from "@/modules/portal/card";

/** Tarjeta digital de socio con la identidad del negocio. */
export function LoyaltyCard({ card, logoUrl, coverUrl, tradeName, programName, primaryColor, qrSvg }: {
  card: CardView; logoUrl: string | null; coverUrl: string | null; tradeName: string; programName: string;
  primaryColor: string; qrSvg: string;
}) {
  // El check va sobre blanco: si la marca es clara se usa un tono oscuro para que se vea.
  const stampColor = readableOn(primaryColor) === "#ffffff" ? primaryColor : "#1a1a1b";
  const { stamps } = card;

  return (
    <article className="mx-auto w-full max-w-sm overflow-hidden rounded-3xl bg-primary text-primary-foreground shadow-float" data-testid="loyalty-card">
      <header className="flex items-center gap-3 p-5">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- origen definido por el negocio
          <img src={logoUrl} alt={`Logotipo de ${tradeName}`} className="size-11 shrink-0 rounded-xl bg-white object-contain p-1" />
        ) : (
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-lg font-semibold text-neutral-900" aria-hidden>{tradeName[0]}</span>
        )}
        <div className="min-w-0">
          <p className="truncate text-lg leading-tight font-bold tracking-tight">{tradeName}</p>
          <p className="truncate text-xs opacity-85">{programName}</p>
        </div>
        <div className="ml-auto shrink-0 text-right">
          <p className="text-[11px] font-semibold tracking-wider uppercase opacity-85">{card.counter.label}</p>
          <p className="text-2xl leading-tight font-bold tabular-nums">{card.counter.value}</p>
        </div>
      </header>

      <div className="relative isolate bg-brand px-5 py-4 text-white">
        {coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- origen definido por el negocio
          <img src={coverUrl} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
        )}
        {/* Velo oscuro: el texto blanco se lee sobre cualquier foto o color. */}
        <span className="absolute inset-0 -z-10 bg-black/45" aria-hidden />
        <p className="inline-block rounded-full bg-black/55 px-3 py-1 text-[11px] font-semibold tracking-wide uppercase">{card.headline}</p>

        {stamps && (
          <div className={cn("mt-4 grid justify-items-center gap-2.5", stamps.total > 5 ? "grid-cols-5" : "grid-flow-col auto-cols-fr")}
            role="img" aria-label={`${stamps.done} de ${stamps.total} visitas`}>
            {Array.from({ length: stamps.total }, (_, i) => {
              const done = i < stamps.done;
              const last = i === stamps.total - 1;
              return (
                <span key={i} style={done ? { color: stampColor } : undefined}
                  className={cn("grid aspect-square w-full max-w-12 place-items-center rounded-full border-2",
                    done ? "border-white bg-white" : last ? "border-white bg-black/50" : "border-dashed border-white/75 bg-black/25")}>
                  {done ? <Check className="size-3/5" strokeWidth={3} aria-hidden /> : last && <Gift className="size-1/2" aria-hidden />}
                </span>
              );
            })}
          </div>
        )}

        {!stamps && card.progress !== null && (
          <div className="mt-6 mb-1 h-3 overflow-hidden rounded-full bg-white/30" role="progressbar" aria-label="Avance hacia el premio"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(card.progress)}>
            <div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, card.progress)}%` }} />
          </div>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-5 py-4">
        {card.fields.map((field, i) => (
          <div key={field.label} className={cn("min-w-0", i % 2 === 1 && "text-right")}>
            <dt className="text-[11px] font-semibold tracking-wider uppercase opacity-85">{field.label}</dt>
            <dd className="text-[15px] leading-snug font-semibold break-words">{field.value}</dd>
          </div>
        ))}
      </dl>

      <div className="px-5 pb-5">
        <div className="mx-auto w-44 rounded-2xl bg-white p-2 text-neutral-900">
          <div className="[&_svg]:h-auto [&_svg]:w-full" role="img" aria-label="Código QR de su tarjeta" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <p className="truncate text-center font-mono text-[10px] tracking-widest uppercase">{tradeName} {card.memberNumber}</p>
        </div>
      </div>
    </article>
  );
}
