"use client";

import { Button } from "@/components/ui/button";
import { Divider } from "@/components/ui/divider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  Bot,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  HandCoins,
  Home,
  Landmark,
  LogOut,
  PieChart,
  Plus,
  Receipt,
  RefreshCw,
  Settings,
  ShoppingCart,
  Smartphone,
  TableProperties,
  Target,
  TrendingUp,
} from "lucide-react";
import { signOut } from "next-auth/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandLogo } from "./brand-logo";
import { useSidebar } from "./sidebar-provider";
import { useTransactionModal } from "./transaction-modal-provider";

export interface HeaderUserData {
  id?: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface RouteContextInfo {
  title: string;
  subtitle: string;
  breadcrumbs: BreadcrumbItem[];
}

const navItems = [
  { name: "Dashboard", href: "/", icon: Home },
  { name: "Transações", href: "/transactions", icon: Receipt },
  { name: "Contas", href: "/accounts", icon: Landmark },
  { name: "Cartões", href: "/credit-cards", icon: CreditCard },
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

function getInitials(name?: string | null, email?: string | null): string {
  if (name && name.trim().length > 0) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return "MF";
}

function normalizePathname(pathname: string): string {
  if (pathname.startsWith("/design-system/preview")) {
    const stripped = pathname.slice("/design-system/preview".length);
    if (!stripped || stripped === "/" || stripped === "/dashboard") {
      return "/";
    }
    return stripped;
  }
  return pathname;
}

export function getPageInfo(pathname: string): RouteContextInfo {
  const path = normalizePathname(pathname);

  if (path === "/" || path === "") {
    return {
      title: "Dashboard",
      subtitle: "Visão Geral da Competência",
      breadcrumbs: [{ label: "Visão Geral" }],
    };
  }
  if (path === "/planning" || path.startsWith("/planning/")) {
    return {
      title: "Planejamento",
      subtitle: "Gestão e Projeções",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Planejamento" }],
    };
  }
  if (path.startsWith("/transactions")) {
    return {
      title: "Transações",
      subtitle: "Extrato e Lançamentos",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Transações" }],
    };
  }
  if (path.startsWith("/accounts")) {
    return {
      title: "Contas",
      subtitle: "Saldos e Instituições",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Contas" }],
    };
  }
  if (path.startsWith("/credit-cards")) {
    const segments = path.split("/").filter(Boolean);
    if (segments.length >= 3 && segments[2] === "reconcile") {
      return {
        title: "Conciliação IA",
        subtitle: "Conferência de Fatura",
        breadcrumbs: [
          { label: "Início", href: "/" },
          { label: "Cartões", href: "/credit-cards" },
          { label: "Fatura", href: `/credit-cards/${segments[1]}` },
          { label: "Conciliação IA" },
        ],
      };
    }
    if (segments.length >= 2) {
      return {
        title: "Fatura do Cartão",
        subtitle: "Detalhamento e Pagamento",
        breadcrumbs: [
          { label: "Início", href: "/" },
          { label: "Cartões", href: "/credit-cards" },
          { label: "Fatura" },
        ],
      };
    }
    return {
      title: "Cartões",
      subtitle: "Faturas e Limites",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Cartões" }],
    };
  }
  if (path.startsWith("/budgets")) {
    return {
      title: "Orçamentos",
      subtitle: "Orçamento Base Zero",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Orçamentos" }],
    };
  }
  if (path.startsWith("/widget")) {
    return {
      title: "Widget Android",
      subtitle: "Painel Rápido e Atalhos PWA",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Widget Android" }],
    };
  }
  if (path.startsWith("/power-grid")) {
    return {
      title: "Power Grid",
      subtitle: "Matriz Financeira em Lote",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Power Grid" }],
    };
  }
  if (path.startsWith("/loans")) {
    return {
      title: "Empréstimos",
      subtitle: "Gestão de Dívidas",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Empréstimos" }],
    };
  }
  if (path.startsWith("/market")) {
    return {
      title: "Mercado",
      subtitle: "Compras e Cupom Fiscal",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Mercado" }],
    };
  }
  if (path.startsWith("/categories")) {
    return {
      title: "Categorias",
      subtitle: "Organização e Natureza",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Categorias" }],
    };
  }
  if (path.startsWith("/settings")) {
    return {
      title: "Configurações",
      subtitle: "Preferências e Backup",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Configurações" }],
    };
  }
  if (path.startsWith("/open-finance") || path.startsWith("/import")) {
    return {
      title: "Open Finance",
      subtitle: "Integração Bancária Pluggy",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Open Finance" }],
    };
  }
  if (path.startsWith("/assistant")) {
    return {
      title: "Assistente AI",
      subtitle: "Consultor Financeiro Gemini",
      breadcrumbs: [{ label: "Início", href: "/" }, { label: "Assistente AI" }],
    };
  }
  return {
    title: "Finanças",
    subtitle: "Gestão Pessoal",
    breadcrumbs: [{ label: "Início", href: "/" }, { label: "Visão Geral" }],
  };
}

function UserAvatar({ user, size = "sm" }: { user?: HeaderUserData; size?: "sm" | "md" }) {
  const initials = getInitials(user?.name, user?.email);
  const sizeClass = size === "md" ? "size-9" : "size-8";

  if (user?.image) {
    return (
      <Image
        src={user.image}
        alt={user.name || "Avatar"}
        width={size === "md" ? 36 : 32}
        height={size === "md" ? 36 : 32}
        className={cn(
          sizeClass,
          "rounded-full object-cover ring-1 ring-glass-border-elevated shrink-0",
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        sizeClass,
        "rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center text-primary font-semibold text-xs shrink-0",
      )}
    >
      {initials}
    </div>
  );
}

function UserAccountDropdown({ user, align = "end" }: { user?: HeaderUserData; align?: "start" | "end" }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="relative group inline-flex items-center gap-2 rounded-full p-0.5 md:border md:border-glass-border md:bg-[var(--glass-bg)] md:shadow-[var(--glass-highlight)] md:hover:bg-[var(--glass-bg-interactive)] md:hover:border-glass-border-interactive md:transition-[background-color,border-color,box-shadow] md:duration-180 md:p-1 lg:px-2 lg:py-1 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35 cursor-pointer"
          aria-label="Menu do usuário"
        >
          <UserAvatar user={user} size="sm" />
          <span className="hidden lg:inline max-w-[128px] truncate text-xs font-medium text-foreground">
            {user?.name || "Conta"}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none text-foreground">{user?.name || "Usuário"}</p>
            {user?.email && <p className="text-xs leading-none text-text-secondary truncate">{user.email}</p>}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="cursor-pointer">
          <Link href="/widget" className="flex items-center gap-2">
            <Smartphone className="size-4 text-text-secondary" />
            <span>Widget Android</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer">
          <Link href="/settings" className="flex items-center gap-2">
            <Settings className="size-4 text-text-secondary" />
            <span>Configurações</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-expense focus:text-expense focus:bg-expense-soft cursor-pointer flex items-center gap-2"
          onClick={() => signOut({ callbackUrl: "/login" })}
        >
          <LogOut className="size-4" />
          <span>Sair da conta</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DesktopTopbar({ user }: { user?: HeaderUserData }) {
  const pathname = usePathname();
  const pageInfo = getPageInfo(pathname);

  return (
    <header className="hidden md:flex sticky top-0 z-30 h-14 items-center justify-between gap-4 border-b border-glass-border bg-[var(--sidebar)] backdrop-blur-lg px-6 lg:px-8 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0 text-xs">
          {pageInfo.breadcrumbs.map((crumb, index) => {
            const isLast = index === pageInfo.breadcrumbs.length - 1;
            return (
              <div key={crumb.label} className="flex items-center gap-1.5 min-w-0">
                {index > 0 ? <ChevronRight className="size-3.5 text-text-muted shrink-0" aria-hidden="true" /> : null}
                {crumb.href && !isLast ? (
                  <Link
                    href={crumb.href}
                    className="text-text-secondary hover:text-foreground transition-colors whitespace-nowrap"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className={cn(
                      "truncate",
                      isLast ? "font-semibold text-foreground" : "text-text-secondary",
                    )}
                  >
                    {crumb.label}
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        <Divider orientation="vertical" variant="subtle" className="h-4 hidden lg:block" />

        <span className="hidden lg:inline text-xs text-text-secondary truncate">{pageInfo.subtitle}</span>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <Button variant="ghost" size="sm" asChild className="hidden lg:inline-flex">
          <Link href="/widget">
            <Smartphone className="size-3.5 text-aurora-periwinkle" />
            <span>Widget</span>
          </Link>
        </Button>
        <UserAccountDropdown user={user} />
      </div>
    </header>
  );
}

export function Navigation({ user }: { user?: HeaderUserData }) {
  const pathname = usePathname();
  const effectivePathname = normalizePathname(pathname);
  const { isCollapsed, toggle } = useSidebar();
  const { openTransactionModal } = useTransactionModal();
  const pageInfo = getPageInfo(pathname);

  const isSettingsActive = effectivePathname.startsWith("/settings");

  return (
    <>
      {/* Desktop Sidebar (Midnight Aurora Liquid Glass) — rail compacta em tablet (md..lg), expansível em lg+ */}
      <aside
        aria-label="Navegação principal"
        className={cn(
          "hidden md:flex flex-col fixed left-0 top-0 h-screen bg-[var(--sidebar)] backdrop-blur-lg border-r border-glass-border z-40 transition-[width] duration-200 ease-out",
          isCollapsed ? "w-[80px]" : "w-[80px] lg:w-64",
        )}
      >
        <div
          className={cn(
            "h-18 flex items-center shrink-0 border-b border-glass-border/60",
            isCollapsed ? "justify-center px-0" : "justify-center px-0 lg:justify-start lg:px-5",
          )}
        >
          <Link
            href="/"
            aria-label="Ir para o Dashboard"
            className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
          >
            {isCollapsed ? (
              <BrandLogo variant="icon" iconSize={38} />
            ) : (
              <>
                <span className="lg:hidden">
                  <BrandLogo variant="icon" iconSize={38} />
                </span>
                <span className="hidden lg:inline-flex">
                  <BrandLogo variant="horizontal" iconSize={38} />
                </span>
              </>
            )}
          </Link>
        </div>

        {/* Nova Transação Desktop CTA */}
        <div className="px-3 pt-3 pb-2">
          {isCollapsed ? (
            <IconButton
              type="button"
              variant="default"
              size="default"
              aria-label="Nova Transação"
              tooltip="Nova Transação"
              onClick={() => openTransactionModal("expense")}
              className="w-full"
            >
              <Plus className="size-5" />
            </IconButton>
          ) : (
            <>
              <IconButton
                type="button"
                variant="default"
                size="default"
                aria-label="Nova Transação"
                tooltip="Nova Transação"
                onClick={() => openTransactionModal("expense")}
                className="w-full lg:hidden"
              >
                <Plus className="size-5" />
              </IconButton>
              <Button
                type="button"
                variant="default"
                size="default"
                onClick={() => openTransactionModal("expense")}
                className="hidden lg:inline-flex w-full justify-center gap-2 font-semibold"
              >
                <Plus className="size-4" />
                <span className="whitespace-nowrap">Nova Transação</span>
              </Button>
            </>
          )}
        </div>

        <nav
          aria-label="Módulos financeiros"
          className="flex-1 overflow-y-auto scrollbar-hide py-2 flex flex-col gap-1 px-3"
        >
          {navItems.map((item) => {
            const isActive =
              item.href === "/" ? effectivePathname === "/" : effectivePathname.startsWith(item.href);

            const linkContent = (
              <Link
                key={item.name}
                href={item.href}
                aria-label={item.name}
                title={item.name}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "group/nav relative flex items-center rounded-xl px-3 py-2 text-sm font-medium border transition-[color,background-color,border-color,box-shadow] duration-180 overflow-hidden outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                  isCollapsed
                    ? "justify-center px-0 h-10"
                    : "justify-center px-0 h-10 lg:h-auto lg:justify-start lg:px-3 lg:gap-3",
                  isActive
                    ? "bg-primary/14 text-foreground border-glass-border-interactive shadow-[var(--shadow-aurora-glow)]"
                    : "border-transparent text-text-secondary hover:bg-surface-interactive/60 hover:text-foreground",
                )}
              >
                {isActive && !isCollapsed ? (
                  <span
                    aria-hidden="true"
                    className="hidden lg:block absolute left-0 inset-y-2 w-0.5 rounded-r-full bg-primary"
                  />
                ) : null}
                <item.icon
                  className={cn(
                    "size-[18px] shrink-0 transition-colors duration-180",
                    isActive
                      ? "text-primary"
                      : "text-text-secondary group-hover/nav:text-foreground",
                  )}
                />
                {!isCollapsed && (
                  <span className="hidden lg:inline whitespace-nowrap truncate">{item.name}</span>
                )}
              </Link>
            );

            if (isCollapsed) {
              return (
                <Tooltip key={item.name}>
                  <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                  <TooltipContent side="right">{item.name}</TooltipContent>
                </Tooltip>
              );
            }

            return linkContent;
          })}
        </nav>

        <div className="p-3 border-t border-glass-border flex flex-col gap-1.5 shrink-0">
          {!isCollapsed && user && (
            <div className="hidden lg:flex surface-base items-center gap-3 px-3 py-2 rounded-xl mb-1">
              <UserAvatar user={user} size="sm" />
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-semibold text-foreground truncate">{user.name || "Usuário"}</span>
                <span className="text-xs text-text-secondary truncate">{user.email || ""}</span>
              </div>
            </div>
          )}

          {isCollapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href="/settings"
                  aria-label="Configurações"
                  aria-current={isSettingsActive ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-center h-10 rounded-xl border transition-[color,background-color,border-color,box-shadow] duration-180 outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                    isSettingsActive
                      ? "bg-primary/14 text-foreground border-glass-border-interactive shadow-[var(--shadow-aurora-glow)]"
                      : "border-transparent text-text-secondary hover:bg-surface-interactive/60 hover:text-foreground",
                  )}
                >
                  <Settings className={cn("size-[18px] shrink-0", isSettingsActive && "text-primary")} />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">Configurações</TooltipContent>
            </Tooltip>
          ) : (
            <Link
              href="/settings"
              aria-label="Configurações"
              title="Configurações"
              aria-current={isSettingsActive ? "page" : undefined}
              className={cn(
                "flex items-center justify-center px-0 h-10 lg:h-auto lg:justify-start lg:gap-3 lg:px-3 lg:py-2 rounded-xl text-sm font-medium border transition-[color,background-color,border-color,box-shadow] duration-180 overflow-hidden outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                isSettingsActive
                  ? "bg-primary/14 text-foreground border-glass-border-interactive shadow-[var(--shadow-aurora-glow)]"
                  : "border-transparent text-text-secondary hover:bg-surface-interactive/60 hover:text-foreground",
              )}
            >
              <Settings className={cn("size-[18px] shrink-0", isSettingsActive && "text-primary")} />
              <span className="hidden lg:inline whitespace-nowrap">Configurações</span>
            </Link>
          )}

          {isCollapsed ? (
            <IconButton
              type="button"
              variant="ghost"
              size="default"
              onClick={toggle}
              aria-label="Expandir Menu"
              tooltip="Expandir Menu"
              className="hidden lg:inline-flex w-full text-text-secondary hover:text-foreground"
            >
              <ChevronRight className="size-[18px]" />
            </IconButton>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="default"
              onClick={toggle}
              className="hidden lg:inline-flex w-full justify-start gap-3 px-3 text-text-secondary hover:text-foreground"
            >
              <ChevronLeft className="size-[18px] shrink-0" />
              <span className="whitespace-nowrap">Recolher</span>
            </Button>
          )}

          {isCollapsed ? (
            <IconButton
              type="button"
              variant="ghost"
              size="default"
              onClick={() => signOut({ callbackUrl: "/login" })}
              aria-label="Sair da conta"
              tooltip="Sair da conta"
              className="w-full text-text-secondary hover:bg-expense-soft hover:text-expense"
            >
              <LogOut className="size-[18px]" />
            </IconButton>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="default"
              onClick={() => signOut({ callbackUrl: "/login" })}
              aria-label="Sair da conta"
              title="Sair da conta"
              className="w-full justify-center px-0 lg:justify-start lg:gap-3 lg:px-3 text-text-secondary hover:bg-expense-soft hover:text-expense"
            >
              <LogOut className="size-[18px] shrink-0" />
              <span className="hidden lg:inline whitespace-nowrap">Sair</span>
            </Button>
          )}
        </div>
      </aside>

      {/* Mobile Top Header (Midnight Aurora Liquid Glass) */}
      <header className="md:hidden flex h-16 items-center justify-between bg-[var(--sidebar)] backdrop-blur-lg px-4 sticky top-0 z-40 border-b border-glass-border shadow-[var(--glass-highlight)]">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/" aria-label="Dashboard">
            <BrandLogo variant="mobile" iconSize={34} />
          </Link>
          <Divider orientation="vertical" variant="glass" className="h-5" />
          <div className="flex flex-col min-w-0">
            <span className="font-heading font-semibold text-sm leading-tight tracking-tight text-foreground truncate">
              {pageInfo.title}
            </span>
            <span className="text-xs text-text-secondary font-medium truncate">
              {pageInfo.subtitle}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <UserAccountDropdown user={user} />
        </div>
      </header>
    </>
  );
}
