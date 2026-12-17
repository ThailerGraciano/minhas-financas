"use client";

import { CategoryIcon } from "@/components/category-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import {
  validateAllocationToIncome,
  type BudgetIncomeSource,
  type BudgetPlanItem,
  type BudgetPlannerSummary,
  type IncomeAllocationSummary,
} from "@/lib/budget-planner-utils";
import {
  computeInnerIncomeTiles,
  computePlannerContainersLayout,
  computeUnallocatedTrayLayout,
  computeUnbudgetedTiles,
  type InnerIncomeTile,
  type UnbudgetedCategoryItem,
} from "@/lib/budget-treemap-layout";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  AlertTriangle,
  ArrowDownToLine,
  Ban,
  CheckCircle2,
  FolderOpen,
  GripVertical,
  Info,
  Layers,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useMeasure } from "react-use";
import { toast } from "sonner";

interface PaletteItem {
  bg: string;
  border: string;
  text: string;
  badge: string;
}

// Paleta harmônica Midnight Aurora idêntica ao ExpenseTreemap do Dashboard
const COLOR_PALETTES: readonly PaletteItem[] = [
  {
    bg: "bg-primary/12",
    border: "border-primary/30 hover:border-primary/60",
    text: "text-primary",
    badge: "bg-primary/18 text-primary border-primary/35",
  },
  {
    bg: "bg-info/12",
    border: "border-info/30 hover:border-info/60",
    text: "text-info",
    badge: "bg-info/18 text-info border-info/35",
  },
  {
    bg: "bg-expense/12",
    border: "border-expense/30 hover:border-expense/60",
    text: "text-expense",
    badge: "bg-expense/18 text-expense border-expense/35",
  },
  {
    bg: "bg-warning/12",
    border: "border-warning/30 hover:border-warning/60",
    text: "text-warning",
    badge: "bg-warning/18 text-warning border-warning/35",
  },
  {
    bg: "bg-aurora-mint/12",
    border: "border-aurora-mint/30 hover:border-aurora-mint/60",
    text: "text-aurora-mint",
    badge: "bg-aurora-mint/18 text-aurora-mint border-aurora-mint/35",
  },
  {
    bg: "bg-chart-7/12",
    border: "border-chart-7/30 hover:border-chart-7/60",
    text: "text-chart-7",
    badge: "bg-chart-7/18 text-chart-7 border-chart-7/35",
  },
  {
    bg: "bg-chart-8/12",
    border: "border-chart-8/30 hover:border-chart-8/60",
    text: "text-chart-8",
    badge: "bg-chart-8/18 text-chart-8 border-chart-8/35",
  },
  {
    bg: "bg-chart-9/12",
    border: "border-chart-9/30 hover:border-chart-9/60",
    text: "text-chart-9",
    badge: "bg-chart-9/18 text-chart-9 border-chart-9/35",
  },
];

export function getCategoryPalette(categoryName: string): PaletteItem {
  let hash = 0;
  for (let i = 0; i < categoryName.length; i++) {
    hash = categoryName.charCodeAt(i) + ((hash << 5) - hash);
  }
  return COLOR_PALETTES[Math.abs(hash) % COLOR_PALETTES.length];
}

function formatCompactTileCurrency(value: number): string {
  return formatCurrency(Math.round(value)).replace(/,00$/, "");
}

interface DynamicTileContentProps {
  width: number;
  height: number;
  title: string;
  subtitle?: string | null;
  iconName: string;
  amount: number;
  percentLabel: string;
  palette: PaletteItem;
  showDragHandle?: boolean;
}

/**
 * Renderiza o conteúdo interno de um bloco do Treemap adaptando-se dinamicamente
 * à largura e altura disponíveis (largo/baixo, estreito/alto, médio, pequeno).
 */
function DynamicTileContent({
  width,
  height,
  title,
  subtitle,
  iconName,
  amount,
  percentLabel,
  palette,
  showDragHandle = false,
}: DynamicTileContentProps) {
  const isBig = width >= 115 && height >= 64;
  const isHorizontalStrip = width >= 110 && height < 48 && height >= 22;
  const isTallNarrow = width < 92 && width >= 40 && height >= 62;
  const isMedium = width >= 64 && height >= 36;
  const isSmall = width >= 32 && height >= 20;

  if (isBig) {
    return (
      <>
        <div className="flex items-start justify-between gap-1 w-full min-w-0">
          <div className="flex items-start gap-1.5 min-w-0 flex-1">
            {width >= 135 && (
              <CategoryIcon name={iconName} className={cn("size-3.5 shrink-0 mt-0.5 opacity-90", palette.text)} />
            )}
            <div className="min-w-0 flex-1">
              <span
                className={cn(
                  "font-bold text-xs leading-tight block",
                  height >= 85 ? "line-clamp-2" : "truncate",
                  palette.text,
                )}
              >
                {title}
              </span>
              {subtitle && height >= 78 && (
                <span className="text-[11px] text-text-secondary block truncate">{subtitle}</span>
              )}
            </div>
          </div>
          {showDragHandle && (
            <GripVertical className="size-3.5 text-text-muted group-hover:text-foreground shrink-0 transition-colors" />
          )}
        </div>

        <div className="flex items-end justify-between gap-1 mt-auto pt-1 w-full min-w-0">
          <span className="font-bold text-xs sm:text-sm tracking-tight text-foreground tabular-financial truncate">
            {formatCurrency(amount)}
          </span>
          <span
            className={cn(
              "font-bold text-[10px] px-1.5 py-0.5 rounded-md border shrink-0 leading-none tabular-financial",
              palette.badge,
            )}
          >
            {percentLabel}
          </span>
        </div>
      </>
    );
  }

  // Faixa horizontal (largo e baixo): nome à esquerda, valor + % à direita
  if (isHorizontalStrip) {
    return (
      <div className="flex items-center justify-between gap-1.5 h-full w-full min-w-0">
        <div className="flex items-center gap-1 min-w-0">
          {width >= 145 && (
            <CategoryIcon name={iconName} className={cn("size-3 shrink-0 opacity-90", palette.text)} />
          )}
          <span className={cn("font-bold text-[11px] leading-none truncate", palette.text)}>{title}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0 tabular-financial">
          <span className="font-bold text-[10px] text-foreground">{formatCurrency(amount)}</span>
          {width >= 150 && (
            <span className={cn("font-bold text-[9px] px-1 py-0.5 rounded border leading-none", palette.badge)}>
              {percentLabel}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Bloco estreito e alto: empilha nome, valor e %
  if (isTallNarrow) {
    const amountStr = width >= 74 ? formatCurrency(amount) : formatCompactTileCurrency(amount);
    return (
      <div className="flex flex-col justify-between h-full w-full min-w-0">
        <div className="min-w-0">
          <span
            className={cn(
              "font-bold text-[10px] leading-[1.15] block break-words",
              height >= 85 ? "line-clamp-2" : "truncate",
              palette.text,
            )}
          >
            {title}
          </span>
        </div>

        <div className="flex flex-col items-start gap-0.5 mt-auto w-full min-w-0">
          <span className="font-bold text-[10px] leading-tight text-foreground tracking-tight tabular-financial truncate w-full">
            {amountStr}
          </span>
          <span
            className={cn(
              "font-bold text-[9px] px-1 py-0.5 rounded border leading-none tabular-financial inline-block",
              palette.badge,
            )}
          >
            {percentLabel}
          </span>
        </div>
      </div>
    );
  }

  if (isMedium) {
    const amountStr = width >= 82 ? formatCurrency(amount) : formatCompactTileCurrency(amount);
    return (
      <div className="flex flex-col justify-between h-full w-full min-w-0">
        <span className={cn("font-bold text-[11px] leading-tight truncate w-full", palette.text)}>{title}</span>
        <div className="flex items-end justify-between gap-1 mt-auto w-full min-w-0">
          <span className="font-bold text-[10px] text-foreground tracking-tight tabular-financial truncate">
            {amountStr}
          </span>
          {width >= 88 && (
            <span
              className={cn(
                "font-bold text-[9px] px-1 py-0.5 rounded border shrink-0 leading-none tabular-financial",
                palette.badge,
              )}
            >
              {percentLabel}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (isSmall) {
    return (
      <div className="flex flex-col justify-between h-full w-full min-w-0">
        <span className={cn("font-semibold text-[9px] leading-none truncate w-full", palette.text)}>{title}</span>
        <span className="text-[8px] font-bold text-foreground tabular-financial truncate mt-auto leading-none">
          {width >= 48 ? formatCompactTileCurrency(amount) : percentLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center h-full w-full">
      {width >= 24 && height >= 14 ? (
        <span className={cn("text-[8px] font-bold tabular-financial leading-none", palette.text)}>{percentLabel}</span>
      ) : (
        <span className={cn("size-1.5 rounded-full bg-current", palette.text)} />
      )}
    </div>
  );
}

interface DraggableExpenseTileProps {
  item: BudgetPlanItem;
  styleRect: { left: number; top: number; width: number; height: number };
  percentLabel: string;
  contextLabel: string;
  onSelectItem: (item: BudgetPlanItem) => void;
}

function DraggableExpenseTile({
  item,
  styleRect,
  percentLabel,
  contextLabel,
  onSelectItem,
}: DraggableExpenseTileProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: item.itemKey,
    data: { item },
  });

  const palette = getCategoryPalette(item.categoryName);
  const { width, height } = styleRect;

  if (width < 6 || height < 6) return null;

  const isBig = width >= 115 && height >= 64;
  const isCompactCorners = width < 72 || height < 46;

  const fullTitle = item.subcategoryName
    ? `${item.categoryName} › ${item.subcategoryName}: ${formatCurrency(item.amount)} (${percentLabel} ${contextLabel}) — Clique para detalhes ou arraste`
    : `${item.categoryName}: ${formatCurrency(item.amount)} (${percentLabel} ${contextLabel}) — Clique para detalhes ou arraste`;

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={(e) => {
        e.stopPropagation();
        onSelectItem(item);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.stopPropagation();
          onSelectItem(item);
        }
      }}
      title={fullTitle}
      style={{
        left: styleRect.left,
        top: styleRect.top,
        width: styleRect.width,
        height: styleRect.height,
      }}
      className={cn(
        "absolute border overflow-hidden flex flex-col justify-between select-none transition-[transform,border-color,box-shadow,opacity,filter] duration-200 cursor-grab active:cursor-grabbing group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isCompactCorners ? "rounded-lg p-1.5" : isBig ? "rounded-xl p-2 sm:p-2.5" : "rounded-xl p-1.5",
        palette.bg,
        palette.border,
        isDragging ? "opacity-30 scale-95 z-0" : "hover:z-10 hover:shadow-md hover:brightness-110",
      )}
    >
      <DynamicTileContent
        width={width}
        height={height}
        title={item.label}
        subtitle={item.subcategoryName ? item.categoryName : null}
        iconName={item.categoryIcon || item.categoryName}
        amount={item.amount}
        percentLabel={percentLabel}
        palette={palette}
        showDragHandle
      />
    </div>
  );
}

interface DroppableIncomeContainerProps {
  summary: IncomeAllocationSummary;
  layoutStyle?: { left: number; top: number; width: number; height: number };
  tiles: InnerIncomeTile[];
  activeDragItem: BudgetPlanItem | null;
  selectedIncomes: BudgetIncomeSource[];
  allItems: BudgetPlanItem[];
  onSelectItem: (item: BudgetPlanItem) => void;
  isStackedMobile?: boolean;
}

function DroppableIncomeContainer({
  summary,
  layoutStyle,
  tiles,
  activeDragItem,
  selectedIncomes,
  allItems,
  onSelectItem,
  isStackedMobile = false,
}: DroppableIncomeContainerProps) {
  const droppableId = `income:${summary.income.id}`;
  const { isOver, setNodeRef } = useDroppable({
    id: droppableId,
    data: { type: "income", incomeId: summary.income.id },
  });

  const dragValidation = useMemo(() => {
    if (!activeDragItem) return null;
    if (activeDragItem.incomeSourceId === summary.income.id) {
      return { valid: true, isSameSource: true, remainingCapacity: summary.remainingCapacity, shortfall: 0 };
    }
    const res = validateAllocationToIncome(
      activeDragItem.itemKey,
      activeDragItem.amount,
      summary.income.id,
      selectedIncomes,
      allItems,
    );
    return { ...res, isSameSource: false };
  }, [activeDragItem, summary.income.id, summary.remainingCapacity, selectedIncomes, allItems]);

  const isInvalidTarget = Boolean(activeDragItem && dragValidation && !dragValidation.valid);
  const isValidNewTarget = Boolean(
    activeDragItem && dragValidation && dragValidation.valid && !dragValidation.isSameSource,
  );

  const isCompactHeader = !isStackedMobile && layoutStyle && layoutStyle.height < 180;
  const headerHeight = isCompactHeader ? 64 : 74;

  return (
    <div
      ref={setNodeRef}
      style={
        isStackedMobile
          ? undefined
          : layoutStyle
            ? {
                left: layoutStyle.left,
                top: layoutStyle.top,
                width: layoutStyle.width,
                height: layoutStyle.height,
              }
            : undefined
      }
      className={cn(
        "surface-base rounded-2xl flex flex-col overflow-hidden transition-[border-color,background-color,box-shadow,opacity] duration-200",
        isStackedMobile ? "relative w-full" : "absolute",
        isOver && isValidNewTarget
          ? "border-income ring-2 ring-income/40 bg-income-soft/45 shadow-lg z-20"
          : isOver && isInvalidTarget
            ? "border-expense ring-2 ring-expense/40 bg-expense-soft/45 shadow-lg z-20"
            : isValidNewTarget
              ? "border-income-border hover:border-income"
              : isInvalidTarget
                ? "border-expense-border opacity-75"
                : "border-border hover:border-glass-border-elevated",
      )}
    >
      {/* Cabeçalho do Contêiner da Receita */}
      <div
        style={isStackedMobile ? undefined : { height: headerHeight }}
        className="px-3 py-2 bg-surface-elevated/60 border-b border-border/70 flex flex-col justify-between shrink-0"
      >
        <div className="flex items-start justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="size-2 rounded-full bg-income shrink-0" />
            <span className="font-semibold text-xs sm:text-sm text-foreground truncate" title={summary.income.name}>
              {summary.income.name}
            </span>
          </div>
          <span className="font-bold text-xs sm:text-sm text-income tabular-financial shrink-0">
            {formatCurrency(summary.income.amount)}
          </span>
        </div>

        {/* Barra de comprometimento da receita */}
        <div className="space-y-1">
          <Progress
            value={Math.min(100, Math.max(0, summary.committedPercent))}
            variant={summary.committedPercent >= 100 ? "warning" : "income"}
            className="h-1"
          />
          <div className="flex items-center justify-between gap-1 text-xs text-text-secondary tabular-financial">
            <span className="truncate">
              Vinculado: <strong className="text-foreground">{formatCurrency(summary.allocatedAmount)}</strong> (
              {formatPercentage(summary.committedPercent, 0)})
            </span>
            <span className="shrink-0">
              Disp.:{" "}
              <strong className={summary.remainingCapacity > 0.005 ? "text-income" : "text-text-secondary"}>
                {formatCurrency(summary.remainingCapacity)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Feedback de destino durante o arraste */}
      {activeDragItem && isOver && (
        <div
          className={cn(
            "px-2.5 py-1 text-xs font-semibold flex items-center justify-center gap-1.5 z-30 shrink-0 tabular-financial",
            isInvalidTarget
              ? "bg-expense text-destructive-foreground"
              : isValidNewTarget
                ? "bg-income text-success-foreground"
                : "bg-surface-interactive text-foreground",
          )}
        >
          {isInvalidTarget ? (
            <>
              <Ban className="size-3.5 shrink-0" />
              <span className="truncate">
                Capacidade insuficiente (faltam {formatCurrency(dragValidation?.shortfall || 0)})
              </span>
            </>
          ) : isValidNewTarget ? (
            <>
              <CheckCircle2 className="size-3.5 shrink-0" />
              <span className="truncate">
                Soltar para vincular • Restará{" "}
                {formatCurrency(Math.max(0, (dragValidation?.remainingCapacity || 0) - activeDragItem.amount))}
              </span>
            </>
          ) : (
            <span>Já vinculada a esta receita</span>
          )}
        </div>
      )}

      {/* Área Interna Proporcional do Treemap da Receita */}
      <div className={cn("relative flex-1 m-2 rounded-xl overflow-hidden", isStackedMobile ? "min-h-[190px]" : "")}>
        {tiles.map((tile) => {
          if (tile.type === "free_capacity") {
            if (tile.width < 12 || tile.height < 12) return null;
            const showFreeDetails = tile.width >= 95 && tile.height >= 44;

            return (
              <div
                key={`free-${summary.income.id}`}
                style={{
                  left: tile.x0,
                  top: tile.y0,
                  width: tile.width,
                  height: tile.height,
                }}
                title={`Capacidade livre em ${summary.income.name}: ${formatCurrency(tile.remainingCapacity)} (${formatPercentage(tile.percentOfIncome, 0)} da receita)`}
                className={cn(
                  "absolute rounded-xl border border-dashed flex flex-col items-center justify-center text-center p-2 transition-colors select-none",
                  isOver && isValidNewTarget
                    ? "border-income bg-income-soft text-income"
                    : isOver && isInvalidTarget
                      ? "border-expense bg-expense-soft text-expense"
                      : "border-border/80 bg-surface-elevated/35 text-text-secondary",
                )}
              >
                {showFreeDetails ? (
                  <>
                    <span className="text-[10px] font-medium uppercase tracking-wider text-text-secondary">
                      Capacidade Livre
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-income tabular-financial mt-0.5">
                      {formatCurrency(tile.remainingCapacity)}
                    </span>
                    {tile.height >= 72 && (
                      <span className="text-xs text-text-secondary mt-0.5 tabular-financial">
                        {formatPercentage(tile.percentOfIncome, 0)} disponível • Arraste despesas aqui
                      </span>
                    )}
                  </>
                ) : tile.width >= 50 && tile.height >= 22 ? (
                  <span className="text-[10px] font-semibold text-income tabular-financial truncate">
                    +{formatCurrency(tile.remainingCapacity)}
                  </span>
                ) : null}
              </div>
            );
          }

          return (
            <DraggableExpenseTile
              key={tile.item.itemKey}
              item={tile.item}
              styleRect={{
                left: tile.x0,
                top: tile.y0,
                width: tile.width,
                height: tile.height,
              }}
              percentLabel={`${Math.round(tile.percentOfIncome)}%`}
              contextLabel={`de ${summary.income.name}`}
              onSelectItem={onSelectItem}
            />
          );
        })}
      </div>
    </div>
  );
}

interface MobileIncomeContainerWrapperProps {
  summary: IncomeAllocationSummary;
  activeDragItem: BudgetPlanItem | null;
  selectedIncomes: BudgetIncomeSource[];
  allItems: BudgetPlanItem[];
  onSelectItem: (item: BudgetPlanItem) => void;
}

function MobileIncomeContainerWrapper({
  summary,
  activeDragItem,
  selectedIncomes,
  allItems,
  onSelectItem,
}: MobileIncomeContainerWrapperProps) {
  const [ref, { width }] = useMeasure<HTMLDivElement>();
  const innerWidth = Math.max(0, width - 16);
  const innerHeight = 200;

  const tiles = useMemo(
    () => computeInnerIncomeTiles(summary, innerWidth, innerHeight),
    [summary, innerWidth, innerHeight],
  );

  return (
    <div ref={ref} className="w-full">
      <DroppableIncomeContainer
        summary={summary}
        tiles={tiles}
        activeDragItem={activeDragItem}
        selectedIncomes={selectedIncomes}
        allItems={allItems}
        onSelectItem={onSelectItem}
        isStackedMobile
      />
    </div>
  );
}

interface UnallocatedExpensesTrayProps {
  items: BudgetPlanItem[];
  totalUndistributed: number;
  activeDragItem: BudgetPlanItem | null;
  onSelectItem: (item: BudgetPlanItem) => void;
}

function UnallocatedExpensesTray({
  items,
  totalUndistributed,
  activeDragItem,
  onSelectItem,
}: UnallocatedExpensesTrayProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: "tray:unallocated",
    data: { type: "tray" },
  });

  const [measureRef, { width }] = useMeasure<HTMLDivElement>();

  // Altura dinâmica proporcional à quantidade de itens, com rolagem própria quando necessário
  const canvasHeight = useMemo(() => {
    if (items.length === 0) return 120;
    if (items.length <= 4) return 170;
    if (items.length <= 8) return 230;
    if (items.length <= 14) return 300;
    return Math.min(520, Math.ceil(items.length / 4) * 85);
  }, [items.length]);

  const unallocatedTiles = useMemo(
    () => computeUnallocatedTrayLayout(items, Math.max(0, width), canvasHeight),
    [items, width, canvasHeight],
  );

  const isReturningAllocatedItem = Boolean(activeDragItem && activeDragItem.incomeSourceId !== null);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "surface-base rounded-2xl sm:rounded-3xl p-4 sm:p-5 transition-[border-color,background-color,box-shadow] duration-200 space-y-3",
        isOver && isReturningAllocatedItem
          ? "bg-warning-soft border-warning ring-2 ring-warning/30 shadow-lg"
          : "border-border",
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-warning-soft text-warning flex items-center justify-center shrink-0 border border-warning-border">
            <FolderOpen className="size-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-section-title text-foreground">Categorias sem receita vinculada</h4>
              <Badge variant="secondary" className="tabular-financial">
                {items.length} {items.length === 1 ? "item" : "itens"}
              </Badge>
            </div>
            <p className="text-xs text-text-secondary">
              Arraste os blocos abaixo para dentro de uma receita acima, ou clique em um bloco para vincular/editar
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
          {isOver && isReturningAllocatedItem && (
            <Badge variant="warning" className="h-7 px-2.5">
              <ArrowDownToLine className="size-3.5" />
              Soltar para desvincular da receita
            </Badge>
          )}
          <Badge variant="warning" className="h-7 px-3 rounded-xl tabular-financial">
            Sem vínculo: {formatCurrency(totalUndistributed)}
          </Badge>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="h-[110px] rounded-2xl border border-dashed border-income-border bg-income-soft/45 flex flex-col items-center justify-center text-center p-4 gap-1">
          <div className="flex items-center gap-1.5 text-income font-semibold text-xs sm:text-sm">
            <CheckCircle2 className="size-4" />
            <span>Todas as despesas orçadas estão vinculadas a receitas!</span>
          </div>
          <p className="text-xs text-text-secondary">
            Arraste qualquer bloco de uma receita de volta para esta bandeja se quiser remover o vínculo.
          </p>
        </div>
      ) : (
        <div className="max-h-[380px] overflow-y-auto pr-1">
          <div
            ref={measureRef}
            style={{ height: canvasHeight }}
            className="relative w-full rounded-xl bg-background/60 border border-border/70 overflow-hidden"
          >
            {unallocatedTiles.map((tile) => (
              <DraggableExpenseTile
                key={tile.item.itemKey}
                item={tile.item}
                styleRect={{
                  left: tile.x0,
                  top: tile.y0,
                  width: tile.width,
                  height: tile.height,
                }}
                percentLabel={`${Math.round(tile.percentOfUnallocated)}%`}
                contextLabel="do total sem vínculo"
                onSelectItem={onSelectItem}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface UnbudgetedExpensesContainerProps {
  items: UnbudgetedCategoryItem[];
  totalAmount: number;
  percentOfTotal?: number;
  layoutStyle?: { left: number; top: number; width: number; height: number };
  tiles?: ReturnType<typeof computeUnbudgetedTiles>;
  onSelectUnbudgetedCategory?: (item: UnbudgetedCategoryItem) => void;
  isStackedMobile?: boolean;
}

function UnbudgetedExpensesContainer({
  items,
  totalAmount,
  percentOfTotal = 0,
  layoutStyle,
  tiles: precomputedTiles,
  onSelectUnbudgetedCategory,
  isStackedMobile = false,
}: UnbudgetedExpensesContainerProps) {
  const [innerRef, { width: innerWidth }] = useMeasure<HTMLDivElement>();

  const mobileTiles = useMemo(
    () =>
      isStackedMobile
        ? computeUnbudgetedTiles(items, Math.max(0, innerWidth), 190, totalAmount)
        : [],
    [isStackedMobile, items, innerWidth, totalAmount],
  );

  const tiles = isStackedMobile ? mobileTiles : precomputedTiles || [];
  const isCompactHeader = !isStackedMobile && layoutStyle && layoutStyle.height < 180;
  const headerHeight = isCompactHeader ? 64 : 74;

  return (
    <div
      style={
        isStackedMobile
          ? undefined
          : layoutStyle
            ? {
                left: layoutStyle.left,
                top: layoutStyle.top,
                width: layoutStyle.width,
                height: layoutStyle.height,
              }
            : undefined
      }
      className={cn(
        "surface-base rounded-2xl border-warning-border bg-warning-soft/25 flex flex-col overflow-hidden transition-colors duration-200",
        isStackedMobile ? "relative w-full" : "absolute",
      )}
    >
      {/* Cabeçalho do Contêiner de Categorias Não Orçamentadas */}
      <div
        style={isStackedMobile ? undefined : { height: headerHeight }}
        className="px-3 py-2 bg-warning-soft/50 border-b border-warning-border flex flex-col justify-between shrink-0"
      >
        <div className="flex items-start justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="size-2 rounded-full bg-warning shrink-0" />
            <span
              className="font-semibold text-xs sm:text-sm text-foreground truncate"
              title="Despesas Não Orçamentadas no Mês"
            >
              Não Orçamentadas
            </span>
          </div>
          <span className="font-bold text-xs sm:text-sm text-warning tabular-financial shrink-0">
            {formatCurrency(totalAmount)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-1 text-xs text-text-secondary tabular-financial">
          <span className="truncate">
            {items.length} {items.length === 1 ? "categoria sem teto" : "categorias sem teto"}
            {percentOfTotal > 0 ? ` (${formatPercentage(percentOfTotal, 0)} do total)` : ""}
          </span>
          <span className="shrink-0 text-warning font-medium hidden sm:inline">Clique para orçar</span>
        </div>
      </div>

      {/* Área Interna Proporcional das Categorias Não Orçamentadas */}
      <div
        ref={isStackedMobile ? innerRef : undefined}
        className={cn("relative flex-1 m-2 rounded-xl overflow-hidden", isStackedMobile ? "min-h-[190px]" : "")}
      >
        {tiles.map((tile) => {
          const palette = getCategoryPalette(tile.item.categoryName);
          const isCompactCorners = tile.width < 72 || tile.height < 46;
          const isBig = tile.width >= 115 && tile.height >= 64;

          return (
            <button
              key={`unbudgeted:${tile.item.categoryId}`}
              type="button"
              onClick={() => onSelectUnbudgetedCategory?.(tile.item)}
              title={`${tile.item.categoryName}: ${formatCurrency(tile.item.consumed)} gastos no mês sem orçamento (${formatPercentage(tile.percentOfUnbudgeted, 0)} das não orçamentadas) — Clique para definir limite`}
              style={{
                left: tile.x0,
                top: tile.y0,
                width: tile.width,
                height: tile.height,
              }}
              className={cn(
                "absolute text-left border border-dashed overflow-hidden flex flex-col justify-between select-none transition-[transform,border-color,box-shadow,filter] duration-200 cursor-pointer hover:z-10 hover:shadow-md hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isCompactCorners ? "rounded-lg p-1.5" : isBig ? "rounded-xl p-2 sm:p-2.5" : "rounded-xl p-1.5",
                palette.bg,
                palette.border,
              )}
            >
              <DynamicTileContent
                width={tile.width}
                height={tile.height}
                title={tile.item.categoryName}
                iconName={tile.item.categoryIcon || tile.item.categoryName}
                amount={tile.item.consumed}
                percentLabel={`${Math.round(tile.percentOfUnbudgeted)}%`}
                palette={palette}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface BudgetVisualPlannerProps {
  summary: BudgetPlannerSummary;
  selectedIncomes: BudgetIncomeSource[];
  allItems: BudgetPlanItem[];
  unbudgetedItems?: UnbudgetedCategoryItem[];
  onAllocateItem: (itemKey: string, targetIncomeId: string | null) => void;
  onSelectItem: (item: BudgetPlanItem) => void;
  onSelectUnbudgetedCategory?: (item: UnbudgetedCategoryItem) => void;
  onAutoDistribute?: () => void;
}

export function BudgetVisualPlanner({
  summary,
  selectedIncomes,
  allItems,
  unbudgetedItems = [],
  onAllocateItem,
  onSelectItem,
  onSelectUnbudgetedCategory,
  onAutoDistribute,
}: BudgetVisualPlannerProps) {
  const [mapRef, { width: mapWidth }] = useMeasure<HTMLDivElement>();
  const [activeDragKey, setActiveDragKey] = useState<string | null>(null);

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
    useSensor(KeyboardSensor),
  );

  const activeDragItem = useMemo(
    () => (activeDragKey ? (allItems.find((i) => i.itemKey === activeDragKey) ?? null) : null),
    [activeDragKey, allItems],
  );

  const hasUnbudgeted = unbudgetedItems.length > 0;
  const totalUnbudgetedAmount = useMemo(
    () => unbudgetedItems.reduce((acc, item) => acc + item.consumed, 0),
    [unbudgetedItems],
  );

  const mapHeight = useMemo(() => {
    const containerCount = summary.incomeSummaries.length + (hasUnbudgeted ? 1 : 0);
    if (containerCount <= 1) return 380;
    if (containerCount <= 3) return 440;
    return 520;
  }, [summary.incomeSummaries.length, hasUnbudgeted]);

  const plannerLayouts = useMemo(
    () =>
      computePlannerContainersLayout(
        summary.incomeSummaries,
        unbudgetedItems,
        Math.max(0, mapWidth),
        mapHeight,
      ),
    [summary.incomeSummaries, unbudgetedItems, mapWidth, mapHeight],
  );

  const isCompactViewport = mapWidth > 0 && mapWidth < 640;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragKey(String(event.active.id));
  };

  const handleDragCancel = () => {
    setActiveDragKey(null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const draggedKey = String(event.active.id);
    setActiveDragKey(null);

    if (!event.over) return;
    const overId = String(event.over.id);
    const draggedItem = allItems.find((i) => i.itemKey === draggedKey);
    if (!draggedItem) return;

    if (overId === "tray:unallocated") {
      if (draggedItem.incomeSourceId !== null) {
        onAllocateItem(draggedItem.itemKey, null);
        toast.info(`"${draggedItem.label}" devolvido para Categorias sem receita vinculada.`);
      }
      return;
    }

    if (overId.startsWith("income:")) {
      const targetIncomeId = overId.replace("income:", "");
      if (draggedItem.incomeSourceId === targetIncomeId) return;

      const validation = validateAllocationToIncome(
        draggedItem.itemKey,
        draggedItem.amount,
        targetIncomeId,
        selectedIncomes,
        allItems,
      );

      if (!validation.valid) {
        toast.error(validation.reason || "Esta despesa ultrapassa a capacidade restante da receita selecionada.");
        return;
      }

      onAllocateItem(draggedItem.itemKey, targetIncomeId);
      const targetIncome = selectedIncomes.find((inc) => inc.id === targetIncomeId);
      if (targetIncome) {
        toast.success(`"${draggedItem.label}" vinculado a "${targetIncome.name}".`);
      }
    }
  };

  return (
    <Card variant="glass" className="p-4 sm:p-6 gap-5">
      {/* Cabeçalho do Planejador Visual */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="size-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 border border-primary/30">
            <Layers className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-section-title text-foreground">Planejador Visual de Orçamento</h3>
              <Badge variant="lavender">Treemap & Drag and Drop</Badge>
            </div>
            <p className="text-xs text-text-secondary mt-0.5">
              Arraste os blocos de despesas para dentro das receitas fixas ou clique em qualquer bloco para editar
              valores e vínculos
            </p>
          </div>
        </div>

        {onAutoDistribute && summary.unallocatedItems.length > 0 && selectedIncomes.length > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onAutoDistribute}
            title="Encaixar automaticamente as categorias sem vínculo nas receitas com saldo disponível"
            className="self-start md:self-center gap-1.5 border-primary/30 bg-primary/12 text-primary hover:bg-primary/20 shrink-0"
          >
            <Sparkles className="size-3.5" />
            <span>Sugerir Alocação Automática</span>
          </Button>
        )}
      </div>

      {/* Alerta caso as despesas orçadas superem as receitas selecionadas */}
      {summary.hasOverBudgetWarning && (
        <div className="rounded-2xl bg-expense-soft border border-expense-border p-3.5 flex items-start gap-3 text-xs text-expense">
          <AlertTriangle className="size-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold tabular-financial">
              As despesas orçadas ({formatCurrency(summary.totalBudgetedExpenses)}) superam as receitas selecionadas (
              {formatCurrency(summary.selectedIncomeTotal)}) em {formatCurrency(Math.abs(summary.projectedBalance))}.
            </p>
            <p className="text-text-secondary">
              As categorias que excedem a capacidade das receitas permanecem preservadas na bandeja &quot;Categorias sem
              receita vinculada&quot; e continuam contabilizadas no Saldo Previsto.
            </p>
          </div>
        </div>
      )}

      <DndContext
        id="budget-planner-dnd"
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragCancel={handleDragCancel}
        onDragEnd={handleDragEnd}
      >
        <div className="space-y-5">
          {/* A. Mapa de Blocos das Receitas Selecionadas + Não Orçamentadas */}
          {selectedIncomes.length === 0 && !hasUnbudgeted ? (
            <EmptyState
              icon={<Wallet className="size-5 text-text-secondary" />}
              title="Nenhuma receita selecionada para distribuição"
              description='Selecione ao menos uma receita na seção "Receitas Selecionadas" acima para habilitar os contêineres de distribuição proporcional.'
              surface="transparent"
              size="sm"
            />
          ) : allItems.length === 0 && !hasUnbudgeted ? (
            <EmptyState
              icon={<Info className="size-5 text-text-secondary" />}
              title="Nenhuma categoria orçada ainda"
              description='Clique em "Novo Orçamento" no topo da página para definir limites de gastos e distribuí-los entre suas receitas.'
              surface="transparent"
              size="sm"
            />
          ) : (
            <div ref={mapRef} className="w-full">
              {isCompactViewport ? (
                <div className="space-y-3">
                  {summary.incomeSummaries.map((incSummary) => (
                    <MobileIncomeContainerWrapper
                      key={incSummary.income.id}
                      summary={incSummary}
                      activeDragItem={activeDragItem}
                      selectedIncomes={selectedIncomes}
                      allItems={allItems}
                      onSelectItem={onSelectItem}
                    />
                  ))}
                  {hasUnbudgeted && (
                    <UnbudgetedExpensesContainer
                      items={unbudgetedItems}
                      totalAmount={totalUnbudgetedAmount}
                      onSelectUnbudgetedCategory={onSelectUnbudgetedCategory}
                      isStackedMobile
                    />
                  )}
                </div>
              ) : (
                <div
                  style={{ height: mapHeight }}
                  className="relative w-full rounded-2xl bg-background/60 border border-border/70 overflow-hidden"
                >
                  {plannerLayouts.map((container) =>
                    container.kind === "income" ? (
                      <DroppableIncomeContainer
                        key={container.summary.income.id}
                        summary={container.summary}
                        layoutStyle={{
                          left: container.x0,
                          top: container.y0,
                          width: container.width,
                          height: container.height,
                        }}
                        tiles={container.tiles}
                        activeDragItem={activeDragItem}
                        selectedIncomes={selectedIncomes}
                        allItems={allItems}
                        onSelectItem={onSelectItem}
                      />
                    ) : (
                      <UnbudgetedExpensesContainer
                        key="__unbudgeted__"
                        items={unbudgetedItems}
                        totalAmount={container.totalAmount}
                        percentOfTotal={container.percentOfTotal}
                        layoutStyle={{
                          left: container.x0,
                          top: container.y0,
                          width: container.width,
                          height: container.height,
                        }}
                        tiles={container.tiles}
                        onSelectUnbudgetedCategory={onSelectUnbudgetedCategory}
                      />
                    ),
                  )}
                </div>
              )}
            </div>
          )}

          {/* C. Bandeja Externa Permanente: Categorias sem receita vinculada */}
          <UnallocatedExpensesTray
            items={summary.unallocatedItems}
            totalUndistributed={summary.totalUndistributed}
            activeDragItem={activeDragItem}
            onSelectItem={onSelectItem}
          />
        </div>

        {/* Overlay flutuante durante o arraste renderizado em portal para evitar deslocamento por backdrop-blur */}
        {typeof document !== "undefined"
          ? createPortal(
              <DragOverlay dropAnimation={null} zIndex={9999}>
                {activeDragItem ? (
                  <div
                    className={cn(
                      "surface-glass-elevated rounded-xl border p-3 shadow-2xl min-w-[160px] max-w-[220px] pointer-events-none",
                      getCategoryPalette(activeDragItem.categoryName).bg,
                      getCategoryPalette(activeDragItem.categoryName).border,
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <CategoryIcon
                        name={activeDragItem.categoryIcon || activeDragItem.categoryName}
                        className={cn("size-4 shrink-0", getCategoryPalette(activeDragItem.categoryName).text)}
                      />
                      <span className="font-semibold text-xs text-foreground truncate">{activeDragItem.label}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-foreground tabular-financial">
                        {formatCurrency(activeDragItem.amount)}
                      </span>
                      <span className="text-xs text-text-secondary">Arrastando...</span>
                    </div>
                  </div>
                ) : null}
              </DragOverlay>,
              document.body,
            )
          : null}
      </DndContext>
    </Card>
  );
}
