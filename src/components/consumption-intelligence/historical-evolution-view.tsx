"use client";

import {
  CHART_AXIS_TICK_STYLE,
  CHART_BAR_CURSOR,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  ChartEmptyState,
} from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import type { HistoricalCompetencyPoint, HistoricalTrend } from "@/lib/consumption-intelligence";
import { formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import { TREND_META, formatCompactBRL, formatCurrencyBRL } from "./constants";

interface HistoricalEvolutionViewProps {
  months: HistoricalCompetencyPoint[];
  trend: HistoricalTrend;
  trendPercent: number | null;
  showBalance?: boolean;
}

interface EvolutionChartRow {
  label: string;
  realized: number;
  projectedExtra: number;
  raw: HistoricalCompetencyPoint;
}

interface EvolutionTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: EvolutionChartRow;
  }>;
  showBalance: boolean;
}

const evolutionChartConfig = {
  realized: {
    label: "Consumo recorrente",
    color: CHART_SEMANTIC_COLORS.income,
  },
  projectedExtra: {
    label: "Projeção restante",
    color: CHART_SEMANTIC_COLORS.projection,
  },
} satisfies ChartConfig;

function EvolutionTooltip({ active, payload, showBalance }: EvolutionTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const m = row.raw;

  return (
    <div className="surface-glass-elevated min-w-[225px] space-y-1.5 rounded-2xl px-3.5 py-2.5 text-xs text-popover-foreground">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5">
        <span className="font-semibold text-foreground">{m.label}</span>
        <Badge variant={m.isTarget ? "lavender" : m.hasValidData ? "success" : "outline"} className="h-5 px-2 text-xs">
          {m.isTarget ? "Competência atual" : m.hasValidData ? "Referência válida" : "Sem histórico"}
        </Badge>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-text-secondary">Consumo recorrente:</span>
        <span className="tabular-financial font-bold text-foreground">
          {m.hasValidData || m.isTarget ? formatCurrencyBRL(m.totalRecurring, showBalance) : "Sem dados"}
        </span>
      </div>
      {m.isTarget && m.projectedRecurring !== null && (
        <div className="flex justify-between gap-3">
          <span className="text-text-secondary">Previsão provável:</span>
          <span className="tabular-financial font-semibold text-info">
            {formatCurrencyBRL(m.projectedRecurring, showBalance)}
          </span>
        </div>
      )}
      <div className="space-y-0.5 border-t border-border/60 pt-1.5 text-xs text-text-secondary">
        <div className="flex justify-between gap-3">
          <span>Parceladas (separado):</span>
          <span className="tabular-financial text-info">{formatCurrencyBRL(m.installmentTotal, showBalance)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span>Fixas (excluídas):</span>
          <span className="tabular-financial text-foreground/90">{formatCurrencyBRL(m.fixedTotal, showBalance)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span>Extraordinárias (excluídas):</span>
          <span className="tabular-financial text-foreground/90">
            {formatCurrencyBRL(m.extraordinaryTotal, showBalance)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function HistoricalEvolutionView({
  months,
  trend,
  trendPercent,
  showBalance = true,
}: HistoricalEvolutionViewProps) {
  const trendMeta = TREND_META[trend];
  const chartData: EvolutionChartRow[] = months.map((m) => ({
    label: m.label,
    realized: m.totalRecurring,
    projectedExtra:
      m.isTarget && m.projectedRecurring !== null ? Math.max(0, m.projectedRecurring - m.totalRecurring) : 0,
    raw: m,
  }));

  if (months.length === 0) {
    return (
      <ChartEmptyState
        title="Sem histórico disponível"
        description="Não há competências suficientes para exibir a evolução histórica."
        className="min-h-[220px]"
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Evolução das 3 competências de referência</h3>
          <p className="text-xs text-text-secondary">
            Competências sem histórico válido não são tratadas como gasto zero no cálculo das médias.
          </p>
        </div>
        <Badge variant="outline" className={cn("gap-1.5 text-xs", trendMeta.badgeClass)}>
          {trend === "increasing" && <TrendingUp className="size-3.5" />}
          {trend === "decreasing" && <TrendingDown className="size-3.5" />}
          {(trend === "stable" || trend === "insufficient_data") && <Minus className="size-3.5" />}
          <span>
            {trendMeta.label}
            {trendPercent !== null
              ? ` (${trendPercent > 0 ? "+" : ""}${formatPercentage(trendPercent, 1)})`
              : ""}
          </span>
        </Badge>
      </div>

      <ChartContainer config={evolutionChartConfig} className="h-[220px] w-full aspect-auto">
        <BarChart accessibilityLayer data={chartData} margin={{ top: 10, right: 12, left: -8, bottom: 4 }}>
          <CartesianGrid {...CHART_GRID_PROPS} />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--foreground)", fontSize: 12 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tickFormatter={(v: number) => formatCompactBRL(v, showBalance)}
            tick={CHART_AXIS_TICK_STYLE}
            tickLine={false}
            axisLine={false}
            width={68}
          />
          <ChartTooltip cursor={CHART_BAR_CURSOR} content={<EvolutionTooltip showBalance={showBalance} />} />
          <Bar dataKey="realized" stackId="evo" radius={[4, 4, 0, 0]} barSize={32} isAnimationActive={false}>
            {chartData.map((entry) => (
              <Cell
                key={entry.label}
                fill={entry.raw.isTarget ? CHART_SEMANTIC_COLORS.income : "var(--chart-10)"}
                fillOpacity={entry.raw.isTarget ? 1 : entry.raw.hasValidData ? 0.55 : 0.2}
              />
            ))}
          </Bar>
          <Bar
            dataKey="projectedExtra"
            stackId="evo"
            fill={CHART_SEMANTIC_COLORS.projection}
            fillOpacity={0.32}
            stroke={CHART_SEMANTIC_COLORS.projection}
            strokeDasharray="3 2"
            radius={[6, 6, 0, 0]}
            barSize={32}
            isAnimationActive={false}
          />
        </BarChart>
      </ChartContainer>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {months.map((m) => (
          <div
            key={m.month}
            className={cn(
              "rounded-2xl border p-3.5 space-y-1",
              m.isTarget ? "border-primary/40 bg-primary/10" : "surface-base",
            )}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-bold text-foreground">{m.label}</span>
              <span className="text-xs text-text-secondary">
                {m.isTarget ? "Atual" : m.hasValidData ? `${m.transactionCount} lanç.` : "Sem dados"}
              </span>
            </div>
            <div className="tabular-financial text-sm font-bold text-foreground">
              {m.hasValidData || m.isTarget ? formatCurrencyBRL(m.totalRecurring, showBalance) : "—"}
            </div>
            {m.isTarget && m.projectedRecurring !== null && (
              <div className="tabular-financial text-xs font-medium text-info">
                Prev: {formatCurrencyBRL(m.projectedRecurring, showBalance)}
              </div>
            )}
            <div className="tabular-financial text-xs text-info/90">
              Parceladas: {formatCurrencyBRL(m.installmentTotal, showBalance)}
            </div>
            {!m.isTarget && (
              <div className="text-xs text-text-muted">
                {m.hasValidData ? "Incluída na média" : "Ignorada (sem histórico)"}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
