"use client";

import { Divider } from "@/components/ui/divider";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  Bot,
  CreditCard,
  HandCoins,
  Home,
  Landmark,
  MoreHorizontal,
  PieChart,
  Receipt,
  RefreshCw,
  Settings,
  ShoppingCart,
  Smartphone,
  TableProperties,
  Target,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const mainTabs = [
  { name: "Dashboard", href: "/", icon: Home },
  { name: "Extrato", href: "/transactions", icon: Receipt },
  { name: "Contas", href: "/accounts", icon: Landmark },
  { name: "Cartões", href: "/credit-cards", icon: CreditCard },
];

const moreItems = [
  { name: "Orçamentos", href: "/budgets", icon: Target },
  { name: "Widget Android", href: "/widget", icon: Smartphone },
  { name: "Power Grid", href: "/power-grid", icon: TableProperties },
  { name: "Planejamento", href: "/planning", icon: TrendingUp },
  { name: "Empréstimos", href: "/loans", icon: HandCoins },
  { name: "Mercado", href: "/market", icon: ShoppingCart },
  { name: "Categorias", href: "/categories", icon: PieChart },
  { name: "Open Finance", href: "/import", icon: RefreshCw },
  { name: "Assistente AI", href: "/assistant", icon: Bot },
];

export function BottomNavigationBar() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  const isMoreActive =
    moreItems.some((item) => pathname.startsWith(item.href)) || pathname.startsWith("/settings");

  return (
    <nav
      aria-label="Navegação inferior"
      className="fixed bottom-0 left-0 w-full h-16 bg-[var(--sidebar)] backdrop-blur-lg border-t border-glass-border shadow-[var(--glass-highlight),0_-12px_32px_-8px_rgba(2,4,10,0.65)] flex items-center justify-around px-2 z-50 md:hidden"
    >
      {mainTabs.map((item) => {
        const isActive = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

        return (
          <Link
            key={item.name}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "relative flex flex-col items-center justify-center w-full h-full gap-1 text-[11px] font-medium transition-colors duration-180 select-none outline-none focus-visible:text-foreground",
              isActive ? "text-primary font-semibold" : "text-text-secondary hover:text-foreground",
            )}
          >
            {isActive && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-px inset-x-4 h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent shadow-[0_0_12px_var(--aurora-lavender)]"
              />
            )}
            <item.icon
              className={cn("size-5 transition-transform duration-180", isActive && "scale-105 text-primary")}
            />
            <span className={cn("truncate max-w-full px-1", isActive && "text-primary")}>{item.name}</span>
          </Link>
        );
      })}

      {/* Botão Mais que abre o Sheet em Elevated Glass com as demais rotas */}
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            aria-label="Mais módulos e configurações"
            className={cn(
              "relative flex flex-col items-center justify-center w-full h-full gap-1 text-[11px] font-medium transition-colors duration-180 select-none cursor-pointer outline-none focus-visible:text-foreground",
              isMoreActive ? "text-primary font-semibold" : "text-text-secondary hover:text-foreground",
            )}
          >
            {isMoreActive && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-px inset-x-4 h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent shadow-[0_0_12px_var(--aurora-lavender)]"
              />
            )}
            <MoreHorizontal
              className={cn("size-5 transition-transform duration-180", isMoreActive && "scale-105 text-primary")}
            />
            <span className={cn(isMoreActive && "text-primary")}>Mais</span>
          </button>
        </SheetTrigger>
        <SheetContent side="bottom" className="p-0 gap-0 rounded-t-3xl z-[100]">
          <SheetHeader className="text-left">
            <SheetTitle>Menu &amp; Ferramentas</SheetTitle>
            <SheetDescription className="sr-only">
              Acesso rápido aos módulos secundários e configurações.
            </SheetDescription>
          </SheetHeader>
          <div className="p-4 flex flex-col gap-1 max-h-[65vh] overflow-y-auto">
            {moreItems.map((item) => {
              const isActive = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setIsOpen(false)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-[color,background-color,border-color] duration-180",
                    isActive
                      ? "bg-primary/14 text-foreground border-glass-border-interactive shadow-[var(--shadow-aurora-glow)]"
                      : "border-transparent text-text-secondary hover:bg-surface-interactive/60 hover:text-foreground",
                  )}
                >
                  <item.icon className={cn("size-[18px] shrink-0", isActive ? "text-primary" : "text-text-secondary")} />
                  <span>{item.name}</span>
                </Link>
              );
            })}
            <Divider variant="subtle" className="my-2" />
            <Link
              href="/settings"
              onClick={() => setIsOpen(false)}
              aria-current={pathname.startsWith("/settings") ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-[color,background-color,border-color] duration-180",
                pathname.startsWith("/settings")
                  ? "bg-primary/14 text-foreground border-glass-border-interactive shadow-[var(--shadow-aurora-glow)]"
                  : "border-transparent text-text-secondary hover:bg-surface-interactive/60 hover:text-foreground",
              )}
            >
              <Settings
                className={cn(
                  "size-[18px] shrink-0",
                  pathname.startsWith("/settings") ? "text-primary" : "text-text-secondary",
                )}
              />
              <span>Configurações / Ajustes</span>
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}
