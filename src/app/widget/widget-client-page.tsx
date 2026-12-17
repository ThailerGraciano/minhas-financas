"use client";

import type { CategoryBudgetHierarchy } from "@/app/actions/budgets";
import { getWidgetFullData } from "@/app/actions/widget";
import { BalanceEvolutionChart, COLOR_FUTURE, COLOR_PAST } from "@/components/balance-evolution-chart";
import { CategoryIcon } from "@/components/category-icon";
import { MonthlyFinancialHealth } from "@/components/monthly-financial-health";
import { TransactionFormDialog } from "@/components/transaction-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Progress } from "@/components/ui/progress";
import { MASKED_CURRENCY, formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import {
  Activity,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  RefreshCw,
  Smartphone,
  Target,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

type WidgetFullData = Awaited<ReturnType<typeof getWidgetFullData>>;
type WidgetView = "budgets" | "health" | "evolution";

const STORAGE_KEY_VIEW = "mf_android_widget_view";
const STORAGE_KEY_PRIVACY = "mf_android_widget_show_balance";
const WIDGET_PREFS_EVENT = "mf-widget-prefs-change";

function isValidView(value: string | null): value is WidgetView {
  return value === "budgets" || value === "health" || value === "evolution";
}

function subscribeWidgetPrefs(listener: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY_VIEW || event.key === STORAGE_KEY_PRIVACY) {
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(WIDGET_PREFS_EVENT, listener);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(WIDGET_PREFS_EVENT, listener);
  };
}

function getStoredPrivacySnapshot(): boolean {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY_PRIVACY);
    return saved !== null ? saved === "true" : true;
  } catch {
    return true;
  }
}

function getServerPrivacySnapshot(): boolean {
  return true;
}

function getStoredViewSnapshot(): WidgetView {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY_VIEW);
    return isValidView(saved) ? saved : "budgets";
  } catch {
    return "budgets";
  }
}

function getServerViewSnapshot(): WidgetView {
  return "budgets";
}

export function WidgetClientPage({ initialData }: { initialData: WidgetFullData }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const [widgetData, setWidgetData] = useState<WidgetFullData>(initialData);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const showBalance = useSyncExternalStore(
    subscribeWidgetPrefs,
    getStoredPrivacySnapshot,
    getServerPrivacySnapshot,
  );
  const storedView = useSyncExternalStore(
    subscribeWidgetPrefs,
    getStoredViewSnapshot,
    getServerViewSnapshot,
  );

  const [onlyBudgeted, setOnlyBudgeted] = useState(false);
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Record<number, boolean>>({});
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const isEmbed = searchParams.get("embed") === "true" || searchParams.get("compact") === "true";

  const paramView = searchParams.get("view");
  const activeView: WidgetView = isValidView(paramView) ? paramView : storedView;

  const expenseTriggerRef = useRef<HTMLButtonElement | null>(null);
  const incomeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const transferTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Suporte a abertura imediata do modal de transação via ?action=new-expense | new-income | new-transfer
  const actionParam = searchParams.get("action");
  useEffect(() => {
    if (!actionParam) return;

    const timer = window.setTimeout(() => {
      if (actionParam === "new-expense") expenseTriggerRef.current?.click();
      else if (actionParam === "new-income") incomeTriggerRef.current?.click();
      else if (actionParam === "new-transfer") transferTriggerRef.current?.click();

      const params = new URLSearchParams(searchParams.toString());
      params.delete("action");
      const nextQuery = params.toString();
      router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
    }, 80);

    return () => window.clearTimeout(timer);
  }, [actionParam, pathname, router, searchParams]);

  const handleSelectView = (nextView: WidgetView) => {
    try {
      window.localStorage.setItem(STORAGE_KEY_VIEW, nextView);
      window.dispatchEvent(new Event(WIDGET_PREFS_EVENT));
    } catch {
      // Ignora falhas de localStorage
    }
    const params = new URLSearchParams(searchParams.toString());
    params.set("view", nextView);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const handleToggleBalance = () => {
    const next = !showBalance;
    try {
      window.localStorage.setItem(STORAGE_KEY_PRIVACY, String(next));
      window.dispatchEvent(new Event(WIDGET_PREFS_EVENT));
    } catch {
      // Ignora falhas de localStorage
    }
  };

  const refreshData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const fresh = await getWidgetFullData(widgetData.month);
      setWidgetData(fresh);
    } catch {
      toast.error("Não foi possível atualizar os dados do widget.");
    } finally {
      setIsRefreshing(false);
    }
  }, [widgetData.month]);

  const displayCurrency = useCallback(
    (value: number) => (showBalance ? formatCurrency(value) : MASKED_CURRENCY),
    [showBalance],
  );

  const copyWidgetLink = async (view: WidgetView) => {
    try {
      const url = `${window.location.origin}/widget?view=${view}`;
      await navigator.clipboard.writeText(url);
      setCopiedUrl(view);
      toast.success("Link do widget copiado!");
      window.setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  };

  // Filtra e ordena categorias para a visão de Orçamentos por Categoria
  const displayedCategories = useMemo(() => {
    const list = widgetData.budgetData.categories.filter((cat) => {
      if (onlyBudgeted) return cat.limit > 0;
      return cat.limit > 0 || cat.consumed > 0;
    });

    return [...list].sort((a, b) => {
      if (a.limit > 0 && b.limit === 0) return -1;
      if (a.limit === 0 && b.limit > 0) return 1;
      if (a.limit > 0 && b.limit > 0) {
        return b.percent - a.percent || b.consumed - a.consumed;
      }
      return b.consumed - a.consumed;
    });
  }, [widgetData.budgetData.categories, onlyBudgeted]);

  const totalBudgetLimit = useMemo(
    () => widgetData.budgetData.categories.reduce((acc, cat) => acc + cat.limit, 0),
    [widgetData.budgetData.categories],
  );

  const totalBudgetConsumed = useMemo(
    () => widgetData.budgetData.categories.reduce((acc, cat) => acc + cat.consumed, 0),
    [widgetData.budgetData.categories],
  );

  const overallBudgetPercent =
    totalBudgetLimit > 0 ? (totalBudgetConsumed / totalBudgetLimit) * 100 : totalBudgetConsumed > 0 ? 100 : 0;

  const toggleExpandCategory = (id: number) => {
    setExpandedCategoryIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div
      className={cn(
        "min-h-dvh bg-background text-foreground flex flex-col gap-3.5 max-w-xl mx-auto select-none",
        isEmbed ? "p-2 sm:p-3" : "p-3 sm:p-5",
      )}
    >
      <h1 className="sr-only">Widget Rápido Minhas Finanças</h1>

      {/* =========================================================
          1. HEADER COMPACTO + ACESSO RÁPIDO A TRANSAÇÃO (1 TOQUE)
         ========================================================= */}
      <Card variant="glass" className="p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Saldo Operacional
              </span>
              <Badge variant="lavender" className="h-5 px-2 text-xs tabular-financial">
                {widgetData.month}
              </Badge>
            </div>
            <div className="text-display-kpi tabular-financial text-foreground truncate mt-1">
              {displayCurrency(widgetData.balancesData.totalBalance)}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <IconButton
              type="button"
              variant="glass"
              size="sm"
              onClick={handleToggleBalance}
              aria-label={showBalance ? "Ocultar valores" : "Mostrar valores"}
              tooltip={showBalance ? "Ocultar valores" : "Mostrar valores"}
            >
              {showBalance ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            </IconButton>

            <IconButton
              type="button"
              variant="glass"
              size="sm"
              onClick={refreshData}
              disabled={isRefreshing}
              aria-label="Atualizar widget"
              tooltip="Atualizar"
            >
              <RefreshCw className={cn("size-4", isRefreshing && "animate-spin text-primary")} />
            </IconButton>

            {/* Guia de Configuração no Android */}
            {!isEmbed && (
              <Dialog>
                <DialogTrigger asChild>
                  <IconButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    aria-label="Como adicionar widget no Android"
                    className="border-primary/30 bg-primary/14 text-primary hover:bg-primary/22"
                  >
                    <Smartphone className="size-4" />
                  </IconButton>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base">
                      <Smartphone className="size-5 text-primary" />
                      Usar como Widget no Android
                    </DialogTitle>
                    <DialogDescription>
                      Configure atalhos de 1 toque e gráficos interativos na tela inicial do seu celular.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="space-y-3.5 text-xs leading-relaxed">
                    <div className="surface-base rounded-2xl p-3.5 space-y-2.5">
                      <p className="font-semibold text-foreground">1. Widget com Gráfico na Tela Inicial</p>
                      <p className="text-text-secondary">
                        Instale um app gratuito de Web Widget na Play Store (ex:{" "}
                        <span className="text-foreground font-medium">Web Widget</span> ou{" "}
                        <span className="text-foreground font-medium">Website Shortcut</span>) e cole um dos links
                        abaixo:
                      </p>
                      <div className="space-y-1.5 pt-1">
                        {(
                          [
                            { id: "budgets", label: "Orçamentos por Categoria" },
                            { id: "health", label: "Saúde Financeira do Mês" },
                            { id: "evolution", label: "Evolução de Saldo" },
                          ] as const
                        ).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/60 p-2.5"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-foreground block truncate">{item.label}</span>
                              <span className="text-xs text-text-muted font-mono block truncate">
                                /widget?view={item.id}
                              </span>
                            </div>
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              onClick={() => void copyWidgetLink(item.id)}
                              className="shrink-0 text-primary border-primary/25 bg-primary/12 hover:bg-primary/20"
                            >
                              {copiedUrl === item.id ? (
                                <>
                                  <Check className="size-3.5 text-income" />
                                  Copiado
                                </>
                              ) : (
                                <>
                                  <Copy className="size-3.5" />
                                  Copiar
                                </>
                              )}
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="surface-base rounded-2xl p-3.5 space-y-1.5">
                      <p className="font-semibold text-foreground">2. Botões Diretos de Nova Transação (PWA)</p>
                      <p className="text-text-secondary">
                        Com o site instalado no Android (
                        <span className="text-foreground font-medium">Adicionar à tela inicial</span> no Chrome),{" "}
                        <strong>segure o dedo sobre o ícone do app</strong> e arraste os atalhos{" "}
                        <span className="text-expense font-semibold">Nova Despesa</span> ou{" "}
                        <span className="text-income font-semibold">Nova Receita</span> direto para a sua tela inicial!
                      </p>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            )}

            {!isEmbed && (
              <IconButton
                variant="glass"
                size="sm"
                asChild
                aria-label="Abrir Dashboard Completo"
                tooltip="Dashboard completo"
              >
                <Link href="/">
                  <ExternalLink className="size-4" />
                </Link>
              </IconButton>
            )}
          </div>
        </div>

        {/* Botões de Acesso Rápido a Transação */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <TransactionFormDialog
            initialTab="expense"
            onSuccess={refreshData}
            trigger={
              <button
                ref={expenseTriggerRef}
                type="button"
                className="flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-3 rounded-2xl bg-expense-soft hover:bg-expense/22 border border-expense-border text-expense font-semibold text-xs active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 cursor-pointer min-w-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
              >
                <ArrowUpRight className="size-4 shrink-0" />
                <span className="truncate">Despesa</span>
              </button>
            }
          />

          <TransactionFormDialog
            initialTab="income"
            onSuccess={refreshData}
            trigger={
              <button
                ref={incomeTriggerRef}
                type="button"
                className="flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-3 rounded-2xl bg-income-soft hover:bg-income/22 border border-income-border text-income font-semibold text-xs active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 cursor-pointer min-w-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
              >
                <ArrowDownLeft className="size-4 shrink-0" />
                <span className="truncate">Receita</span>
              </button>
            }
          />

          <TransactionFormDialog
            initialTab="transfer"
            onSuccess={refreshData}
            trigger={
              <button
                ref={transferTriggerRef}
                type="button"
                className="flex items-center justify-center gap-1.5 py-2.5 px-2 sm:px-3 rounded-2xl bg-info-soft hover:bg-info/22 border border-info-border text-info font-semibold text-xs active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 cursor-pointer min-w-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
              >
                <ArrowLeftRight className="size-4 shrink-0" />
                <span className="truncate">Transferir</span>
              </button>
            }
          />
        </div>
      </Card>

      {/* =========================================================
          2. SELETOR DO GRÁFICO / VISÃO DO WIDGET
         ========================================================= */}
      <div
        role="tablist"
        aria-label="Visões do widget"
        className="surface-base grid grid-cols-3 gap-1 p-1 rounded-2xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "budgets"}
          onClick={() => handleSelectView("budgets")}
          className={cn(
            "flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-medium border transition-[color,background-color,border-color,box-shadow] duration-180 cursor-pointer min-w-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
            activeView === "budgets"
              ? "bg-surface-interactive text-foreground border-glass-border-interactive shadow-[var(--shadow-aurora-glow)]"
              : "border-transparent text-text-secondary hover:text-foreground hover:bg-surface-interactive/50",
          )}
        >
          <Target className={cn("size-3.5 shrink-0", activeView === "budgets" && "text-primary")} />
          <span className="truncate">Orçamentos</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeView === "health"}
          onClick={() => handleSelectView("health")}
          className={cn(
            "flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-medium border transition-[color,background-color,border-color,box-shadow] duration-180 cursor-pointer min-w-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
            activeView === "health"
              ? "bg-surface-interactive text-foreground border-glass-border-interactive shadow-[var(--shadow-aurora-glow)]"
              : "border-transparent text-text-secondary hover:text-foreground hover:bg-surface-interactive/50",
          )}
        >
          <Activity className={cn("size-3.5 shrink-0", activeView === "health" && "text-primary")} />
          <span className="truncate">
            <span className="min-[360px]:hidden">Saúde</span>
            <span className="hidden min-[360px]:inline">Saúde do Mês</span>
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeView === "evolution"}
          onClick={() => handleSelectView("evolution")}
          className={cn(
            "flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-medium border transition-[color,background-color,border-color,box-shadow] duration-180 cursor-pointer min-w-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
            activeView === "evolution"
              ? "bg-surface-interactive text-foreground border-glass-border-interactive shadow-[var(--shadow-aurora-glow)]"
              : "border-transparent text-text-secondary hover:text-foreground hover:bg-surface-interactive/50",
          )}
        >
          <TrendingUp className={cn("size-3.5 shrink-0", activeView === "evolution" && "text-primary")} />
          <span className="truncate">Evolução</span>
        </button>
      </div>

      {/* =========================================================
          3. CONTEÚDO DO GRÁFICO ESCOLHIDO
         ========================================================= */}
      {activeView === "budgets" && (
        <Card variant="glass" className="p-4 space-y-4">
          {/* Cabeçalho e Resumo Geral dos Orçamentos */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex size-8 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary shrink-0">
                <Target className="size-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-foreground truncate">Orçamentos por Categoria</h2>
                <p className="text-xs text-text-secondary truncate">Valores alcançados vs limites do mês</p>
              </div>
            </div>

            <Button
              type="button"
              size="xs"
              variant={onlyBudgeted ? "secondary" : "outline"}
              selected={onlyBudgeted}
              onClick={() => setOnlyBudgeted(!onlyBudgeted)}
              className="rounded-full shrink-0"
            >
              {onlyBudgeted ? "Só orçadas" : "Todas ativas"}
            </Button>
          </div>

          {/* Barra Global do Orçamento */}
          {totalBudgetLimit > 0 && (
            <div className="surface-base rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-text-secondary font-medium">Total Alcançado</span>
                <div className="tabular-financial font-bold">
                  <span
                    className={cn(
                      overallBudgetPercent >= 100
                        ? "text-expense"
                        : overallBudgetPercent >= 80
                          ? "text-warning"
                          : "text-income",
                    )}
                  >
                    {displayCurrency(totalBudgetConsumed)}
                  </span>{" "}
                  <span className="text-text-secondary font-normal">/ {displayCurrency(totalBudgetLimit)}</span>
                </div>
              </div>

              <Progress
                value={Math.min(100, Math.max(0, overallBudgetPercent))}
                variant={
                  overallBudgetPercent >= 100 ? "expense" : overallBudgetPercent >= 80 ? "warning" : "income"
                }
                className="h-2"
              />

              <div className="flex items-center justify-between gap-2 text-xs text-text-secondary tabular-financial">
                <span>{formatPercentage(overallBudgetPercent)} do orçamento total</span>
                <span>
                  {totalBudgetLimit >= totalBudgetConsumed
                    ? `Disponível: ${displayCurrency(totalBudgetLimit - totalBudgetConsumed)}`
                    : `Excedido: ${displayCurrency(totalBudgetConsumed - totalBudgetLimit)}`}
                </span>
              </div>
            </div>
          )}

          {/* Lista de Categorias e Barras de Progresso */}
          {displayedCategories.length === 0 ? (
            <EmptyState
              surface="transparent"
              size="sm"
              icon={<Target className="size-5 text-text-secondary" />}
              title="Nenhum orçamento encontrado"
              description="Nenhum orçamento ou gasto categorizado encontrado neste mês."
              action={
                <Button variant="glass" size="sm" asChild>
                  <Link href="/budgets">
                    Configurar Orçamentos
                    <ExternalLink className="size-3.5" />
                  </Link>
                </Button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {displayedCategories.map((cat) => (
                <CategoryBudgetWidgetCard
                  key={cat.id}
                  category={cat}
                  isExpanded={Boolean(expandedCategoryIds[cat.id])}
                  onToggleExpand={() => toggleExpandCategory(cat.id)}
                  displayCurrency={displayCurrency}
                />
              ))}
            </div>
          )}
        </Card>
      )}

      {activeView === "health" && (
        <MonthlyFinancialHealth
          totalIncome={widgetData.dashboardData.totalIncome}
          totalExpense={widgetData.dashboardData.totalExpense}
          expenseBreakdown={widgetData.dashboardData.expenseBreakdown}
          showBalance={showBalance}
        />
      )}

      {activeView === "evolution" && (
        <Card variant="glass" className="p-4 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary shrink-0">
              <TrendingUp className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">Evolução de Saldo</h2>
              <p className="text-xs text-text-secondary">Histórico de 6 meses e projeção futura</p>
            </div>
          </div>

          <BalanceEvolutionChart data={widgetData.evolutionData} showBalance={showBalance} />

          <div className="flex items-center gap-5 pt-1 px-1">
            <div className="flex items-center gap-2 text-xs text-text-secondary">
              <span className="inline-block w-5 h-1 rounded" style={{ background: COLOR_PAST }} />
              Saldo real
            </div>
            <div className="flex items-center gap-2 text-xs text-text-secondary">
              <svg width="20" height="4" aria-hidden="true">
                <line x1="0" y1="2" x2="20" y2="2" stroke={COLOR_FUTURE} strokeWidth="2" strokeDasharray="5 3" />
              </svg>
              Projeção
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

function CategoryBudgetWidgetCard({
  category,
  isExpanded,
  onToggleExpand,
  displayCurrency,
}: {
  category: CategoryBudgetHierarchy;
  isExpanded: boolean;
  onToggleExpand: () => void;
  displayCurrency: (val: number) => string;
}) {
  const hasLimit = category.limit > 0;
  const percent = hasLimit ? (category.consumed / category.limit) * 100 : category.consumed > 0 ? 100 : 0;
  const remaining = category.limit - category.consumed;
  const hasSubcategories = category.subcategories.some((sub) => sub.limit > 0 || sub.consumed > 0);

  const progressVariant: "info" | "expense" | "warning" | "income" = !hasLimit
    ? "info"
    : percent >= 100
      ? "expense"
      : percent >= 75
        ? "warning"
        : "income";

  const textColor = !hasLimit
    ? "text-info"
    : percent >= 100
      ? "text-expense"
      : percent >= 75
        ? "text-warning"
        : "text-income";

  return (
    <div className="surface-base rounded-2xl p-3 space-y-2.5 transition-[border-color,background-color] duration-180 hover:border-glass-border-interactive">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-8 items-center justify-center rounded-xl border border-border bg-surface-elevated text-primary shrink-0">
            <CategoryIcon name={category.icon} className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-foreground truncate">{category.name}</span>
              {hasLimit && (
                <span className={cn("text-xs font-bold tabular-financial shrink-0", textColor)}>
                  {formatPercentage(percent, 0)}
                </span>
              )}
            </div>
            <div className="text-xs text-text-secondary tabular-financial truncate">
              <span className="font-semibold text-foreground">{displayCurrency(category.consumed)}</span>
              {hasLimit ? (
                <span> de {displayCurrency(category.limit)}</span>
              ) : (
                <span className="text-text-secondary"> (sem teto definido)</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasLimit && (
            <div className="text-right">
              <span className="text-xs text-text-secondary block">
                {remaining >= 0 ? "Resta" : "Excedeu"}
              </span>
              <span
                className={cn(
                  "text-xs font-bold tabular-financial",
                  remaining >= 0 ? "text-income" : "text-expense",
                )}
              >
                {displayCurrency(Math.abs(remaining))}
              </span>
            </div>
          )}

          {hasSubcategories && (
            <IconButton
              type="button"
              variant="ghost"
              size="xs"
              onClick={onToggleExpand}
              aria-label={isExpanded ? "Recolher subcategorias" : "Expandir subcategorias"}
            >
              {isExpanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </IconButton>
          )}
        </div>
      </div>

      {/* Barra de Progresso da Categoria */}
      <Progress value={Math.min(100, Math.max(0, percent))} variant={progressVariant} className="h-1.5" />

      {/* Subcategorias expansíveis */}
      {isExpanded && hasSubcategories && (
        <div className="pt-2.5 mt-1 border-t border-border/60 space-y-2 pl-2">
          {category.subcategories
            .filter((sub) => sub.limit > 0 || sub.consumed > 0)
            .map((sub) => {
              const subHasLimit = sub.limit > 0;
              const subPercent = subHasLimit ? (sub.consumed / sub.limit) * 100 : 100;
              const subVariant: "expense" | "warning" | "income" =
                subPercent >= 100 ? "expense" : subPercent >= 75 ? "warning" : "income";

              return (
                <div key={sub.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-text-secondary truncate">{sub.name}</span>
                    <span className="tabular-financial font-medium text-foreground shrink-0">
                      {displayCurrency(sub.consumed)}
                      {subHasLimit && (
                        <span className="text-text-secondary"> / {displayCurrency(sub.limit)}</span>
                      )}
                    </span>
                  </div>
                  {subHasLimit && (
                    <Progress
                      value={Math.min(100, Math.max(0, subPercent))}
                      variant={subVariant}
                      className="h-1"
                    />
                  )}
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}
