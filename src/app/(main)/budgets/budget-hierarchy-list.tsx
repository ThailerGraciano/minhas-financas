"use client";

import type { CategoryBudgetHierarchy, SubcategoryBudgetHierarchy } from "@/app/actions/budgets";
import { CategoryIcon } from "@/components/category-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Progress, type ProgressVariant } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { BudgetIncomeSource } from "@/lib/budget-planner-utils";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { Banknote, ChevronDown, ChevronUp, Edit3, Flame, FolderOpen, Plus, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";

interface BudgetHierarchyListProps {
  categories: CategoryBudgetHierarchy[];
  selectedIncomes: BudgetIncomeSource[];
  onEditLimit: (item: {
    categoryId: number;
    categoryName: string;
    subcategoryId?: number | null;
    subcategoryName?: string;
    amount: number;
    pillar: "needs" | "lifestyle" | "goals";
    id?: number;
    incomeSourceId?: string | null;
  }) => void;
  onOpenItemDetails?: (itemKey: string) => void;
  onAddNew: () => void;
}

export function BudgetHierarchyList({
  categories,
  selectedIncomes,
  onEditLimit,
  onOpenItemDetails,
  onAddNew,
}: BudgetHierarchyListProps) {
  const [expandedCategories, setExpandedCategories] = useState<Record<number, boolean>>({});

  const incomeMap = new Map(selectedIncomes.map((inc) => [inc.id, inc.name]));

  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => {
      const aExceeded = a.limit > 0 && a.consumed > a.limit;
      const bExceeded = b.limit > 0 && b.consumed > b.limit;
      if (aExceeded !== bExceeded) return aExceeded ? -1 : 1;
      if (aExceeded && bExceeded) {
        return b.consumed - b.limit - (a.consumed - a.limit);
      }

      const aHasLimit = a.limit > 0;
      const bHasLimit = b.limit > 0;
      if (aHasLimit !== bHasLimit) return aHasLimit ? -1 : 1;
      if (aHasLimit && bHasLimit) {
        return b.percent - a.percent;
      }

      return b.consumed - a.consumed;
    });
  }, [categories]);

  const toggleExpand = (catId: number) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [catId]: prev[catId] === undefined ? false : !prev[catId],
    }));
  };

  const getProgressVariant = (percent: number): ProgressVariant => {
    if (percent >= 100) return "expense";
    if (percent >= 75) return "warning";
    return "income";
  };

  const getPercentTextColor = (percent: number) => {
    if (percent >= 100) return "text-expense";
    if (percent >= 75) return "text-warning";
    return "text-income";
  };

  const getPillarBadge = (pillar: "needs" | "lifestyle" | "goals") => {
    switch (pillar) {
      case "needs":
        return <Badge variant="lavender">Necessidades Fixas</Badge>;
      case "lifestyle":
        return <Badge variant="warning">Estilo de Vida</Badge>;
      case "goals":
        return <Badge variant="success">Metas & Aportes</Badge>;
    }
  };

  const renderIncomeLinkBadge = (itemKey: string, incomeSourceId: string | null, isBudgeted: boolean) => {
    if (!isBudgeted) return null;
    const incomeName = incomeSourceId ? incomeMap.get(incomeSourceId) : null;

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => onOpenItemDetails?.(itemKey)}
            className={cn(
              "inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors cursor-pointer",
              incomeName
                ? "bg-income-soft text-income border-income-border hover:bg-income/20"
                : "bg-warning-soft text-warning border-warning-border hover:bg-warning/20",
            )}
          >
            {incomeName ? (
              <>
                <Banknote className="size-3 shrink-0" />
                <span className="truncate max-w-[140px]">{incomeName}</span>
              </>
            ) : (
              <>
                <FolderOpen className="size-3 shrink-0" />
                <span>Sem receita vinculada</span>
              </>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent>Clique para alterar o vínculo de receita no painel de detalhes</TooltipContent>
      </Tooltip>
    );
  };

  if (categories.length === 0) {
    return (
      <EmptyState
        icon={<ShieldAlert className="size-5 text-text-secondary" />}
        title="Nenhum orçamento global definido ainda"
        description="Defina uma única vez os limites para suas categorias e subcategorias e acompanhe mês a mês quando ultrapassar o planejado."
        surface="glass"
        action={
          <Button type="button" onClick={onAddNew}>
            <Plus className="size-4" />
            Definir Primeiro Limite
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-section-title text-foreground">Categorias e Subcategorias Orçadas</h3>
        <span className="text-xs text-text-secondary tabular-financial">{categories.length} categorias exibidas</span>
      </div>

      <div className="space-y-3">
        {sortedCategories.map((cat) => {
          const isExpanded = expandedCategories[cat.id] !== false;
          const isUnbudgeted = cat.limit <= 0;
          const isExceeded = cat.limit > 0 && cat.consumed > cat.limit;
          const progressVariant = isUnbudgeted ? "default" : getProgressVariant(cat.percent);
          const percentColor = isUnbudgeted ? "text-text-secondary" : getPercentTextColor(cat.percent);
          const hasBudgetedSubs = cat.subcategories.some((s) => s.limit > 0);
          const isParentDraggableUnit = !hasBudgetedSubs && cat.limit > 0;

          return (
            <Card
              key={cat.id}
              variant="base"
              className={cn(
                "p-0 gap-0 overflow-hidden transition-colors duration-200",
                isExceeded
                  ? "border-expense-border hover:border-expense"
                  : "hover:border-glass-border-elevated",
              )}
            >
              {/* Cabeçalho do Bloco Pai */}
              <div className="p-4 sm:p-5 flex flex-col space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        "size-10 rounded-xl flex items-center justify-center shrink-0 border",
                        isExceeded
                          ? "bg-expense-soft text-expense border-expense-border"
                          : "bg-primary/12 text-primary border-primary/25",
                      )}
                    >
                      <CategoryIcon name={cat.icon || cat.name} className="size-5" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-foreground text-sm sm:text-base truncate">{cat.name}</span>
                        {!isUnbudgeted ? (
                          getPillarBadge(cat.pillar)
                        ) : (
                          <Badge variant="outline">Sem limite definido</Badge>
                        )}
                        {isExceeded && (
                          <Badge variant="expense" className="tabular-financial">
                            <Flame className="size-3" />
                            Ultrapassou {formatCurrency(cat.consumed - cat.limit)}
                          </Badge>
                        )}
                        {isParentDraggableUnit && renderIncomeLinkBadge(`cat:${cat.id}`, cat.incomeSourceId, true)}
                      </div>
                      <span className="text-xs text-text-secondary mt-0.5 tabular-financial">
                        {cat.subcategories.length} {cat.subcategories.length === 1 ? "subcategoria" : "subcategorias"}
                        {hasBudgetedSubs ? " • Orçado por subcategorias" : ""}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="flex flex-col items-end mr-1">
                      <div className="text-sm sm:text-base font-bold text-foreground tabular-financial">
                        <span className={percentColor}>{formatCurrency(cat.consumed)}</span>
                        {!isUnbudgeted && (
                          <span className="text-text-secondary font-normal text-xs sm:text-sm">
                            {" "}
                            / {formatCurrency(cat.limit)}
                          </span>
                        )}
                      </div>
                      <span className={cn("text-xs font-semibold tabular-financial", percentColor)}>
                        {isUnbudgeted ? "Gasto sem teto" : `${formatPercentage(cat.percent, 1)} utilizado`}
                      </span>
                    </div>

                    <IconButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Editar limite de ${cat.name}`}
                      tooltip="Editar Limite da Categoria"
                      onClick={() =>
                        onEditLimit({
                          categoryId: cat.id,
                          categoryName: cat.name,
                          amount: cat.limit,
                          pillar: cat.pillar,
                          id: cat.budgetId,
                          incomeSourceId: cat.incomeSourceId,
                        })
                      }
                    >
                      <Edit3 className="size-4" />
                    </IconButton>

                    <IconButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={isExpanded ? `Recolher ${cat.name}` : `Expandir ${cat.name}`}
                      tooltip={isExpanded ? "Recolher subcategorias" : "Expandir subcategorias"}
                      onClick={() => toggleExpand(cat.id)}
                    >
                      {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                    </IconButton>
                  </div>
                </div>

                {/* Barra de Progresso Global Fina */}
                <div className="w-full space-y-1">
                  <Progress
                    value={Math.min(100, Math.max(0, cat.percent))}
                    variant={progressVariant}
                    indicatorClassName={isUnbudgeted ? "bg-text-muted/40" : undefined}
                    className="h-1.5"
                  />
                </div>

                {/* Detalhes de Consumo (Efetivado vs Pendente) */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary pt-0.5 tabular-financial">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span>
                      Efetivado: <strong className="text-foreground font-medium">{formatCurrency(cat.effective)}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Pendente / Fatura:{" "}
                      <strong className="text-foreground font-medium">{formatCurrency(cat.pending)}</strong>
                    </span>
                  </div>
                  {cat.consumed > cat.limit && cat.limit > 0 && (
                    <span className="text-expense font-semibold">
                      Excedido em {formatCurrency(cat.consumed - cat.limit)}
                    </span>
                  )}
                </div>
              </div>

              {/* Linhas das Subcategorias */}
              {isExpanded && cat.subcategories.length > 0 && (
                <div className="px-4 sm:px-5 pb-4 pt-1 bg-surface-elevated/35 border-t border-border/60">
                  <div className="space-y-3 pt-3 border-l-2 border-border pl-3 sm:pl-4 ml-2">
                    {cat.subcategories.map((sub: SubcategoryBudgetHierarchy) => {
                      const subProgressVariant = getProgressVariant(sub.percent);
                      const subPercentColor = getPercentTextColor(sub.percent);

                      return (
                        <div key={sub.id} className="space-y-1.5 py-1">
                          <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                            <div className="flex items-center gap-2 min-w-0 flex-wrap">
                              <span className="font-medium text-foreground truncate">{sub.name}</span>
                              {sub.limit === 0 ? (
                                <Badge variant="secondary" className="h-5 px-2 text-xs">
                                  Teto Pai
                                </Badge>
                              ) : (
                                <>
                                  {sub.consumed > sub.limit && (
                                    <Badge variant="expense" className="h-5 px-2 text-xs tabular-financial">
                                      +{formatCurrency(sub.consumed - sub.limit)}
                                    </Badge>
                                  )}
                                  {renderIncomeLinkBadge(`sub:${sub.id}`, sub.incomeSourceId, sub.limit > 0)}
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 tabular-financial">
                              <span className="font-medium text-text-secondary">
                                <span className={subPercentColor}>{formatCurrency(sub.consumed)}</span>
                                {sub.limit > 0 && <span> / {formatCurrency(sub.limit)}</span>}
                              </span>
                              {sub.limit > 0 && (
                                <span className={cn("font-semibold text-xs", subPercentColor)}>
                                  ({formatPercentage(sub.percent, 0)})
                                </span>
                              )}
                              <IconButton
                                type="button"
                                variant="ghost"
                                size="xs"
                                aria-label={`Editar limite de ${sub.name}`}
                                tooltip="Editar Limite da Subcategoria"
                                onClick={() =>
                                  onEditLimit({
                                    categoryId: cat.id,
                                    categoryName: cat.name,
                                    subcategoryId: sub.id,
                                    subcategoryName: sub.name,
                                    amount: sub.limit,
                                    pillar: cat.pillar,
                                    id: sub.budgetId,
                                    incomeSourceId: sub.incomeSourceId,
                                  })
                                }
                              >
                                <Edit3 className="size-3.5" />
                              </IconButton>
                            </div>
                          </div>

                          {/* Barra de Progresso Individual da Subcategoria */}
                          {sub.limit > 0 && (
                            <Progress
                              value={Math.min(100, Math.max(0, sub.percent))}
                              variant={subProgressVariant}
                              className="h-1"
                            />
                          )}

                          {/* Resumo de valores (Efetivado vs Pendente) da Subcategoria */}
                          <div className="flex items-center gap-2 text-xs text-text-secondary tabular-financial">
                            <span>Efetivado: {formatCurrency(sub.effective)}</span>
                            <span>•</span>
                            <span>Pendente: {formatCurrency(sub.pending)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
