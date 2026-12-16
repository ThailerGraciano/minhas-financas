"use client";

import { getDashboardFullData } from "@/app/actions/dashboard-full";
import { AccountBalancesSummary } from "@/components/account-balances-summary";
import { AccountsCarousel } from "@/components/accounts-carousel";
import { BalanceEvolutionChart, COLOR_FUTURE, COLOR_PAST } from "@/components/balance-evolution-chart";
import { CategoryForecastChart } from "@/components/category-forecast-chart";
import { ExpenseTreemap } from "@/components/charts/ExpenseTreemap";
import { IncomeTreemap } from "@/components/charts/IncomeTreemap";
import { ClientDataLoader } from "@/components/client-data-loader";
import { ConsumptionIntelligenceCard } from "@/components/consumption-intelligence";
import { CreditCardInvoicesList } from "@/components/credit-card-invoices-list";
import { DeferredRender } from "@/components/deferred-render";
import { EmergencyReserveCard } from "@/components/emergency-reserve-card";
import { ExpenseTypeComparison } from "@/components/expense-type-comparison";
import { ExpensesForecastChart } from "@/components/expenses-forecast-chart";
import { GoalsStashBlock } from "@/components/goals-stash-block";
import { InstallmentsStackedChart } from "@/components/installments-stacked-chart";
import { MonthlyBalanceGrid } from "@/components/monthly-balance-grid";
import { MonthlyFinancialHealth } from "@/components/monthly-financial-health";
import { OpenInvoiceXrayChart } from "@/components/open-invoice-xray-chart";
import { PaymentMethodComparison } from "@/components/payment-method-comparison";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Divider } from "@/components/ui/divider";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import {
  DASHBOARD_WIDGETS_META,
  getDashboardLayoutClientSnapshot,
  getDashboardLayoutServerSnapshot,
  isDefaultDashboardLayout,
  moveArrayItem,
  reorderWidgetsById,
  subscribeDashboardLayout,
  writeDashboardLayoutToStorage,
  type DashboardLayoutState,
  type DashboardWidgetConfig,
  type DashboardWidgetId,
  type WidgetColSpan,
} from "@/lib/dashboard-layout";
import { cn } from "@/lib/utils";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  CreditCard as CreditCardIcon,
  Eye,
  EyeOff,
  Grid3X3,
  GripHorizontal,
  Landmark,
  Layers,
  LayoutGrid,
  RotateCcw,
  Target,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { memo, useCallback, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";

type DashboardFullData = Awaited<ReturnType<typeof getDashboardFullData>>;

const COL_SPAN_CLASSES: Record<WidgetColSpan, string> = {
  2: "lg:col-span-2",
  3: "lg:col-span-3",
  4: "lg:col-span-4",
  6: "lg:col-span-6",
};

const COL_SPAN_LABELS: Array<{ span: WidgetColSpan; label: string }> = [
  { span: 2, label: "1/3" },
  { span: 3, label: "1/2" },
  { span: 4, label: "2/3" },
  { span: 6, label: "100%" },
];

const dashboardCollisionStrategy: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  if (pointerHits.length > 0) {
    return pointerHits;
  }
  return closestCenter(args);
};

interface DashboardSectionCardProps {
  icon: ReactNode;
  iconWrapClassName?: string;
  title: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
}

function DashboardSectionCard({
  icon,
  iconWrapClassName = "border-primary/25 bg-primary/12 text-primary",
  title,
  description,
  action,
  children,
}: DashboardSectionCardProps) {
  return (
    <Card variant="glass" className="h-full w-full min-w-0 justify-between gap-5 p-5 sm:p-6">
      <CardHeader className="p-0 gap-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            <div
              className={cn(
                "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border sm:mt-0",
                iconWrapClassName,
              )}
            >
              {icon}
            </div>
            <div className="min-w-0">
              <h2 className="text-section-title text-foreground">{title}</h2>
              <p className="mt-0.5 text-xs text-text-secondary">{description}</p>
            </div>
          </div>
          {action}
        </div>
      </CardHeader>
      <CardContent className="flex-1 p-0">{children}</CardContent>
    </Card>
  );
}

interface SortableDashboardWidgetProps {
  config: DashboardWidgetConfig;
  index: number;
  totalVisible: number;
  isEditMode: boolean;
  isDraggingAny: boolean;
  onMoveByOffset: (id: DashboardWidgetId, offset: -1 | 1) => void;
  onChangeColSpan: (id: DashboardWidgetId, span: WidgetColSpan) => void;
  onToggleVisible: (id: DashboardWidgetId) => void;
  children: ReactNode;
}

const SortableDashboardWidget = memo(function SortableDashboardWidget({
  config,
  index,
  totalVisible,
  isEditMode,
  isDraggingAny,
  onMoveByOffset,
  onChangeColSpan,
  onToggleVisible,
  children,
}: SortableDashboardWidgetProps) {
  const {
    attributes,
    listeners,
    setNodeRef: setDraggableRef,
    isDragging,
  } = useDraggable({
    id: config.id,
  });

  const { setNodeRef: setDroppableRef, isOver } = useDroppable({
    id: config.id,
  });

  const meta = useMemo(
    () => DASHBOARD_WIDGETS_META.find((m) => m.id === config.id) ?? DASHBOARD_WIDGETS_META[0],
    [config.id],
  );

  const handleAttributes = {
    tabIndex: attributes.tabIndex,
    "aria-disabled": attributes["aria-disabled"],
    "aria-pressed": attributes["aria-pressed"],
    "aria-roledescription": attributes["aria-roledescription"],
    "aria-describedby": attributes["aria-describedby"],
  };

  return (
    <div
      ref={(node) => {
        setDraggableRef(node);
        setDroppableRef(node);
      }}
      className={cn(
        "dashboard-widget-cell group/widget relative col-span-1 flex flex-col min-w-0 transition-[opacity,transform] duration-150",
        COL_SPAN_CLASSES[config.colSpan],
        isEditMode && "rounded-3xl border border-dashed border-primary/40 bg-primary/5 p-2.5 sm:p-3",
        isDragging && "opacity-30 scale-[0.98]",
        isOver && !isDragging && "rounded-3xl ring-2 ring-primary/75 bg-primary/10 shadow-[var(--shadow-aurora-glow)]",
      )}
    >
      {isEditMode ? (
        <div className="surface-glass-elevated mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2">
          <button
            type="button"
            {...handleAttributes}
            {...listeners}
            aria-label={`Arrastar ${meta.title}. Use as setas para reordenar pelo teclado`}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
                e.preventDefault();
                onMoveByOffset(config.id, -1);
              } else if (e.key === "ArrowDown" || e.key === "ArrowRight") {
                e.preventDefault();
                onMoveByOffset(config.id, 1);
              }
            }}
            className={cn(
              "drag-handle surface-base flex items-center gap-2 rounded-xl px-2.5 py-1 text-xs font-semibold text-foreground hover:border-glass-border-interactive hover:text-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
              isDragging && "dragging",
            )}
          >
            <GripHorizontal className="size-4 shrink-0 text-primary" />
            <span className="rounded-md bg-primary/15 px-1.5 py-0.5 font-mono text-xs text-primary">
              #{index + 1}
            </span>
            <span className="max-w-[160px] truncate sm:max-w-[240px]">{meta.title}</span>
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {/* Seletor de largura em telas grandes (Desktop) */}
            <div
              className="hidden lg:flex items-center rounded-xl border border-border bg-background/80 p-0.5"
              title="Largura do bloco no desktop"
            >
              {COL_SPAN_LABELS.map((item) => (
                <button
                  key={item.span}
                  type="button"
                  onClick={() => onChangeColSpan(config.id, item.span)}
                  className={cn(
                    "cursor-pointer rounded-lg px-2 py-0.5 text-xs font-semibold transition-colors",
                    config.colSpan === item.span
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-text-secondary hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Botões de subir/descer */}
            <div className="flex items-center gap-1">
              <IconButton
                type="button"
                size="xs"
                variant="outline"
                disabled={index === 0}
                onClick={() => onMoveByOffset(config.id, -1)}
                tooltip="Mover para posição anterior"
                aria-label={`Mover ${meta.title} para posição anterior`}
              >
                <ArrowUp className="size-3.5" />
              </IconButton>
              <IconButton
                type="button"
                size="xs"
                variant="outline"
                disabled={index === totalVisible - 1}
                onClick={() => onMoveByOffset(config.id, 1)}
                tooltip="Mover para próxima posição"
                aria-label={`Mover ${meta.title} para próxima posição`}
              >
                <ArrowDown className="size-3.5" />
              </IconButton>
            </div>

            {/* Ocultar bloco */}
            <IconButton
              type="button"
              size="xs"
              variant="outline"
              onClick={() => onToggleVisible(config.id)}
              tooltip="Ocultar bloco do dashboard"
              aria-label={`Ocultar ${meta.title}`}
              className="hover:border-expense-border hover:bg-expense-soft hover:text-expense"
            >
              <EyeOff className="size-3.5" />
            </IconButton>
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "absolute -top-3.5 left-1/2 z-20 -translate-x-1/2 transition-opacity duration-150",
            isDraggingAny
              ? "pointer-events-none opacity-0"
              : "opacity-0 group-hover/widget:opacity-100 focus-within:opacity-100",
          )}
        >
          <button
            type="button"
            {...handleAttributes}
            {...listeners}
            aria-label={`Arrastar ${meta.title}. Use as setas para reordenar pelo teclado`}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
                e.preventDefault();
                onMoveByOffset(config.id, -1);
              } else if (e.key === "ArrowDown" || e.key === "ArrowRight") {
                e.preventDefault();
                onMoveByOffset(config.id, 1);
              }
            }}
            title={`Arraste para mover "${meta.title}" ou use as setas do teclado`}
            className={cn(
              "drag-handle surface-glass-elevated flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-text-secondary hover:border-glass-border-interactive hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
              isDragging && "dragging",
            )}
          >
            <GripHorizontal className="size-3.5 text-primary" />
            <span>Arrastar</span>
          </button>
        </div>
      )}

      {isOver && !isDragging && (
        <div className="pointer-events-none absolute inset-x-0 top-4 z-30 flex justify-center">
          <Badge variant="default" className="h-7 px-3.5 text-xs font-semibold shadow-[var(--shadow-elevation-2)]">
            Soltar &quot;{meta.title}&quot; aqui
          </Badge>
        </div>
      )}

      <div className="flex h-full min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
});

interface DashboardWidgetContentProps {
  widgetId: DashboardWidgetId;
  dashboard: DashboardFullData;
  selectedMonth: string;
  dateMode: "due_date" | "launch_date";
  showBalance: boolean;
  onToggleShowBalance: () => void;
}

const DashboardWidgetContent = memo(function DashboardWidgetContent({
  widgetId,
  dashboard,
  selectedMonth,
  dateMode,
  showBalance,
  onToggleShowBalance,
}: DashboardWidgetContentProps): ReactNode {
  const carouselAccounts = useMemo(() => {
    const operationalAccounts = dashboard.data.accounts.filter((a) => {
      const lower = a.name.toLowerCase();
      return (
        a.type !== "stash" &&
        !lower.includes("reserva") &&
        !lower.includes("carro") &&
        !lower.includes("casa") &&
        !lower.includes("viagem") &&
        !lower.includes("meta")
      );
    });
    return operationalAccounts.length > 0 ? operationalAccounts : dashboard.data.accounts;
  }, [dashboard.data.accounts]);

  const hasCarouselAccounts = carouselAccounts.length > 0;
  const hasStashAccounts = Boolean(dashboard.data.stashAccounts && dashboard.data.stashAccounts.length > 0);

  switch (widgetId) {
    case "consumption-intelligence":
      return (
        <ConsumptionIntelligenceCard
          initialData={dashboard.consumptionIntelligence}
          selectedMonth={selectedMonth}
          showBalance={showBalance}
        />
      );

    case "health-summary":
      return (
        <MonthlyFinancialHealth
          totalIncome={dashboard.data.totalIncome}
          totalExpense={dashboard.data.totalExpense}
          expenseBreakdown={dashboard.data.expenseBreakdown}
          showBalance={showBalance}
        />
      );

    case "balance-summary":
      return (
        <AccountBalancesSummary
          totalBalance={dashboard.balancesData.totalBalance}
          balancesByType={dashboard.balancesData.balancesByType}
          showBalance={showBalance}
          onToggleShowBalance={onToggleShowBalance}
        />
      );

    case "emergency-reserve":
      return <EmergencyReserveCard reserveData={dashboard.data.reserveData} showBalance={showBalance} />;

    case "monthly-totals":
      return (
        <MonthlyBalanceGrid
          totalIncome={dashboard.data.totalIncome}
          totalExpense={dashboard.data.totalExpense}
          selectedMonth={selectedMonth}
          dateMode={dateMode}
          showBalance={showBalance}
        />
      );

    case "accounts-carousel":
      if (!hasCarouselAccounts) {
        return (
          <Card variant="glass" className="p-5 sm:p-6">
            <EmptyState
              surface="transparent"
              size="sm"
              icon={<Landmark className="size-5 text-text-secondary" />}
              title="Nenhuma conta operacional"
              description="Nenhuma conta operacional cadastrada no momento."
              className="min-h-[120px]"
            />
          </Card>
        );
      }
      return (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3 px-0.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <h2 className="text-section-title text-foreground truncate">Minhas Contas & Caixas</h2>
              <Badge variant="outline" className="tabular-financial hidden sm:inline-flex">
                {carouselAccounts.length} {carouselAccounts.length === 1 ? "conta" : "contas"}
              </Badge>
            </div>
            <Button asChild variant="ghost" size="xs" className="text-primary hover:text-primary shrink-0">
              <Link href="/accounts">
                <span>Ver todas</span>
                <ChevronRight className="size-3.5" />
              </Link>
            </Button>
          </div>
          <AccountsCarousel accounts={carouselAccounts} showBalance={showBalance} />
        </section>
      );

    case "balance-evolution":
      return (
        <DashboardSectionCard
          icon={<TrendingUp className="size-4" />}
          title="Evolução de Saldo"
          description="Histórico dos últimos 6 meses e projeção para os próximos 6"
        >
          <BalanceEvolutionChart data={dashboard.evolutionData} showBalance={showBalance} />
          <div className="mt-4 flex flex-wrap items-center gap-6 px-1 text-xs text-text-secondary">
            <div className="flex items-center gap-2">
              <span className="inline-block h-1 w-6 rounded-full" style={{ background: COLOR_PAST }} />
              <span>Saldo real</span>
            </div>
            <div className="flex items-center gap-2">
              <svg width="24" height="4" aria-hidden="true">
                <line
                  x1="0"
                  y1="2"
                  x2="24"
                  y2="2"
                  stroke={COLOR_FUTURE}
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              </svg>
              <span>Projeção</span>
            </div>
          </div>
        </DashboardSectionCard>
      );

    case "expense-composition":
      return (
        <ExpenseTypeComparison
          data={dashboard.forecastData}
          selectedMonth={selectedMonth}
          showBalance={showBalance}
        />
      );

    case "payment-method-comparison":
      return (
        <PaymentMethodComparison
          data={dashboard.forecastData}
          selectedMonth={selectedMonth}
          showBalance={showBalance}
        />
      );

    case "expenses-forecast":
      return (
        <DashboardSectionCard
          icon={<TrendingUp className="size-4" />}
          iconWrapClassName="border-warning-border bg-warning-soft text-warning"
          title="Previsão de Gastos"
          description="Projeção de despesas variáveis, fixas e parceladas para os próximos 6 meses"
        >
          <ExpensesForecastChart data={dashboard.forecastData} showBalance={showBalance} />
        </DashboardSectionCard>
      );

    case "expense-treemap":
      return (
        <DashboardSectionCard
          icon={<Grid3X3 className="size-4" />}
          iconWrapClassName="border-expense-border bg-expense-soft text-expense"
          title="Mapeamento de Despesas"
          description="Distribuição proporcional de gastos por categoria neste mês"
        >
          <ExpenseTreemap data={dashboard.treemapData} showBalance={showBalance} />
        </DashboardSectionCard>
      );

    case "income-treemap":
      return (
        <DashboardSectionCard
          icon={<Grid3X3 className="size-4" />}
          iconWrapClassName="border-income-border bg-income-soft text-income"
          title="Mapeamento de Receitas"
          description="Distribuição proporcional de receitas por categoria neste mês"
        >
          <IncomeTreemap data={dashboard.incomeTreemapData} showBalance={showBalance} />
        </DashboardSectionCard>
      );

    case "open-invoice-xray":
      return (
        <DashboardSectionCard
          icon={<CreditCardIcon className="size-4" />}
          title="Raio-X da Fatura em Aberto"
          description="Controle os gastos da fatura atual (próxima competência) por categoria e orçamento"
        >
          <OpenInvoiceXrayChart data={dashboard.openInvoicesAnalysis} showBalance={showBalance} />
        </DashboardSectionCard>
      );

    case "open-invoices":
      return (
        <DashboardSectionCard
          icon={<CreditCardIcon className="size-4" />}
          iconWrapClassName="border-info-border bg-info-soft text-info"
          title="Faturas Abertas"
          description="Acompanhe os gastos e limites dos seus cartões de crédito neste mês"
        >
          <CreditCardInvoicesList invoices={dashboard.data.cardInvoices} showBalance={showBalance} />
        </DashboardSectionCard>
      );

    case "installments-projection":
      return (
        <DashboardSectionCard
          icon={<Layers className="size-4" />}
          iconWrapClassName="border-info-border bg-info-soft text-info"
          title="Projeção de Parcelamentos"
          description="Acúmulo de faturas com compras parceladas e momentos de alívio"
        >
          <InstallmentsStackedChart
            data={dashboard.installmentsData.data}
            keys={dashboard.installmentsData.keys}
            showBalance={showBalance}
          />
        </DashboardSectionCard>
      );

    case "goals-stash":
      if (!hasStashAccounts) {
        return (
          <Card variant="glass" className="p-5 sm:p-6">
            <EmptyState
              surface="transparent"
              size="sm"
              icon={<Target className="size-5 text-primary" />}
              title="Nenhuma caixinha ou meta cadastrada"
              description="Este bloco fica oculto automaticamente fora do modo Organizar."
              className="min-h-[120px]"
            />
          </Card>
        );
      }
      return <GoalsStashBlock stashAccounts={dashboard.data.stashAccounts} showBalance={showBalance} />;

    case "category-forecast":
      return (
        <DashboardSectionCard
          icon={<Grid3X3 className="size-4" />}
          title="Previsão por Categoria"
          description="Projeção de despesas categorizadas para os próximos 6 meses (clique na legenda para filtrar)"
        >
          <CategoryForecastChart
            data={dashboard.categoryForecastData.data}
            keys={dashboard.categoryForecastData.keys}
            showBalance={showBalance}
          />
        </DashboardSectionCard>
      );
  }
});

export function DashboardClientPage({
  closingDay,
  initialData,
}: {
  closingDay: number;
  initialData: DashboardFullData;
}) {
  const [dateMode, setDateMode] = useState<"due_date" | "launch_date">("due_date");
  const [showBalance, setShowBalance] = useState(true);
  const handleToggleShowBalance = useCallback(() => setShowBalance((prev) => !prev), []);
  const [isEditMode, setIsEditMode] = useState(false);
  const layout = useSyncExternalStore(
    subscribeDashboardLayout,
    getDashboardLayoutClientSnapshot,
    getDashboardLayoutServerSnapshot,
  );
  const [activeDragId, setActiveDragId] = useState<DashboardWidgetId | null>(null);

  const persistLayout = useCallback((updater: (prev: DashboardLayoutState) => DashboardLayoutState) => {
    const current = getDashboardLayoutClientSnapshot();
    const next = updater(current);
    writeDashboardLayoutToStorage(next);
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 180,
        tolerance: 6,
      },
    }),
  );

  const isCustomLayout = useMemo(() => !isDefaultDashboardLayout(layout), [layout]);

  const handleResetLayout = useCallback(() => {
    writeDashboardLayoutToStorage(null);
    toast.success("Layout do dashboard restaurado para o padrão.");
  }, []);

  const handleMoveWidgetByOffset = useCallback(
    (id: DashboardWidgetId, offset: -1 | 1) => {
      persistLayout((prev) => {
        const visibleIds = prev.widgets.filter((w) => w.visible).map((w) => w.id);
        const visiblePos = visibleIds.indexOf(id);
        const targetVisiblePos = visiblePos + offset;
        if (visiblePos < 0 || targetVisiblePos < 0 || targetVisiblePos >= visibleIds.length) {
          return prev;
        }
        const targetId = visibleIds[targetVisiblePos];
        return {
          ...prev,
          widgets: reorderWidgetsById(prev.widgets, id, targetId),
        };
      });
    },
    [persistLayout],
  );

  const handleChangeColSpan = useCallback(
    (id: DashboardWidgetId, colSpan: WidgetColSpan) => {
      persistLayout((prev) => ({
        ...prev,
        widgets: prev.widgets.map((w) => (w.id === id ? { ...w, colSpan } : w)),
      }));
    },
    [persistLayout],
  );

  const handleToggleWidgetVisible = useCallback(
    (id: DashboardWidgetId) => {
      persistLayout((prev) => {
        const current = prev.widgets.find((w) => w.id === id);
        if (!current) return prev;
        const visibleCount = prev.widgets.filter((w) => w.visible).length;
        if (current.visible && visibleCount <= 1) {
          toast.error("Mantenha pelo menos um componente visível no dashboard.");
          return prev;
        }
        const meta = DASHBOARD_WIDGETS_META.find((m) => m.id === id);
        const nextVisible = !current.visible;
        if (meta) {
          toast.info(
            nextVisible
              ? `"${meta.title}" exibido novamente no dashboard.`
              : `"${meta.title}" ocultado. Você pode reativá-lo no painel Organizar.`,
          );
        }
        return {
          ...prev,
          widgets: prev.widgets.map((w) => (w.id === id ? { ...w, visible: nextVisible } : w)),
        };
      });
    },
    [persistLayout],
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveDragId(String(event.active.id) as DashboardWidgetId);
  }, []);

  const handleDragCancel = useCallback(() => {
    setActiveDragId(null);
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const draggedId = String(event.active.id) as DashboardWidgetId;
      setActiveDragId(null);

      if (!event.over) return;
      const overId = String(event.over.id) as DashboardWidgetId;
      if (draggedId === overId) return;

      persistLayout((prev) => {
        const fromIndex = prev.widgets.findIndex((w) => w.id === draggedId);
        const toIndex = prev.widgets.findIndex((w) => w.id === overId);
        if (fromIndex < 0 || toIndex < 0) return prev;
        return {
          ...prev,
          widgets: moveArrayItem(prev.widgets, fromIndex, toIndex),
        };
      });

      const draggedMeta = DASHBOARD_WIDGETS_META.find((m) => m.id === draggedId);
      if (draggedMeta) {
        toast.success(`"${draggedMeta.title}" reposicionado e salvo.`);
      }
    },
    [persistLayout],
  );

  const activeDragMeta = useMemo(
    () => (activeDragId ? (DASHBOARD_WIDGETS_META.find((m) => m.id === activeDragId) ?? null) : null),
    [activeDragId],
  );

  const activeDragConfig = useMemo(
    () => (activeDragId ? (layout.widgets.find((w) => w.id === activeDragId) ?? null) : null),
    [activeDragId, layout.widgets],
  );

  const fetchAction = useCallback((month: string) => getDashboardFullData(month, dateMode), [dateMode]);

  return (
    <ClientDataLoader
      closingDay={closingDay}
      initialData={initialData}
      fetchAction={fetchAction}
      headerContent={
        <div className="space-y-0.5">
          <h1 className="text-page-title text-foreground">Dashboard</h1>
          <p className="text-subtitle">Visão geral da competência e inteligência financeira</p>
        </div>
      }
      headerActions={
        <>
          <div
            role="group"
            aria-label="Modo de data"
            className="surface-glass relative order-3 lg:order-2 grid w-full grid-cols-2 items-center overflow-hidden rounded-full p-1 lg:inline-flex lg:w-auto h-10"
          >
            <div className="glass-rim-top" aria-hidden="true" />
            <button
              type="button"
              aria-pressed={dateMode === "due_date"}
              onClick={() => setDateMode("due_date")}
              className={cn(
                "inline-flex h-8 min-w-0 cursor-pointer items-center justify-center rounded-full border px-2.5 xl:px-3 text-xs font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                dateMode === "due_date"
                  ? "border-primary/35 bg-primary/18 text-foreground shadow-[inset_0_1px_0_rgba(241,242,247,0.12)]"
                  : "border-transparent text-text-secondary hover:text-foreground",
              )}
            >
              <span className="truncate">Vencimento (Caixa)</span>
            </button>
            <button
              type="button"
              aria-pressed={dateMode === "launch_date"}
              onClick={() => setDateMode("launch_date")}
              className={cn(
                "inline-flex h-8 min-w-0 cursor-pointer items-center justify-center rounded-full border px-2.5 xl:px-3 text-xs font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                dateMode === "launch_date"
                  ? "border-primary/35 bg-primary/18 text-foreground shadow-[inset_0_1px_0_rgba(241,242,247,0.12)]"
                  : "border-transparent text-text-secondary hover:text-foreground",
              )}
            >
              <span className="truncate">Lançamento (Consumo)</span>
            </button>
          </div>

          <Divider orientation="vertical" variant="glass" className="hidden xl:block xl:order-3 h-5 shrink-0" />

          <Button
            type="button"
            variant={isEditMode ? "default" : "glass"}
            selected={isEditMode}
            aria-pressed={isEditMode}
            aria-label={isEditMode ? "Concluir organização do dashboard" : "Organizar componentes do dashboard"}
            onClick={() => setIsEditMode((prev) => !prev)}
            className="order-2 lg:order-4 h-10 shrink-0 rounded-full px-3.5 xl:px-4 text-xs font-semibold whitespace-nowrap"
            title="Arrastar, redimensionar e organizar os gráficos e componentes do Dashboard"
          >
            {isEditMode ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden min-[350px]:inline">Concluir</span>
              </>
            ) : (
              <>
                <LayoutGrid className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span className="hidden min-[350px]:inline">Organizar</span>
                {isCustomLayout && (
                  <span
                    className="inline-block size-1.5 shrink-0 rounded-full bg-primary"
                    title="Layout personalizado ativo"
                  />
                )}
              </>
            )}
          </Button>
        </>
      }
    >
      {(dashboard, selectedMonth) => {
        // Separação de contas operacionais vs caixinhas para não duplicar no AccountsCarousel
        const operationalAccounts = dashboard.data.accounts.filter((a) => {
          const lower = a.name.toLowerCase();
          return (
            a.type !== "stash" &&
            !lower.includes("reserva") &&
            !lower.includes("carro") &&
            !lower.includes("casa") &&
            !lower.includes("viagem") &&
            !lower.includes("meta")
          );
        });

        const carouselAccounts = operationalAccounts.length > 0 ? operationalAccounts : dashboard.data.accounts;
        const hasStashAccounts = Boolean(dashboard.data.stashAccounts && dashboard.data.stashAccounts.length > 0);
        const hasCarouselAccounts = Boolean(carouselAccounts && carouselAccounts.length > 0);

        const visibleWidgets = layout.widgets.filter((w) => {
          if (!w.visible) return false;
          if (!isEditMode && w.id === "accounts-carousel" && !hasCarouselAccounts) return false;
          if (!isEditMode && w.id === "goals-stash" && !hasStashAccounts) return false;
          return true;
        });

        const hiddenCount = layout.widgets.filter((w) => !w.visible).length;

        return (
          <div className="space-y-5 sm:space-y-6">
            {/* Painel de Personalização do Layout (Modo Organizar) */}
            {isEditMode && (
              <Card
                variant="elevated"
                className="border-primary/35 p-4 sm:p-5 gap-4 animate-in fade-in-50 duration-200"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-primary/30 bg-primary/15 text-primary">
                      <LayoutGrid className="size-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-section-title text-foreground">Personalizar Layout do Dashboard</h2>
                        <Badge variant="lavender">Salvo automaticamente no navegador</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-text-secondary">
                        Arraste qualquer gráfico ou cartão pela alça superior para mudar a posição, ajuste a largura no
                        desktop (1/3, 1/2, 2/3, 100%) ou escolha quais blocos exibir.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleResetLayout}
                      disabled={!isCustomLayout}
                    >
                      <RotateCcw className="size-3.5" />
                      <span>Restaurar padrão</span>
                    </Button>
                    <Button type="button" variant="default" size="sm" onClick={() => setIsEditMode(false)}>
                      <Check className="size-3.5" />
                      <span>Concluir</span>
                    </Button>
                  </div>
                </div>

                {/* Lista rápida de visibilidade de todos os componentes */}
                <div className="space-y-2 border-t border-border/60 pt-3">
                  <div className="flex items-center justify-between text-xs text-text-secondary">
                    <span className="tabular-financial">
                      Componentes do Dashboard ({layout.widgets.length - hiddenCount} visíveis
                      {hiddenCount > 0 ? `, ${hiddenCount} oculto(s)` : ""})
                    </span>
                    <span className="text-text-muted">Clique para mostrar ou ocultar</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {layout.widgets.map((w, idx) => {
                      const meta = DASHBOARD_WIDGETS_META.find((m) => m.id === w.id);
                      if (!meta) return null;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => handleToggleWidgetVisible(w.id)}
                          className={cn(
                            "flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                            w.visible
                              ? "border-primary/35 bg-primary/12 text-foreground hover:bg-primary/20"
                              : "surface-base text-text-muted opacity-65 hover:opacity-100",
                          )}
                        >
                          {w.visible ? (
                            <Eye className="size-3.5 shrink-0 text-primary" />
                          ) : (
                            <EyeOff className="size-3.5 shrink-0 text-text-muted" />
                          )}
                          <span className="font-mono text-xs text-text-secondary">#{idx + 1}</span>
                          <span>{meta.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Card>
            )}

            <DndContext
              id="dashboard-dnd-context"
              sensors={sensors}
              collisionDetection={dashboardCollisionStrategy}
              onDragStart={handleDragStart}
              onDragCancel={handleDragCancel}
              onDragEnd={handleDragEnd}
            >
              <div className="grid grid-cols-1 lg:grid-cols-6 gap-5 sm:gap-6 items-stretch">
                {visibleWidgets.map((widgetConfig, idx) => (
                  <SortableDashboardWidget
                    key={widgetConfig.id}
                    config={widgetConfig}
                    index={idx}
                    totalVisible={visibleWidgets.length}
                    isEditMode={isEditMode}
                    isDraggingAny={activeDragId !== null}
                    onMoveByOffset={handleMoveWidgetByOffset}
                    onChangeColSpan={handleChangeColSpan}
                    onToggleVisible={handleToggleWidgetVisible}
                  >
                    <DeferredRender immediate={idx < 5 || isEditMode} minHeight={360}>
                      <DashboardWidgetContent
                        widgetId={widgetConfig.id}
                        dashboard={dashboard}
                        selectedMonth={selectedMonth}
                        dateMode={dateMode}
                        showBalance={showBalance}
                        onToggleShowBalance={handleToggleShowBalance}
                      />
                    </DeferredRender>
                  </SortableDashboardWidget>
                ))}
              </div>

              <DragOverlay dropAnimation={null}>
                {activeDragMeta && activeDragConfig ? (
                  <Card
                    variant="elevated"
                    className="pointer-events-none min-w-[240px] max-w-[340px] gap-1.5 border-2 border-primary/70 p-4 shadow-[var(--shadow-aurora-glow)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <GripHorizontal className="size-4 shrink-0 text-primary" />
                        <span className="truncate text-sm font-semibold text-foreground">{activeDragMeta.title}</span>
                      </div>
                      <Badge variant="lavender" className="shrink-0">
                        {COL_SPAN_LABELS.find((c) => c.span === activeDragConfig.colSpan)?.label ?? "100%"}
                      </Badge>
                    </div>
                    <p className="line-clamp-2 text-xs text-text-secondary">{activeDragMeta.description}</p>
                  </Card>
                ) : null}
              </DragOverlay>
            </DndContext>
          </div>
        );
      }}
    </ClientDataLoader>
  );
}
