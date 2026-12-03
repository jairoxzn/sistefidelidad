/** Tarjeta digital con la identidad del negocio. */
export function LoyaltyCard({ logoUrl, programName, tradeName, customerName, balance, pointsLabel, tier, qrSvg }: {
  logoUrl: string | null; programName: string; tradeName: string; customerName: string; balance: string;
  pointsLabel: string; tier: string | null; qrSvg: string;
}) {
  return (
    <article className="relative isolate overflow-hidden rounded-3xl bg-primary text-primary-foreground shadow-float" data-testid="loyalty-card">
      {/* Brillo de la tarjeta: va encima del color del negocio y debajo del contenido. */}
      <span className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-br from-white/20 via-transparent to-black/25" aria-hidden />
      <header className="flex items-center gap-3 p-5 pb-3">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- origen definido por el negocio
          <img src={logoUrl} alt={`Logotipo de ${tradeName}`} className="size-11 rounded-xl bg-white object-contain p-1" />
        ) : (
          <span className="grid size-11 place-items-center rounded-xl bg-white text-lg font-semibold text-neutral-900">{tradeName[0]}</span>
        )}
        <div className="min-w-0">
          <p className="truncate font-semibold">{programName}</p>
          <p className="truncate text-sm opacity-80">{tradeName}</p>
        </div>
      </header>
      <div className="flex items-end justify-between gap-3 px-5 pb-4">
        <div className="min-w-0">
          <p className="truncate text-sm opacity-80">{customerName}</p>
          <p className="text-5xl font-semibold tracking-tight tabular-nums">{balance}</p>
          <p className="text-sm opacity-80">{pointsLabel} disponibles{tier && ` · ${tier}`}</p>
        </div>
        <div className="w-28 shrink-0 rounded-2xl bg-white p-1.5 [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label="Código QR de su tarjeta"
          dangerouslySetInnerHTML={{ __html: qrSvg }} />
      </div>
      <div className="h-1.5 bg-brand" />
    </article>
  );
}
