"use client";

import type {
  OpenInvoiceCardSummary,
  OpenInvoiceCategoryItem,
  OpenInvoicesAnalysisData,
} from "@/app/actions/dashboard";
import {
  CHART_AXIS_TICK_STYLE,
  CHART_BAR_CURSOR,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  ChartEmptyState,
} from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import { MASKED_CURRENCY, formatCompactCurrency, formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { AlertTriangle, CalendarClock, CreditCard, Flame, Layers, Repeat, ShoppingBag } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";

interface OpenInvoiceXrayChartProps {
  data: OpenInvoicesAnalysisData;
  showBalance?: boolean;
}

interface ChartCategoryRow {
  name: string;
  fatura: number;
  orcamento: number;
  hasBudget: boolean;
  percentOfInvoice: number;
  percentOfBudget: number;
  installmentAmount: number;
  fixedAmount: number;
  variableAmount: number;
  transactionCount: number;
  isOverBudget: boolean;
  isNearBudget: boolean;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: ChartCategoryRow;
  }>;
  displayAmount: (value: number) => string;
}

const xrayChartConfig = {
  fatura: {
    label: "Fatura aberta",
    color: CHART_SEMANTIC_COLORS.lavender,
  },
  orcamento: {
    label: "Orçamento",
    color: "var(--chart-axis)",
  },
} satisfies ChartConfig;

function OpenInvoiceTooltip({ active, payload, displayAmount }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="surface-glass-elevated min-w-[225px] rounded-2xl px-3.5 py-2.5 text-xs text-popover-foreground">
      <div className="mb-2 flex items-center justify-between gap-3 border-b border-border/60 pb-1.5">
        <span className="font-semibold text-foreground">{row.name}</span>
        <span className="tabular-financial text-xs text-text-secondary">
          {formatPercentage(row.percentOfInvoice)} da fatura
        </span>
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-text-secondary">Na fatura aberta:</span>
          <span className="tabular-financial font-bold text-foreground">{displayAmount(row.fatura)}</span>
        </div>
        {row.hasBudget ? (
          <div className="flex items-center justify-between gap-4">
            <span className="text-text-secondary">Orçamento da categoria:</span>
            <span className="tabular-financial font-medium text-text-secondary">{displayAmount(row.orcamento)}</span>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <span className="text-text-secondary">Orçamento:</span>
            <span className="italic text-text-muted">Não definido</span>
          </div>
        )}
        {row.hasBudget && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-text-secondary">Consumo do teto:</span>
            <span
              className={cn(
                "tabular-financial font-semibold",
                row.isOverBudget ? "text-expense" : row.isNearBudget ? "text-warning" : "text-income",
              )}
            >
              {formatPercentage(row.percentOfBudget, 0)}
            </span>
          </div>
        )}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 border-t border-border/60 pt-1.5 text-xs">
        <div>
          <span className="block text-text-secondary">Novos</span>
          <span className="tabular-financial font-medium text-income">{displayAmount(row.variableAmount)}</span>
        </div>
        <div>
          <span className="block text-text-secondary">Parcelas</span>
          <span className="tabular-financial font-medium text-info">{displayAmount(row.installmentAmount)}</span>
        </div>
        <div>
          <span className="block text-text-secondary">Fixas</span>
          <span className="tabular-financial font-medium text-warning">{displayAmount(row.fixedAmount)}</span>
        </div>
      </div>
    </div>
  );
}

export function OpenInvoiceXrayChart({ data, showBalance = true }: OpenInvoiceXrayChartProps) {
  const [selectedCardId, setSelectedCardId] = useState<string>("all");

  const displayAmount = (value: number) => (showBalance ? formatCurrency(value) : MASKED_CURRENCY);
  const formatCompact = (value: number) => (showBalance ? formatCompactCurrency(value) : "••••");

  const selectedCard: OpenInvoiceCardSummary | null = useMemo(() => {
    if (selectedCardId === "all") return null;
    return data.cards.find((c) => String(c.cardId) === selectedCardId) ?? null;
  }, [data.cards, selectedCardId]);

  const activeSummary = useMemo(() => {
    if (selectedCard) {
      return {
        totalAmount: selectedCard.totalAmount,
        installmentAmount: selectedCard.installmentAmount,
        fixedAmount: selectedCard.fixedAmount,
        variableAmount: selectedCard.variableAmount,
        limit: selectedCard.creditLimit,
        daysUntilClosing: selectedCard.daysUntilClosing,
        dailyPace: selectedCard.dailyPace,
        categories: selectedCard.categories,
      };
    }
    return {
      totalAmount: data.consolidated.totalAmount,
      installmentAmount: data.consolidated.installmentAmount,
      fixedAmount: data.consolidated.fixedAmount,
      variableAmount: data.consolidated.variableAmount,
      limit: data.consolidated.totalLimit,
      daysUntilClosing: data.consolidated.nearestClosingDays,
      dailyPace: data.consolidated.dailyPace,
      categories: data.consolidated.categories,
    };
  }, [selectedCard, data.consolidated]);

  const composition = useMemo(() => {
    const total = activeSummary.totalAmount;
    if (total <= 0) {
      return { variablePct: 0, installmentPct: 0, fixedPct: 0 };
    }
    return {
      variablePct: (activeSummary.variableAmount / total) * 100,
      installmentPct: (activeSummary.installmentAmount / total) * 100,
      fixedPct: (activeSummary.fixedAmount / total) * 100,
    };
  }, [activeSummary]);

  const chartRows: ChartCategoryRow[] = useMemo(() => {
    return activeSummary.categories.slice(0, 8).map((cat: OpenInvoiceCategoryItem) => {
      const hasBudget = cat.budgetLimit > 0;
      return {
        name: cat.categoryName,
        fatura: cat.totalAmount,
        orcamento: cat.budgetLimit,
        hasBudget,
        percentOfInvoice: cat.percentOfInvoice,
        percentOfBudget: cat.percentOfBudget,
        installmentAmount: cat.installmentAmount,
        fixedAmount: cat.fixedAmount,
        variableAmount: cat.variableAmount,
        transactionCount: cat.transactionCount,
        isOverBudget: hasBudget && cat.totalAmount > cat.budgetLimit,
        isNearBudget: hasBudget && cat.totalAmount <= cat.budgetLimit && cat.percentOfBudget >= 80,
      };
    });
  }, [activeSummary.categories]);

  const limitUsagePct =
    activeSummary.limit > 0 ? Math.min(100, (activeSummary.totalAmount / activeSummary.limit) * 100) : 0;

  if (!data.cards || data.cards.length === 0) {
    return (
      <ChartEmptyState
        icon={<CreditCard className="size-5 text-text-secondary" />}
        title="Nenhum cartão cadastrado"
        description="Adicione um cartão de crédito para acompanhar o raio-x da fatura em aberto."
      />
    );
  }

  const chartHeight = Math.max(220, chartRows.length * 46);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        {data.cards.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={selectedCardId === "all" ? "default" : "glass"}
              selected={selectedCardId === "all"}
              onClick={() => setSelectedCardId("all")}
              className="rounded-full"
            >
              Todos os cartões
            </Button>
            {data.cards.map((card) => {
              const isActive = selectedCardId === String(card.cardId);
              return (
                <Button
                  key={card.cardId}
                  type="button"
                  size="sm"
                  variant={isActive ? "default" : "glass"}
                  selected={isActive}
                  onClick={() => setSelectedCardId(String(card.cardId))}
                  className="rounded-full"
                >
                  <CreditCard className="size-3.5" />
                  {card.cardName}
                </Button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="surface-base rounded-xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-text-secondary">
                Fatura em aberto
              </span>
              <Badge variant="lavender">
                {selectedCard ? selectedCard.invoiceLabel : "Ciclo atual"}
              </Badge>
            </div>
            <p className="text-metric tabular-financial mt-1.5 text-foreground">
              {displayAmount(activeSummary.totalAmount)}
            </p>
            {activeSummary.limit > 0 && (
              <div className="mt-2.5 space-y-1">
                <div className="flex justify-between text-xs text-text-secondary">
                  <span>Uso do limite</span>
                  <span className="tabular-financial font-medium text-foreground">
                    {formatPercentage(limitUsagePct, 0)}
                  </span>
                </div>
                <Progress
                  value={limitUsagePct}
                  variant={limitUsagePct >= 90 ? "expense" : limitUsagePct >= 70 ? "warning" : "default"}
                  className="h-1.5"
                />
              </div>
            )}
          </div>

          <div className="surface-base flex flex-col justify-between rounded-xl p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-text-secondary">
              <CalendarClock className="size-3.5 text-primary" />
              <span>{selectedCard ? "Fechamento do cartão" : "Próximo fechamento"}</span>
            </div>
            <div className="mt-1.5">
              <p className="text-metric text-foreground">
                {activeSummary.daysUntilClosing === 0
                  ? "Fecha hoje"
                  : activeSummary.daysUntilClosing === 1
                    ? "Falta 1 dia"
                    : `Faltam ${activeSummary.daysUntilClosing ?? 0} dias`}
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                {selectedCard
                  ? `Fecha ${selectedCard.closingDateLabel} • Vence ${selectedCard.dueDateLabel}`
                  : "Considerando o cartão que fecha primeiro"}
              </p>
            </div>
          </div>

          <div className="surface-base flex flex-col justify-between rounded-xl p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-text-secondary">
              <Flame className="size-3.5 text-warning" />
              <span>Ritmo médio diário</span>
            </div>
            <div className="mt-1.5">
              <p className="text-metric tabular-financial text-foreground">
                {displayAmount(activeSummary.dailyPace)}
                <span className="ml-1 text-xs font-normal text-text-secondary">/dia</span>
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                Novos gastos:{" "}
                <span className="tabular-financial font-medium text-foreground">
                  {displayAmount(activeSummary.variableAmount)}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Barra de Composição: Novos (Variáveis) vs Parcelas vs Fixas */}
      {activeSummary.totalAmount > 0 && (
        <div className="surface-base rounded-xl p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">Composição da fatura em aberto</span>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-text-secondary">
                <span className="size-2.5 rounded-full bg-income" />
                <ShoppingBag className="size-3 text-income" />
                <span className="tabular-financial">Novos ({formatPercentage(composition.variablePct, 0)})</span>
              </span>
              <span className="flex items-center gap-1.5 text-text-secondary">
                <span className="size-2.5 rounded-full bg-info" />
                <Layers className="size-3 text-info" />
                <span className="tabular-financial">Parcelas ({formatPercentage(composition.installmentPct, 0)})</span>
              </span>
              <span className="flex items-center gap-1.5 text-text-secondary">
                <span className="size-2.5 rounded-full bg-warning" />
                <Repeat className="size-3 text-warning" />
                <span className="tabular-financial">Fixas ({formatPercentage(composition.fixedPct, 0)})</span>
              </span>
            </div>
          </div>

          <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-interactive">
            {composition.variablePct > 0 && (
              <div
                className="h-full bg-income transition-[width] duration-300"
                style={{ width: `${composition.variablePct}%` }}
                title={`Novos gastos: ${displayAmount(activeSummary.variableAmount)}`}
              />
            )}
            {composition.installmentPct > 0 && (
              <div
                className="h-full bg-info transition-[width] duration-300"
                style={{ width: `${composition.installmentPct}%` }}
                title={`Parcelas: ${displayAmount(activeSummary.installmentAmount)}`}
              />
            )}
            {composition.fixedPct > 0 && (
              <div
                className="h-full bg-warning transition-[width] duration-300"
                style={{ width: `${composition.fixedPct}%` }}
                title={`Fixas: ${displayAmount(activeSummary.fixedAmount)}`}
              />
            )}
          </div>
        </div>
      )}

      {/* Gráfico por Categoria vs Orçamento */}
      {chartRows.length === 0 ? (
        <ChartEmptyState
          title="Nenhum gasto nesta fatura"
          description="Nenhum gasto lançado nesta fatura em aberto ainda."
          className="min-h-[180px]"
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Gastos na Fatura vs. Orçamento da Categoria</h3>
              <p className="text-xs text-text-secondary">
                Compare quanto a fatura aberta já consumiu do orçamento mensal de cada categoria
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-text-secondary">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-primary" />
                Fatura aberta
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-text-muted/40" />
                Orçamento
              </span>
            </div>
          </div>

          <ChartContainer config={xrayChartConfig} style={{ height: chartHeight }} className="w-full aspect-auto">
            <BarChart data={chartRows} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 4 }} barGap={4}>
              <CartesianGrid {...CHART_GRID_PROPS} horizontal={false} vertical />
              <XAxis
                type="number"
                tickFormatter={formatCompact}
                tick={CHART_AXIS_TICK_STYLE}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={108}
                tick={{ fill: "var(--foreground)", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <ChartTooltip
                cursor={CHART_BAR_CURSOR}
                content={<OpenInvoiceTooltip displayAmount={displayAmount} />}
              />
              <Bar dataKey="fatura" name="Fatura aberta" radius={[0, 6, 6, 0]} barSize={14} isAnimationActive={false}>
                {chartRows.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={
                      entry.isOverBudget
                        ? CHART_SEMANTIC_COLORS.expense
                        : entry.isNearBudget
                          ? CHART_SEMANTIC_COLORS.warning
                          : CHART_SEMANTIC_COLORS.lavender
                    }
                  />
                ))}
              </Bar>
              <Bar
                dataKey="orcamento"
                name="Orçamento"
                fill="var(--chart-axis)"
                radius={[0, 6, 6, 0]}
                barSize={10}
                isAnimationActive={false}
              />
            </BarChart>
          </ChartContainer>

          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
            {chartRows.slice(0, 6).map((row) => (
              <div
                key={row.name}
                className="surface-base flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-medium text-foreground">{row.name}</span>
                    {row.isOverBudget && <AlertTriangle className="size-3.5 shrink-0 text-expense" />}
                  </div>
                  <span className="tabular-financial text-xs text-text-secondary">
                    {row.hasBudget
                      ? `${displayAmount(row.fatura)} de ${displayAmount(row.orcamento)}`
                      : `${displayAmount(row.fatura)} • Sem orçamento`}
                  </span>
                </div>
                {row.hasBudget ? (
                  <Badge
                    variant={row.isOverBudget ? "expense" : row.isNearBudget ? "warning" : "success"}
                    className="tabular-financial shrink-0"
                  >
                    {formatPercentage(row.percentOfBudget, 0)}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="tabular-financial shrink-0">
                    {formatPercentage(row.percentOfInvoice, 0)} fatura
                  </Badge>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
