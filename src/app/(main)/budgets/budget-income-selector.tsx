"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { Progress } from "@/components/ui/progress";
import type { BudgetIncomeSource, BudgetPlanItem } from "@/lib/budget-planner-utils";
import { roundCurrency } from "@/lib/budget-planner-utils";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { Banknote, Check, ChevronDown, ChevronUp, Sparkles, Wallet } from "lucide-react";
import { useState } from "react";

interface BudgetIncomeSelectorProps {
  availableIncomes: BudgetIncomeSource[];
  selectedIncomeIds: string[];
  items: BudgetPlanItem[];
  onToggleIncome: (incomeId: string) => void;
  onSelectAll: () => void;
}

export function BudgetIncomeSelector({
  availableIncomes,
  selectedIncomeIds,
  items,
  onToggleIncome,
  onSelectAll,
}: BudgetIncomeSelectorProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  const selectedSet = new Set(selectedIncomeIds);
  const selectedTotal = roundCurrency(
    availableIncomes.filter((inc) => selectedSet.has(inc.id)).reduce((acc, inc) => acc + inc.amount, 0),
  );

  if (availableIncomes.length === 0) {
    return (
      <Card variant="glass" className="p-5 flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="size-10 rounded-xl bg-income-soft text-income flex items-center justify-center shrink-0 border border-income-border">
            <Banknote className="size-5" />
          </div>
          <div>
            <h3 className="text-section-title text-foreground">
              Nenhuma receita fixa ou prevista cadastrada neste período
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Cadastre uma receita fixa ou lançamento de receita pelo botão global de Nova Transação para usar como base
              e distribuir seus limites.
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card variant="glass" className="p-4 sm:p-5 gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-xl bg-income-soft text-income flex items-center justify-center shrink-0 border border-income-border">
            <Wallet className="size-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-section-title text-foreground">Receitas Selecionadas</h3>
              <Badge variant="success" className="tabular-financial">
                {selectedIncomeIds.length} de {availableIncomes.length} ativas
              </Badge>
            </div>
            <p className="text-xs text-text-secondary mt-0.5">
              Selecione as receitas (fixas vigentes e avulsas do mês) que compõem a base do seu orçamento
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          <Badge variant="success" className="h-8 px-3 rounded-xl text-xs tabular-financial">
            Total: {formatCurrency(selectedTotal)}
          </Badge>
          {selectedIncomeIds.length < availableIncomes.length && (
            <Button type="button" variant="glass" size="sm" onClick={onSelectAll}>
              Selecionar todas
            </Button>
          )}
          <IconButton
            type="button"
            variant="ghost"
            size="sm"
            aria-label={isExpanded ? "Recolher seleção de receitas" : "Expandir seleção de receitas"}
            tooltip={isExpanded ? "Recolher seleção de receitas" : "Expandir seleção de receitas"}
            onClick={() => setIsExpanded((prev) => !prev)}
          >
            {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </IconButton>
        </div>
      </div>

      {isExpanded && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          {availableIncomes.map((inc) => {
            const isSelected = selectedSet.has(inc.id);
            const allocatedAmount = roundCurrency(
              items.filter((item) => item.incomeSourceId === inc.id).reduce((acc, item) => acc + item.amount, 0),
            );
            const committedPercent = inc.amount > 0 ? Math.min(100, (allocatedAmount / inc.amount) * 100) : 0;
            const remaining = roundCurrency(Math.max(0, inc.amount - allocatedAmount));

            return (
              <button
                key={inc.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onToggleIncome(inc.id)}
                className={cn(
                  "surface-base text-left rounded-2xl p-3.5 transition-[background-color,border-color,opacity] duration-150 cursor-pointer flex flex-col justify-between gap-2.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35",
                  isSelected
                    ? "border-income-border bg-income-soft/45 hover:border-income"
                    : "opacity-65 hover:opacity-95 hover:border-glass-border-elevated",
                )}
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={cn(
                        "size-5 rounded-md flex items-center justify-center shrink-0 border transition-colors",
                        isSelected
                          ? "bg-income border-income text-success-foreground"
                          : "border-border bg-surface-elevated text-transparent",
                      )}
                    >
                      <Check className="size-3.5 stroke-[3]" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-semibold text-xs sm:text-sm text-foreground block truncate">
                        {inc.name}
                      </span>
                      <div className="flex items-center gap-1.5 text-xs text-text-secondary truncate">
                        <span>{inc.categoryName}</span>
                        {inc.accountName && (
                          <>
                            <span>•</span>
                            <span className="truncate">{inc.accountName}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end shrink-0 gap-1">
                    <span className="font-bold text-xs sm:text-sm text-income tabular-financial">
                      {formatCurrency(inc.amount)}
                    </span>
                    {inc.isFixed && (
                      <Badge variant="success" className="h-5 px-1.5 text-xs">
                        <Sparkles className="size-2.5" /> Fixa
                      </Badge>
                    )}
                  </div>
                </div>

                {isSelected && (
                  <div className="space-y-1.5 w-full pt-2 border-t border-border/60">
                    <div className="flex items-center justify-between text-xs text-text-secondary tabular-financial">
                      <span>
                        Alocado: <strong className="text-foreground">{formatCurrency(allocatedAmount)}</strong> (
                        {formatPercentage(committedPercent, 0)})
                      </span>
                      <span>
                        Livre: <strong className="text-income">{formatCurrency(remaining)}</strong>
                      </span>
                    </div>
                    <Progress value={committedPercent} variant="income" className="h-1.5" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}
