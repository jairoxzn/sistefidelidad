"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, BarChart3, Building2, CreditCard, Gift, History, LayoutDashboard, Menu, Megaphone, Package, ScanLine,
  Settings, SlidersHorizontal, Store, Ticket, UserCog, Users, Wallet,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const ICONS = {
  dashboard: LayoutDashboard, operate: ScanLine, customers: Users, redemptions: Ticket, rewards: Gift,
  program: SlidersHorizontal, campaigns: Megaphone, branches: Store, staff: UserCog, reports: BarChart3,
  movements: History, settings: Settings, subscription: CreditCard, tenants: Building2, plans: Package,
  payments: Wallet, activity: Activity,
};

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };

function Links({ items, root, onNavigate }: { items: NavItem[]; root: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="grid gap-1" aria-label="Principal">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = item.href === root ? pathname === root : pathname.startsWith(item.href);
        return (
          <Link key={item.href} href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors duration-200",
              active ? "bg-accent font-semibold text-accent-foreground" : "text-foreground/75 hover:bg-black/5 hover:text-foreground")}>
            <Icon className={cn("size-[18px]", active ? "text-accent-foreground" : "text-muted-foreground")} aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function SidebarNav(props: { items: NavItem[]; root: string }) {
  return <Links {...props} />;
}

export function MobileNav({ items, root, title }: { items: NavItem[]; root: string; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menú"><Menu /></Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 overflow-y-auto border-black/5 bg-card/90 p-3 backdrop-blur-xl">
        <SheetTitle className="px-2.5 py-2 text-sm">{title}</SheetTitle>
        <Links items={items} root={root} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
