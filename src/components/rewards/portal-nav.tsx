"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, Gift, History, House, User } from "lucide-react";
import { cn } from "cn";

export function PortalNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const items = [
    { href: `/portal/${slug}`, label: "Inicio", icon: House },
    { href: `/portal/${slug}/card`, label: "Tarjeta", icon: CreditCard },
    { href: `/portal/${slug}/rewards`, label: "Premios", icon: Gift },
    { href: `/portal/${slug}/history`, label: "Historial", icon: History },
    { href: `/portal/${slug}/profile`, label: "Perfil", icon: User },
  ];
  return (
    <nav aria-label="Portal" className="fixed inset-x-0 bottom-0 z-20 border-t border-black/5 bg-card/75 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link href={href} aria-current={pathname === href ? "page" : undefined}
              className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] transition-colors", pathname === href ? "font-semibold text-primary" : "text-muted-foreground")}>
              <Icon className="size-[22px]" aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
