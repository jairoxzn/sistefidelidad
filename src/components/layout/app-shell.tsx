import Link from "next/link";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/modules/auth/actions";
import { Logo } from "./logo";
import { MobileNav, SidebarNav, type NavItem } from "./nav";

export function AppShell({ items, root, context, userName, userRole, banner, children }: {
  items: NavItem[]; root: string; context: string; userName: string; userRole: string;
  banner?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col gap-5 overflow-y-auto border-r border-black/5 bg-[#fbfbfd] p-4 lg:flex">
        <Link href={root} className="px-2.5 pt-1"><Logo /></Link>
        <SidebarNav items={items} root={root} />
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-black/5 bg-background/75 px-4 backdrop-blur-xl backdrop-saturate-150 sm:px-6">
          <MobileNav items={items} root={root} title={context} />
          <p className="truncate text-[15px] font-semibold tracking-tight">{context}</p>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm font-medium">{userName}</p>
              <p className="text-xs text-muted-foreground">{userRole}</p>
            </div>
            <span className="hidden size-9 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground sm:grid" aria-hidden>
              {userName.trim().charAt(0).toUpperCase()}
            </span>
            <form action={logoutAction}>
              <Button type="submit" variant="secondary" size="sm"><LogOut /> Salir</Button>
            </form>
          </div>
        </header>
        {banner}
        <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
