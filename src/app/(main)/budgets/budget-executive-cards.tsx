"use client";

import type { PillarDistribution } from "@/app/actions/budgets";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { BudgetPlannerSummary } from "@/lib/budget-planner-utils";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FolderOpen,
  Layers,
  PieChart,
  TrendingUp,
  Wallet,
} from "lucide-react";

interface BudgetExecutiveCardsProps {
  summary: BudgetPlannerSummary;
  incomeVariationPercent: number;
  pillars: PillarDistribution;
  selectedIncomesCount: number;
  totalAvailableIncomesCount: number;
}

export function BudgetExecutiveCards({
  summary,
  incomeVariationPercent,
  pillars,
  selectedIncomesCount,
  totalAvailableIncomesCount,
}: BudgetExecutiveCardsProps) {
  const {
    selectedIncomeTotal,
    totalBudgetedExpenses,
    projectedBalance,
    totalDistributed,
    totalUndistributed,
    distributedPercent,
    hasOverBudgetWarning,
  } = summary;

  const committedPercent = selectedIncomeTotal > 0 ? (totalBudgetedExpenses / selectedIncomeTotal) * 100 : 0;
  const isBalancePositive = projectedBalance >= -0.005;

  return (
    <div className="space-y-4">
      {/* 5 Indicadores Resumidos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* 1. Receita Prevista */}
        <Card variant="glass" className="p-4 gap-0 justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="size-7 rounded-lg bg-income-soft border border-income-border text-income flex items-center justify-center shrink-0">
                <ArrowUpRight className="size-3.5" />
              </div>
              <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider truncate">
                Receita
              </span>
            </div>
            <Badge variant="success" className="tabular-financial shrink-0">
              {selectedIncomesCount}/{totalAvailableIncomesCount} sel.
            </Badge>
          </div>

          <div className="my-2.5 min-w-0">
            <span className="block text-xl font-bold tracking-tight tabular-financial text-foreground whitespace-nowrap">
              {formatCurrency(selectedIncomeTotal)}
            </span>
          </div>

          <div
            className={cn(
              "flex items-center gap-1.5 text-xs font-medium tabular-financial",
              incomeVariationPercent >= 0 ? "text-income" : "text-expense",
            )}
          >
            <TrendingUp className="size-3.5 shrink-0" />
            <span className="truncate">
              {incomeVariationPercent >= 0
                ? `+${formatPercentage(incomeVariationPercent, 1)}`
                : formatPercentage(incomeVariationPercent, 1)}{" "}
              vs mês anterior
            </span>
          </div>
        </Card>

        {/* 2. Despesas Orçadas */}
        <Card variant="glass" className="p-4 gap-0 justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="size-7 rounded-lg bg-primary/15 border border-primary/30 text-primary flex items-center justify-center shrink-0">
                <PieChart className="size-3.5" />
              </div>
              <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider truncate">
                Orçado
              </span>
            </div>
            <Badge variant="lavender" className="tabular-financial shrink-0">
              {formatPercentage(committedPercent, 1)}
            </Badge>
          </div>

          <div className="my-2.5 min-w-0">
            <span className="block text-xl font-bold tracking-tight tabular-financial text-foreground whitespace-nowrap">
              {formatCurrency(totalBudgetedExpenses)}
            </span>
          </div>

          <div className="w-full space-y-1">
            <Progress
              value={Math.min(100, Math.max(0, committedPercent))}
              variant={committedPercent > 100 ? "expense" : "default"}
              className="h-1.5"
            />
          </div>
        </Card>

        {/* 3. Saldo Previsto */}
        <Card variant="glass" className="p-4 gap-0 justify-between">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                className={cn(
                  "size-6.5 rounded-lg border flex items-center justify-center shrink-0",
                  isBalancePositive
                    ? "bg-income-soft border-income-border text-income"
                    : "bg-expense-soft border-expense-border text-expense",
                )}
              >
                <Wallet className="size-3.5" />
              </div>
              <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wide whitespace-nowrap">
                Saldo
              </span>
            </div>
            {Math.abs(projectedBalance) < 0.01 && totalBudgetedExpenses > 0 ? (
              <Badge variant="success" className="shrink-0 px-2">
                <CheckCircle2 className="size-3" /> Zero
              </Badge>
            ) : hasOverBudgetWarning ? (
              <Badge variant="expense" className="shrink-0 px-2">
                <AlertTriangle className="size-3" /> Acima
              </Badge>
            ) : (
              <Badge variant="secondary" className="shrink-0 px-2">
                Livre
              </Badge>
            )}
          </div>

          <div className="my-2.5 min-w-0">
            <span
              className={cn(
                "block text-xl font-bold tracking-tight tabular-financial whitespace-nowrap",
                isBalancePositive ? "text-income" : "text-expense",
              )}
            >
              {formatCurrency(projectedBalance)}
            </span>
          </div>

          <div className="text-xs text-text-secondary truncate">
            {isBalancePositive
              ? "Receita menos despesas orçadas"
              : "Orçamento supera as receitas selecionadas"}
          </div>
        </Card>

        {/* 4. Total Distribuído */}
        <Card variant="glass" className="p-4 gap-0 justify-between">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="size-6.5 rounded-lg bg-info-soft border border-info-border text-info flex items-center justify-center shrink-0">
                <Layers className="size-3.5" />
              </div>
              <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wide whitespace-nowrap">
                Alocado
              </span>
            </div>
            <Badge variant="info" className="tabular-financial shrink-0 px-2">
              {formatPercentage(distributedPercent, 0)}
            </Badge>
          </div>

          <div className="my-2.5 min-w-0">
            <span className="block text-xl font-bold tracking-tight tabular-financial text-foreground whitespace-nowrap">
              {formatCurrency(totalDistributed)}
            </span>
          </div>

          <div className="w-full space-y-1">
            <Progress value={Math.min(100, Math.max(0, distributedPercent))} variant="info" className="h-1.5" />
          </div>
        </Card>

        {/* 5. Total Sem Distribuição */}
        <Card variant="glass" className="p-4 gap-0 justify-between sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                className={cn(
                  "size-6.5 rounded-lg border flex items-center justify-center shrink-0",
                  totalUndistributed > 0.005
                    ? "bg-warning-soft border-warning-border text-warning"
                    : "bg-income-soft border-income-border text-income",
                )}
              >
                <FolderOpen className="size-3.5" />
              </div>
              <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wide whitespace-nowrap">
                Avulsas
              </span>
            </div>
            <Badge
              variant={totalUndistributed > 0.005 ? "warning" : "success"}
              className="tabular-financial shrink-0 px-2"
            >
              {summary.unallocatedItems.length} {summary.unallocatedItems.length === 1 ? "item" : "itens"}
            </Badge>
          </div>

          <div className="my-2.5 min-w-0">
            <span className="block text-xl font-bold tracking-tight tabular-financial text-foreground whitespace-nowrap">
              {formatCurrency(totalUndistributed)}
            </span>
          </div>

          <div className="text-xs text-text-secondary truncate">
            {totalUndistributed > 0.005
              ? "Arraste para uma receita no mapa abaixo"
              : "Todas as despesas foram distribuídas"}
          </div>
        </Card>
      </div>

      {/* Barra de Distribuição por Pilar (Stacked Progress Bar) */}
      <Card variant="glass" className="p-5 gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-section-title text-foreground">Distribuição do Orçamento por Pilar</h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Visualização percentual das metas do Orçamento Base Zero
            </p>
          </div>
          <span className="text-xs font-semibold text-text-secondary tabular-financial">
            Total Base: <strong className="text-foreground">{formatCurrency(Math.max(selectedIncomeTotal, totalBudgetedExpenses))}</strong>
          </span>
        </div>

        {/* Segmented Stacked Progress Bar */}
        <div className="h-3 w-full rounded-full bg-surface-interactive overflow-hidden flex">
          {pillars.needsPercent > 0 && (
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  style={{ width: `${pillars.needsPercent}%` }}
                  className="bg-primary h-full transition-[width] duration-300"
                />
              </TooltipTrigger>
              <TooltipContent className="tabular-financial">
                Necessidades Fixas: {formatPercentage(pillars.needsPercent, 1)}
              </TooltipContent>
            </Tooltip>
          )}
          {pillars.lifestylePercent > 0 && (
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  style={{ width: `${pillars.lifestylePercent}%` }}
                  className="bg-warning h-full transition-[width] duration-300"
                />
              </TooltipTrigger>
              <TooltipContent className="tabular-financial">
                Estilo de Vida: {formatPercentage(pillars.lifestylePercent, 1)}
              </TooltipContent>
            </Tooltip>
          )}
          {pillars.goalsPercent > 0 && (
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  style={{ width: `${pillars.goalsPercent}%` }}
                  className="bg-income h-full transition-[width] duration-300"
                />
              </TooltipTrigger>
              <TooltipContent className="tabular-financial">
                Metas & Aportes: {formatPercentage(pillars.goalsPercent, 1)}
              </TooltipContent>
            </Tooltip>
          )}
          {pillars.freePercent > 0 && (
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  style={{ width: `${pillars.freePercent}%` }}
                  className="bg-info h-full transition-[width] duration-300"
                />
              </TooltipTrigger>
              <TooltipContent className="tabular-financial">
                Saldo Livre: {formatPercentage(pillars.freePercent, 1)}
              </TooltipContent>
            </Tooltip>
          )}
        </div>

        {/* Legend */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="flex items-center gap-2.5">
            <span className="size-3 rounded-full bg-primary shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-medium text-text-secondary truncate">Necessidades Fixas</span>
              <span className="text-xs font-bold text-foreground tabular-financial">
                {formatCurrency(pillars.needsAmount)}{" "}
                <span className="text-text-secondary font-normal">({formatPercentage(pillars.needsPercent, 0)})</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="size-3 rounded-full bg-warning shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-medium text-text-secondary truncate">Estilo de Vida</span>
              <span className="text-xs font-bold text-foreground tabular-financial">
                {formatCurrency(pillars.lifestyleAmount)}{" "}
                <span className="text-text-secondary font-normal">({formatPercentage(pillars.lifestylePercent, 0)})</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="size-3 rounded-full bg-income shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-medium text-text-secondary truncate">Metas & Aportes</span>
              <span className="text-xs font-bold text-foreground tabular-financial">
                {formatCurrency(pillars.goalsAmount)}{" "}
                <span className="text-text-secondary font-normal">({formatPercentage(pillars.goalsPercent, 0)})</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="size-3 rounded-full bg-info shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-medium text-text-secondary truncate">Saldo Livre</span>
              <span className="text-xs font-bold text-foreground tabular-financial">
                {formatCurrency(pillars.freeAmount)}{" "}
                <span className="text-text-secondary font-normal">({formatPercentage(pillars.freePercent, 0)})</span>
              </span>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
