export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-foreground">
      {/* El degradado va en CSS: un degradado SVG repetido falla si la primera copia está oculta. */}
      <span className="grid size-7 place-items-center rounded-[9px] bg-linear-to-br from-[#2997ff] to-[#0055b3] shadow-xs">
        <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
          <path d="M7 6v12h10" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="15.5" cy="9" r="3" fill="#fff" fillOpacity="0.75" />
        </svg>
      </span>
      LoyaltyHub
    </span>
  );
}
