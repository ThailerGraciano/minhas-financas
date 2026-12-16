"use client";

import { CategoryIcon } from "@/components/category-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { CategoryConsumptionSummary } from "@/lib/consumption-intelligence";
import { formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { AlertCircle, Filter, Layers } from "lucide-react";
import { CONFIDENCE_META, STATUS_META, formatCurrencyBRL } from "./constants";

interface CategoryBreakdownTableProps {
  categories: CategoryConsumptionSummary[];
  showBalance?: boolean;
  selectedCategoryId: number | null;
  onSelectCategory: (categoryId: number | null) => void;
  onAuditCategory?: (categoryId: number) => void;
}

export function CategoryBreakdownTable({
  categories,
  showBalance = true,
  selectedCategoryId,
  onSelectCategory,
  onAuditCategory,
}: CategoryBreakdownTableProps) {
  if (categories.length === 0) {
    return (
      <EmptyState
        surface="transparent"
        size="sm"
        icon={<Layers className="size-5 text-text-secondary" />}
        title="Nenhuma categoria recorrente"
        description="Nenhuma categoria com consumo recorrente encontrado nesta janela de análise."
        className="min-h-[180px]"
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
        <span>Clique em uma categoria para filtrar o gráfico semanal ou auditar os lançamentos.</span>
        {selectedCategoryId !== null && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onSelectCategory(null)}
            className="rounded-full border-primary/35 bg-primary/12 text-primary hover:bg-primary/20"
          >
            <Filter className="size-3" />
            Mostrar todas as categorias
          </Button>
        )}
      </div>

      {/* Mobile cards (surface-base sólido para 60fps em listas) */}
      <div className="grid grid-cols-1 gap-2.5 md:hidden">
        {categories.map((cat) => {
          const statusMeta = STATUS_META[cat.status];
          const confMeta = CONFIDENCE_META[cat.confidence];
          const isSelected = selectedCategoryId === cat.categoryId;

          return (
            <div
              key={cat.categoryId}
              className={cn(
                "rounded-2xl border p-3.5 space-y-2.5 transition-[background-color,border-color] duration-150",
                isSelected ? "border-primary/45 bg-primary/10" : "surface-base",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated">
                    <CategoryIcon name={cat.categoryIcon} className="size-4 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">{cat.categoryName}</div>
                    <div className="text-xs text-text-secondary">
                      {cat.referenceSource === "provisional_budget"
                        ? "Orçamento provisório"
                        : `${cat.validObservations}/3 comp. no histórico`}
                    </div>
                  </div>
                </div>
                <Badge variant="outline" className={cn("shrink-0 text-xs", statusMeta.badgeClass)}>
                  {statusMeta.label}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <span className="block text-xs text-text-secondary">Média semanal</span>
                  <span className="tabular-financial font-semibold text-foreground">
                    {cat.referenceSource === "none" ? "—" : formatCurrencyBRL(cat.weeklyHistoricalMean, showBalance)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-text-secondary">Realizado</span>
                  <span className="tabular-financial font-bold text-foreground">
                    {formatCurrencyBRL(cat.realizedTotal, showBalance)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-text-secondary">Previsão fechamento</span>
                  <span className="tabular-financial font-semibold text-info">
                    {cat.projectedClosing !== null
                      ? formatCurrencyBRL(cat.projectedClosing, showBalance)
                      : "Sem previsão"}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-text-secondary">Variação até hoje</span>
                  <span
                    className={cn(
                      "tabular-financial font-semibold",
                      cat.referenceSource === "none"
                        ? "text-text-secondary"
                        : cat.variationAmount > 0
                          ? "text-expense"
                          : "text-income",
                    )}
                  >
                    {cat.referenceSource === "none"
                      ? "—"
                      : `${cat.variationAmount > 0 ? "+" : ""}${formatCurrencyBRL(cat.variationAmount, showBalance)}`}
                    {cat.variationPercent !== null
                      ? ` (${cat.variationPercent > 0 ? "+" : ""}${formatPercentage(cat.variationPercent, 0)})`
                      : ""}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-border/60 pt-2 text-xs">
                <Badge variant="outline" className={cn("text-xs", confMeta.badgeClass)}>
                  Confiança: {confMeta.label}
                </Badge>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => onSelectCategory(isSelected ? null : cat.categoryId)}
                    className="text-primary hover:text-primary"
                  >
                    {isSelected ? "Limpar filtro" : "Ver no gráfico"}
                  </Button>
                  {onAuditCategory && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => onAuditCategory(cat.categoryId)}
                    >
                      Auditar
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop table (surface-base sem blur por linha para FPS máximo) */}
      <div className="surface-base hidden md:block overflow-x-auto rounded-2xl">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border/70 bg-surface-elevated/40 text-left text-text-secondary">
              <th className="py-3 px-3.5 font-medium">Categoria</th>
              <th className="py-3 px-3.5 font-medium text-right">Média semanal</th>
              <th className="py-3 px-3.5 font-medium text-right">Realizado</th>
              <th className="py-3 px-3.5 font-medium text-right">Previsão fech.</th>
              <th className="py-3 px-3.5 font-medium text-right">Variação (até hoje)</th>
              <th className="py-3 px-3.5 font-medium">Situação</th>
              <th className="py-3 px-3.5 font-medium">Confiança</th>
              <th className="py-3 px-3.5 font-medium text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {categories.map((cat) => {
              const statusMeta = STATUS_META[cat.status];
              const confMeta = CONFIDENCE_META[cat.confidence];
              const isSelected = selectedCategoryId === cat.categoryId;

              return (
                <tr
                  key={cat.categoryId}
                  className={cn(
                    "transition-colors duration-150 hover:bg-surface-elevated/70",
                    isSelected && "bg-primary/10 hover:bg-primary/15",
                  )}
                >
                  <td className="py-3 px-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-elevated">
                        <CategoryIcon name={cat.categoryIcon} className="size-3.5 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold text-foreground">
                          <span className="truncate max-w-[165px]">{cat.categoryName}</span>
                          {cat.referenceSource === "provisional_budget" && (
                            <span
                              title="Sem histórico suficiente: utilizando orçamento como referência provisória"
                              aria-label="Referência provisória baseada no orçamento"
                              className="inline-flex items-center text-warning"
                            >
                              <AlertCircle className="size-3.5" />
                            </span>
                          )}
                        </div>
                        <div className="tabular-financial text-xs text-text-secondary">
                          {cat.referenceSource === "provisional_budget"
                            ? "Orçamento provisório"
                            : `${cat.validObservations}/3 comp. válidas`}
                          {cat.budgetUsagePercent !== null
                            ? ` • ${formatPercentage(cat.budgetUsagePercent, 0)} orç.`
                            : ""}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="tabular-financial py-3 px-3.5 text-right text-text-secondary">
                    {cat.referenceSource === "none" ? "—" : formatCurrencyBRL(cat.weeklyHistoricalMean, showBalance)}
                  </td>
                  <td className="tabular-financial py-3 px-3.5 text-right font-bold text-foreground">
                    {formatCurrencyBRL(cat.realizedTotal, showBalance)}
                  </td>
                  <td className="tabular-financial py-3 px-3.5 text-right font-semibold text-info">
                    {cat.projectedClosing !== null
                      ? formatCurrencyBRL(cat.projectedClosing, showBalance)
                      : "Sem previsão"}
                  </td>
                  <td className="tabular-financial py-3 px-3.5 text-right">
                    {cat.referenceSource === "none" ? (
                      <span className="text-text-muted">—</span>
                    ) : (
                      <span
                        className={cn(
                          "font-semibold",
                          cat.variationAmount > 0 ? "text-expense" : "text-income",
                        )}
                      >
                        {cat.variationAmount > 0 ? "+" : ""}
                        {formatCurrencyBRL(cat.variationAmount, showBalance)}
                        {cat.variationPercent !== null && (
                          <span className="block text-xs opacity-90">
                            {cat.variationPercent > 0 ? "+" : ""}
                            {formatPercentage(cat.variationPercent, 1)}
                          </span>
                        )}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3.5">
                    <Badge variant="outline" className={cn("whitespace-nowrap text-xs", statusMeta.badgeClass)}>
                      {statusMeta.label}
                    </Badge>
                  </td>
                  <td className="py-3 px-3.5">
                    <Badge
                      variant="outline"
                      title={cat.confidenceReasons.join(" ")}
                      className={cn("whitespace-nowrap text-xs", confMeta.badgeClass)}
                    >
                      {confMeta.label}
                    </Badge>
                  </td>
                  <td className="py-3 px-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => onSelectCategory(isSelected ? null : cat.categoryId)}
                        className="text-primary hover:text-primary"
                      >
                        {isSelected ? "Limpar" : "Gráfico"}
                      </Button>
                      {onAuditCategory && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => onAuditCategory(cat.categoryId)}
                        >
                          Auditar
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
