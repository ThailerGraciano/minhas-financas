"use client";

import type { BalanceEvolutionPoint } from "@/app/actions/dashboard";
import {
  CHART_AXIS_TICK_STYLE,
  CHART_GRADIENTS,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  CHART_TOOLTIP_CURSOR,
  ChartEmptyState,
} from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { MASKED_CURRENCY, formatCompactCurrency, formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { useMemo } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";

interface BalanceEvolutionChartProps {
  data: BalanceEvolutionPoint[];
  showBalance?: boolean;
}

const COLOR_PAST = CHART_SEMANTIC_COLORS.lavender;
const COLOR_FUTURE = CHART_SEMANTIC_COLORS.projection;

const chartConfig = {
  balancePast: {
    label: "Saldo Real",
    color: COLOR_PAST,
  },
  balanceFuture: {
    label: "Projeção",
    color: COLOR_FUTURE,
  },
} satisfies ChartConfig;

export function BalanceEvolutionChart({ data, showBalance = true }: BalanceEvolutionChartProps) {
  const displayAmount = (value: number, showSign = false) =>
    showBalance ? formatCurrency(value, { showSign }) : MASKED_CURRENCY;

  const formatCompact = (value: number) => {
    if (!showBalance) return "••••";
    return formatCompactCurrency(value);
  };

  const lastRealPoint = useMemo(() => {
    return [...data].reverse().find((d) => !d.isFuture && d.balancePast !== null);
  }, [data]);

  const lastProjectedPoint = useMemo(() => {
    return [...data].reverse().find((d) => d.isFuture && d.balanceFuture !== null);
  }, [data]);

  if (data.length === 0) {
    return (
      <ChartEmptyState
        title="Sem dados de evolução"
        description="Nenhuma conta cadastrada para exibir o histórico e a projeção de saldo."
        className="min-h-[260px]"
      />
    );
  }

  const allValues = data.flatMap((d) => [d.balancePast, d.balanceFuture].filter((v): v is number => v !== null));
  const minVal = Math.min(...allValues);
  const maxVal = Math.max(...allValues);
  const padding = Math.max(Math.abs(maxVal - minVal) * 0.15, 100);
  const yDomain = [Math.floor(minVal - padding), Math.ceil(maxVal + padding)] as [number, number];

  const currentMonthLabel = data.find((d) => !d.isFuture && d.balanceFuture !== null)?.month;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
        {lastRealPoint && lastRealPoint.balancePast !== null && (
          <div className="surface-base flex items-center justify-between gap-3 rounded-xl p-3.5">
            <div className="min-w-0">
              <span className="block truncate text-xs font-medium text-text-secondary">
                Último Saldo Real ({lastRealPoint.month})
              </span>
              <span className="text-metric-sm tabular-financial mt-0.5 block text-foreground whitespace-nowrap">
                {displayAmount(lastRealPoint.balancePast)}
              </span>
            </div>
            <Badge variant="lavender" className="shrink-0">
              Realizado
            </Badge>
          </div>
        )}

        {lastProjectedPoint && lastProjectedPoint.balanceFuture !== null && (
          <div className="surface-base flex items-center justify-between gap-3 rounded-xl p-3.5">
            <div className="min-w-0">
              <span className="block truncate text-xs font-medium text-text-secondary">
                Saldo Projetado em 6m ({lastProjectedPoint.month})
              </span>
              <span className="text-metric-sm tabular-financial mt-0.5 block text-info whitespace-nowrap">
                {displayAmount(lastProjectedPoint.balanceFuture)}
              </span>
            </div>
            <Badge variant="info" className="shrink-0">
              Projeção
            </Badge>
          </div>
        )}
      </div>

      <ChartContainer config={chartConfig} className="h-[280px] sm:h-[300px] w-full aspect-auto">
        <AreaChart accessibilityLayer data={data} margin={{ top: 16, right: 16, left: -4, bottom: 0 }}>
          <defs>
            <linearGradient id="colorBalancePast" x1="0" y1="0" x2="0" y2="1">
              {CHART_GRADIENTS.lavender.stops.map((stop) => (
                <stop
                  key={stop.offset}
                  offset={stop.offset}
                  stopColor={stop.stopColor}
                  stopOpacity={stop.stopOpacity}
                />
              ))}
            </linearGradient>
            <linearGradient id="colorBalanceFuture" x1="0" y1="0" x2="0" y2="1">
              {CHART_GRADIENTS.periwinkle.stops.map((stop) => (
                <stop
                  key={stop.offset}
                  offset={stop.offset}
                  stopColor={stop.stopColor}
                  stopOpacity={stop.stopOpacity}
                />
              ))}
            </linearGradient>
          </defs>

          <CartesianGrid {...CHART_GRID_PROPS} />

          <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} tick={CHART_AXIS_TICK_STYLE} />

          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            domain={yDomain}
            tickFormatter={formatCompact}
            tick={CHART_AXIS_TICK_STYLE}
            width={72}
          />

          {currentMonthLabel && (
            <ReferenceLine
              x={currentMonthLabel}
              stroke="var(--chart-axis)"
              strokeDasharray="4 4"
              strokeWidth={1}
              label={{
                value: "Hoje",
                position: "insideTopRight",
                fontSize: 12,
                fill: "var(--chart-label)",
                dy: -4,
              }}
            />
          )}

          <ChartTooltip
            cursor={CHART_TOOLTIP_CURSOR}
            content={({ active, payload }) => {
              if (active && payload && payload.length) {
                const point = payload[0].payload as BalanceEvolutionPoint;
                const pointIndex = data.findIndex((d) => d.month === point.month);
                const prevPoint = pointIndex > 0 ? data[pointIndex - 1] : null;

                const currentVal = point.isFuture
                  ? (point.balanceFuture ?? 0)
                  : (point.balancePast ?? point.balanceFuture ?? 0);

                const prevVal = prevPoint
                  ? prevPoint.isFuture
                    ? (prevPoint.balanceFuture ?? 0)
                    : (prevPoint.balancePast ?? prevPoint.balanceFuture ?? 0)
                  : null;

                const diff = prevVal !== null ? currentVal - prevVal : null;

                return (
                  <div className="surface-glass-elevated min-w-[210px] space-y-2 rounded-2xl p-3 text-xs text-popover-foreground">
                    <div className="flex items-center justify-between border-b border-border/60 pb-1.5">
                      <span className="font-semibold text-foreground">{point.month}</span>
                      <Badge variant={point.isFuture ? "info" : "success"} className="h-5 px-2 text-xs">
                        {point.isFuture ? "Projeção" : "Real"}
                      </Badge>
                    </div>

                    <div className="space-y-0.5">
                      <div className="text-xs font-medium text-text-secondary">Saldo no período</div>
                      <div className="text-metric-sm tabular-financial text-foreground">{displayAmount(currentVal)}</div>
                    </div>

                    {diff !== null && (
                      <div className="flex justify-between gap-3 border-t border-border/60 pt-1.5 text-xs">
                        <span className="text-text-secondary">Variação:</span>
                        <span
                          className={cn(
                            "tabular-financial font-bold",
                            diff > 0 ? "text-income" : diff < 0 ? "text-expense" : "text-foreground",
                          )}
                        >
                          {displayAmount(diff, diff > 0)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              }
              return null;
            }}
          />

          <Area
            type="monotone"
            dataKey="balancePast"
            name="balancePast"
            stroke={COLOR_PAST}
            strokeWidth={3}
            fill="url(#colorBalancePast)"
            dot={false}
            activeDot={{ r: 5, fill: COLOR_PAST, stroke: "var(--background)", strokeWidth: 2 }}
            connectNulls
            isAnimationActive={false}
          />

          <Area
            type="monotone"
            dataKey="balanceFuture"
            name="balanceFuture"
            stroke={COLOR_FUTURE}
            strokeWidth={2.5}
            strokeDasharray="6 4"
            fill="url(#colorBalanceFuture)"
            dot={false}
            activeDot={{ r: 5, fill: COLOR_FUTURE, stroke: "var(--background)", strokeWidth: 2 }}
            connectNulls
            isAnimationActive={false}
          />
        </AreaChart>
      </ChartContainer>
    </div>
  );
}

export { COLOR_FUTURE, COLOR_PAST };
