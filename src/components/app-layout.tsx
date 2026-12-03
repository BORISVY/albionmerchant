import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard, BookOpen, Coins, LineChart, ScrollText, Calculator, Compass, Settings, Shield, Swords, UserRound, Bell, Target, TrendingUp,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useIdentity } from "@/lib/identity";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/catalogo", label: "Catálogo", icon: BookOpen },
  { to: "/precos", label: "Preços", icon: Coins },
  { to: "/historico", label: "Histórico", icon: LineChart },
  { to: "/pedidos", label: "Pedidos", icon: ScrollText },
  { to: "/builds", label: "Builds", icon: Swords },
  { to: "/calculadora", label: "Calculadora", icon: Calculator },
  { to: "/recomendador", label: "Recomendador", icon: Compass },
  { to: "/alertas", label: "Alertas", icon: Bell },
  { to: "/comparativo", label: "Comparativo", icon: Target },
  { to: "/craft", label: "Craft", icon: Calculator },
  { to: "/roi", label: "ROI", icon: TrendingUp },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

export function AppLayout({ children, title, subtitle, actions }: {
  children: ReactNode; title: string; subtitle?: string; actions?: ReactNode;
}) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { name, rename } = useIdentity();
  return (
    <div className="flex min-h-screen">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex items-center gap-3 border-b border-sidebar-border px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-md border border-primary/40 bg-primary/10 shadow-glow">
            <Shield className="h-5 w-5 text-primary" />
          </div>
          <div>
            <div className="font-display text-base font-bold leading-tight text-gold-gradient">Albion Merchant</div>
            <div className="text-[11px] uppercase text-muted-foreground">Painel do mercador</div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV.map(({ to, label, icon: Icon }) => {
            const active = to === "/" ? path === "/" : path.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-glow border border-primary/30"
                    : "border border-transparent text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}
              >
                <Icon className={cn("h-4 w-4", active && "text-primary")} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border px-5 py-4 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2 text-sidebar-foreground">
            <UserRound className="h-3.5 w-3.5 text-primary" />
            <span className="truncate">{name ?? "Sessão sem nome"}</span>
          </div>
          Albion Merchant · Fase 1
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col md:pl-60">
        <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <div>
              <h1 className="text-2xl font-bold text-gold-gradient">{title}</h1>
              {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
            </div>
            {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
            <button
              type="button"
              onClick={rename}
              title="Trocar o nome desta sessão"
              className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              <UserRound className="h-3.5 w-3.5 text-primary" />
              <span className="max-w-[9rem] truncate font-medium text-foreground">{name ?? "Sem nome"}</span>
              <span className="hidden sm:inline">Trocar</span>
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden">
            {NAV.map(({ to, label }) => (
              <Link key={to} to={to} className="rounded-md border border-border px-3 py-1 text-xs whitespace-nowrap [&.active]:border-primary [&.active]:text-primary">
                {label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="flex-1 space-y-6 p-6 animate-fade-up">{children}</main>
      </div>
    </div>
  );
}
