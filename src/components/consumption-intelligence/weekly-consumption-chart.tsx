"use client";

import {
  CHART_AXIS_TICK_STYLE,
  CHART_BAR_CURSOR,
  CHART_GRADIENTS,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  ChartEmptyState,
} from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { WeeklyConsumptionPoint } from "@/lib/consumption-intelligence";
import { formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { useMemo, useState } from "react";
import { Area, Bar, CartesianGrid, Cell, ComposedChart, Line, XAxis, YAxis } from "recharts";
import { CONFIDENCE_META, STATUS_META, formatCompactBRL, formatCurrencyBRL } from "./constants";

interface WeeklyConsumptionChartProps {
  weeks: WeeklyConsumptionPoint[];
  showBalance?: boolean;
  onSelectWeek?: (weekNumber: 1 | 2 | 3 | 4 | 5) => void;
}

type ChartViewMode = "full_with_projection" | "to_date_only";

interface WeeklyChartRow {
  weekNumber: 1 | 2 | 3 | 4 | 5;
  label: string;
  dateRangeLabel: string;
  actualDisplay: number;
  projectedRemainingDisplay: number;
  expectedDisplay: number;
  bandBase: number;
  bandSpan: number;
  bandHigh: number;
  raw: WeeklyConsumptionPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: WeeklyChartRow;
  }>;
  showBalance: boolean;
  mode: ChartViewMode;
}

const weeklyChartConfig = {
  actualDisplay: {
    label: "Consumo realizado",
    color: CHART_SEMANTIC_COLORS.income,
  },
  projectedRemainingDisplay: {
    label: "Projeção restante",
    color: CHART_SEMANTIC_COLORS.projection,
  },
  expectedDisplay: {
    label: "Média esperada",
    color: "var(--chart-axis)",
  },
  bandSpan: {
    label: "Faixa histórica",
    color: CHART_SEMANTIC_COLORS.lavender,
  },
} satisfies ChartConfig;

function WeeklyConsumptionTooltip({ active, payload, showBalance, mode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const w = row.raw;
  const statusMeta = STATUS_META[w.status];
  const confMeta = CONFIDENCE_META[w.confidence];

  return (
    <div className="surface-glass-elevated min-w-[250px] max-w-[310px] space-y-2 rounded-2xl px-3.5 py-3 text-xs text-popover-foreground">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5">
        <div>
          <span className="font-semibold text-foreground">{w.label}</span>
          <span className="ml-1.5 text-xs text-text-secondary">({w.dateRangeLabel})</span>
        </div>
        <Badge variant="outline" className={cn("h-5 px-2 text-xs", statusMeta.badgeClass)}>
          {statusMeta.label}
        </Badge>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <span className="text-text-secondary">
            {w.isPartial ? `Realizado (${w.elapsedDays}/${w.dayCount}d):` : "Consumo realizado:"}
          </span>
          <span className="tabular-financial font-bold text-foreground">
            {formatCurrencyBRL(w.actualToDate, showBalance)}
          </span>
        </div>

        {w.state !== "future" && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-text-secondary">
              {w.isPartial ? `Esperado até dia ${w.elapsedDays}:` : "Média histórica esperada:"}
            </span>
            <span className="tabular-financial font-semibold text-foreground/90">
              {w.referenceSource === "none" ? "Sem base" : formatCurrencyBRL(w.expectedToDateMean, showBalance)}
            </span>
          </div>
        )}

        {w.state !== "future" && w.referenceSource !== "none" && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-text-secondary">Diferença equivalente:</span>
            <span
              className={cn(
                "tabular-financial font-semibold",
                w.differenceAmount > 0 ? "text-expense" : "text-income",
              )}
            >
              {w.differenceAmount > 0 ? "+" : ""}
              {formatCurrencyBRL(w.differenceAmount, showBalance)}
              {w.differencePercent !== null
                ? ` (${w.differencePercent > 0 ? "+" : ""}${formatPercentage(w.differencePercent, 0)})`
                : ""}
            </span>
          </div>
        )}

        {(mode === "full_with_projection" || w.state !== "completed") && w.state !== "completed" && (
          <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-1">
            <span className="text-text-secondary">Previsão da semana:</span>
            <span className="tabular-financial font-bold text-info">
              {formatCurrencyBRL(w.projectedTotal, showBalance)}
            </span>
          </div>
        )}

        {w.referenceSource === "history" && (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="text-text-secondary">Média semana cheia:</span>
              <span className="tabular-financial text-text-secondary">
                {formatCurrencyBRL(w.expectedFullMean, showBalance)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-text-secondary">Faixa histórica:</span>
              <span className="tabular-financial text-primary">
                {formatCurrencyBRL(w.varianceBandLow, showBalance)} –{" "}
                {formatCurrencyBRL(w.varianceBandHigh, showBalance)}
              </span>
            </div>
          </>
        )}

        {w.referenceSource === "provisional_budget" && (
          <div className="pt-0.5 text-xs text-warning">
            Referência provisória baseada no orçamento (sem histórico).
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-1.5 text-xs text-text-secondary">
        <span>
          Base: {w.validObservations}/3 comp. • Confiança:{" "}
          <strong className={cn("font-semibold", confMeta.textClass)}>{confMeta.label}</strong>
        </span>
        <span className="font-medium text-primary">Clique p/ auditar</span>
      </div>
    </div>
  );
}

export function WeeklyConsumptionChart({
  weeks,
  showBalance = true,
  onSelectWeek,
}: WeeklyConsumptionChartProps) {
  const hasPartialWeek = weeks.some((w) => w.isPartial);
  const [mode, setMode] = useState<ChartViewMode>("full_with_projection");

  const chartData: WeeklyChartRow[] = useMemo(() => {
    return weeks.map((w) => {
      if (mode === "to_date_only") {
        const expected = w.state === "future" ? 0 : w.expectedToDateMean;
        const std =
          w.state === "future"
            ? 0
            : w.validObservations >= 2
              ? Math.max(w.expectedToDateStdDev, expected * 0.1)
              : w.validObservations === 1
                ? expected * 0.15
                : 0;
        const low = w.referenceSource === "history" && w.state !== "future" ? Math.max(0, expected - std) : 0;
        const high = w.referenceSource === "history" && w.state !== "future" ? expected + std : 0;

        return {
          weekNumber: w.weekNumber,
          label: w.label,
          dateRangeLabel: w.dateRangeLabel,
          actualDisplay: w.actualToDate,
          projectedRemainingDisplay: 0,
          expectedDisplay: expected,
          bandBase: low,
          bandSpan: Math.max(0, high - low),
          bandHigh: high,
          raw: w,
        };
      }

      return {
        weekNumber: w.weekNumber,
        label: w.label,
        dateRangeLabel: w.dateRangeLabel,
        actualDisplay: w.actualToDate,
        projectedRemainingDisplay: w.state === "completed" ? 0 : w.projectedRemaining,
        expectedDisplay: w.expectedFullMean,
        bandBase: w.varianceBandLow,
        bandSpan: Math.max(0, w.varianceBandHigh - w.varianceBandLow),
        bandHigh: w.varianceBandHigh,
        raw: w,
      };
    });
  }, [weeks, mode]);

  if (weeks.length === 0) {
    return (
      <ChartEmptyState
        title="Sem dados semanais"
        description="Nenhuma semana calculada para esta competência."
        className="min-h-[240px]"
      />
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3.5 text-xs text-text-secondary">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-income" />
            Realizado
          </span>
          {mode === "full_with_projection" && (
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm border border-info bg-info-soft" />
              Projeção restante
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-text-muted/50" />
            Média esperada
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-3.5 rounded-sm border border-primary/55 bg-primary/20" />
            Faixa histórica
          </span>
        </div>

        {hasPartialWeek && (
          <Tabs
            value={mode}
            onValueChange={(value) => {
              if (value === "full_with_projection" || value === "to_date_only") {
                setMode(value);
              }
            }}
          >
            <TabsList variant="pills" aria-label="Modo de comparação semanal" className="min-h-8 p-0.5">
              <TabsTrigger value="full_with_projection" className="h-7 px-3 text-xs">
                Semana c/ projeção
              </TabsTrigger>
              <TabsTrigger value="to_date_only" className="h-7 px-3 text-xs">
                Equivalente até hoje
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}
      </div>

      <ChartContainer config={weeklyChartConfig} className="h-[270px] sm:h-[300px] w-full aspect-auto">
        <ComposedChart
          accessibilityLayer
          data={chartData}
          margin={{ top: 12, right: 12, left: -8, bottom: 4 }}
          barGap={6}
          onClick={(state) => {
            if (!onSelectWeek) return;
            const rawIdx = state?.activeTooltipIndex;
            const idx = rawIdx !== undefined && rawIdx !== null ? Number(rawIdx) : -1;
            if (Number.isInteger(idx) && idx >= 0 && idx < chartData.length) {
              onSelectWeek(chartData[idx].weekNumber);
            }
          }}
        >
          <defs>
            <linearGradient id="ciVarianceBandFill" x1="0" y1="0" x2="0" y2="1">
              {CHART_GRADIENTS.lavender.stops.map((stop) => (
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
          <ChartTooltip
            cursor={CHART_BAR_CURSOR}
            content={<WeeklyConsumptionTooltip showBalance={showBalance} mode={mode} />}
          />

          {/* Faixa de variação histórica (base transparente + amplitude da banda) */}
          <Area
            type="monotone"
            dataKey="bandBase"
            stackId="varianceBand"
            stroke="none"
            fill="transparent"
            isAnimationActive={false}
            legendType="none"
            tooltipType="none"
          />
          <Area
            type="monotone"
            dataKey="bandSpan"
            stackId="varianceBand"
            stroke={CHART_SEMANTIC_COLORS.lavender}
            strokeOpacity={0.55}
            strokeWidth={1.5}
            strokeDasharray="3 3"
            fill="url(#ciVarianceBandFill)"
            isAnimationActive={false}
            name="Faixa histórica"
          />

          {/* Barra de média histórica esperada */}
          <Bar
            dataKey="expectedDisplay"
            name="Média esperada"
            fill="var(--chart-axis)"
            radius={[6, 6, 0, 0]}
            barSize={22}
            cursor="pointer"
            isAnimationActive={false}
          />

          {/* Barra empilhada: Realizado + Projeção restante */}
          <Bar
            dataKey="actualDisplay"
            stackId="actual"
            name="Consumo realizado"
            radius={[3, 3, 0, 0]}
            barSize={22}
            cursor="pointer"
            isAnimationActive={false}
          >
            {chartData.map((entry) => (
              <Cell key={entry.label} fill={STATUS_META[entry.raw.status].barColor} />
            ))}
          </Bar>

          {mode === "full_with_projection" && (
            <Bar
              dataKey="projectedRemainingDisplay"
              stackId="actual"
              name="Projeção restante"
              fill={CHART_SEMANTIC_COLORS.projection}
              fillOpacity={0.28}
              stroke={CHART_SEMANTIC_COLORS.projection}
              strokeDasharray="3 2"
              radius={[6, 6, 0, 0]}
              barSize={22}
              cursor="pointer"
              isAnimationActive={false}
            />
          )}

          {/* Linha guia da média esperada */}
          <Line
            type="monotone"
            dataKey="expectedDisplay"
            stroke="var(--text-secondary)"
            strokeOpacity={0.7}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={{ r: 3, fill: "var(--foreground)", strokeWidth: 0 }}
            activeDot={{ r: 5, fill: "var(--foreground)", stroke: "var(--background)", strokeWidth: 2 }}
            isAnimationActive={false}
            tooltipType="none"
          />
        </ComposedChart>
      </ChartContainer>

      {/* Pílulas rápidas das semanas (acessível em toque e teclado para auditar) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {weeks.map((w) => {
          const statusMeta = STATUS_META[w.status];
          return (
            <button
              key={w.weekNumber}
              type="button"
              onClick={() => onSelectWeek?.(w.weekNumber)}
              className={cn(
                "group rounded-xl border px-3 py-2.5 text-left transition-[background-color,border-color,transform] duration-150 cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                w.state === "in_progress"
                  ? "border-primary/45 bg-primary/10 hover:border-primary/65 hover:bg-primary/15"
                  : "surface-base hover:border-glass-border-interactive hover:bg-surface-elevated/80",
              )}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-bold text-foreground">{w.label}</span>
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: statusMeta.barColor }}
                  title={statusMeta.label}
                />
              </div>
              <div className="text-xs text-text-secondary mt-0.5">{w.dateRangeLabel}</div>
              <div className="tabular-financial mt-1.5 text-sm font-bold text-foreground">
                {formatCurrencyBRL(w.actualToDate, showBalance)}
              </div>
              <div className="tabular-financial text-xs text-text-secondary truncate">
                {w.state === "future"
                  ? `Prev: ${formatCurrencyBRL(w.projectedTotal, showBalance)}`
                  : w.referenceSource === "none"
                    ? "Sem histórico"
                    : `Esp: ${formatCurrencyBRL(w.expectedToDateMean, showBalance)}`}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
