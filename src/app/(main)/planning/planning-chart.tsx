"use client";

import {
  CHART_AXIS_TICK_STYLE,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  CHART_TOKENS,
  ChartEmptyState,
} from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { formatCompactCurrency, formatCurrency } from "@/lib/format-currency";
import type { OverdueSummary, PlanningChartPoint, PlanningPeriodKind } from "@/lib/planning-balance";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle, CheckCircle2, EyeOff, TrendingUp } from "lucide-react";
import { useId, useMemo } from "react";
import { Area, AreaChart, CartesianGrid, type DotItemDotProps, ReferenceLine, XAxis, YAxis } from "recharts";

interface PlanningChartProps {
  data: PlanningChartPoint[];
  overdueSummary: OverdueSummary;
  periodKind: PlanningPeriodKind;
  todayDate: string;
  finalBalanceWithOverdue: number;
  finalBalanceWithoutOverdue: number;
  includeOverdue: boolean;
  onIncludeOverdueChange: (next: boolean) => void;
  onOpenOverdueDialog: () => void;
}

interface FormattedPlanningChartRow extends PlanningChartPoint {
  formattedDate: string;
  seriesReferencePast: number | null;
  seriesReferenceFuture: number | null;
  seriesOverduePast: number | null;
  seriesProjected: number | null;
}

const chartConfig = {
  seriesReferencePast: {
    label: "Saldo Real",
    color: CHART_TOKENS.label,
  },
  seriesReferenceFuture: {
    label: "Projeção sem atrasados",
    color: CHART_TOKENS.label,
  },
  seriesOverduePast: {
    label: "Com atrasados",
    color: CHART_SEMANTIC_COLORS.expense,
  },
  seriesProjected: {
    label: "Projeção",
    color: CHART_SEMANTIC_COLORS.lavender,
  },
} satisfies ChartConfig;

interface PlanningChartTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{
    payload?: FormattedPlanningChartRow;
  }>;
  isComparativeMode: boolean;
  todayDate: string;
}

function PlanningChartTooltip({ active, payload, isComparativeMode, todayDate }: PlanningChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const parsed = parseISO(row.date);
  const fullDate = format(parsed, "dd/MM/yyyy", { locale: ptBR });
  const weekdayRaw = format(parsed, "EEEE", { locale: ptBR });
  const weekday = weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1);

  const isToday = row.date === todayDate;
  const isPast = row.date < todayDate;

  const visibleOverdueItems = row.overdueItemsOfDay.slice(0, 4);
  const remainingOverdueCount = Math.max(0, row.overdueItemsOfDay.length - visibleOverdueItems.length);

  return (
    <div className="surface-glass-elevated border border-glass-border-elevated text-popover-foreground rounded-2xl p-3.5 min-w-[240px] max-w-[300px] space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
        <div className="flex flex-col">
          <span className="font-semibold text-foreground tabular-financial">{fullDate}</span>
          <span className="text-xs text-text-secondary">{weekday}</span>
        </div>
        <Badge variant={isToday ? "lavender" : isPast ? "outline" : "info"}>
          {isToday ? "Hoje" : isPast ? "Passado" : "Projeção"}
        </Badge>
      </div>

      <div className="space-y-1.5">
        {isComparativeMode ? (
          <>
            {row.balanceWithOverdue !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-text-secondary">
                  {row.date <= todayDate ? "Saldo c/ atrasados:" : "Projeção c/ atrasados:"}
                </span>
                <span
                  className={cn(
                    "font-semibold tabular-financial",
                    row.balanceWithOverdue >= 0 ? "text-foreground" : "text-expense",
                  )}
                >
                  {formatCurrency(row.balanceWithOverdue)}
                </span>
              </div>
            )}

            {row.date <= todayDate && row.balancePast !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-text-secondary">Saldo real em conta:</span>
                <span className="font-semibold tabular-financial text-text-secondary">
                  {formatCurrency(row.balancePast)}
                </span>
              </div>
            )}

            {row.date >= todayDate && row.balanceWithoutOverdue !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-text-secondary">Sem atrasados:</span>
                <span className="font-semibold tabular-financial text-text-secondary">
                  {formatCurrency(row.balanceWithoutOverdue)}
                </span>
              </div>
            )}

            {row.cumulativeOverdueImpact !== 0 && (
              <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-border/60">
                <span className="text-text-secondary">Impacto de atrasados:</span>
                <span
                  className={cn(
                    "font-semibold tabular-financial",
                    row.cumulativeOverdueImpact < 0 ? "text-expense" : "text-income",
                  )}
                >
                  {formatCurrency(row.cumulativeOverdueImpact, { showSign: true })}
                </span>
              </div>
            )}
          </>
        ) : (
          <>
            {row.date <= todayDate && row.balancePast !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-text-secondary">Saldo real:</span>
                <span className="font-semibold tabular-financial text-foreground">
                  {formatCurrency(row.balancePast)}
                </span>
              </div>
            )}

            {row.date >= todayDate && row.balanceWithoutOverdue !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-text-secondary">Saldo previsto:</span>
                <span
                  className={cn(
                    "font-semibold tabular-financial",
                    row.balanceWithoutOverdue >= 0 ? "text-foreground" : "text-expense",
                  )}
                >
                  {formatCurrency(row.balanceWithoutOverdue)}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {isComparativeMode && row.overdueItemsOfDay.length > 0 && (
        <div className="border-t border-border/60 pt-2 space-y-1.5">
          <div className="text-xs font-semibold text-expense flex items-center justify-between">
            <span>Vencido neste dia ({row.overdueItemsOfDay.length})</span>
            {row.overdueDayNetImpact !== 0 && (
              <span className="tabular-financial">
                {formatCurrency(row.overdueDayNetImpact, { showSign: true })}
              </span>
            )}
          </div>
          <div className="space-y-1">
            {visibleOverdueItems.map((item) => (
              <div key={String(item.id)} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-foreground/90 truncate">{item.description}</span>
                <span
                  className={cn(
                    "font-semibold tabular-financial shrink-0",
                    item.delta >= 0 ? "text-income" : "text-expense",
                  )}
                >
                  {formatCurrency(item.delta, { showSign: true })}
                </span>
              </div>
            ))}
            {remainingOverdueCount > 0 && (
              <div className="text-xs text-text-muted">
                +{remainingOverdueCount} {remainingOverdueCount === 1 ? "outro lançamento" : "outros lançamentos"}
              </div>
            )}
          </div>
        </div>
      )}

      {row.date >= todayDate && row.pendingDayNetImpact !== 0 && (
        <div className="border-t border-border/60 pt-1.5 flex items-center justify-between gap-3 text-xs">
          <span className="text-text-secondary">Previsto no dia:</span>
          <span
            className={cn(
              "font-semibold tabular-financial",
              row.pendingDayNetImpact > 0 ? "text-income" : "text-expense",
            )}
          >
            {formatCurrency(row.pendingDayNetImpact, { showSign: true })}
          </span>
        </div>
      )}
    </div>
  );
}

export function PlanningChart({
  data,
  overdueSummary,
  periodKind,
  todayDate,
  finalBalanceWithOverdue,
  finalBalanceWithoutOverdue,
  includeOverdue,
  onIncludeOverdueChange,
  onOpenOverdueDialog,
}: PlanningChartProps) {
  const rawUid = useId();
  const uid = rawUid.replace(/:/g, "");

  const hasOverdue = overdueSummary.count > 0;
  const isComparativeMode = hasOverdue && includeOverdue;

  const overdueStrokeColor =
    overdueSummary.netImpact < 0
      ? CHART_SEMANTIC_COLORS.expense
      : overdueSummary.netImpact > 0
        ? CHART_SEMANTIC_COLORS.income
        : CHART_SEMANTIC_COLORS.warning;

  const formattedData: FormattedPlanningChartRow[] = useMemo(() => {
    return data.map((item) => {
      const formattedDate = format(parseISO(item.date), "dd/MM", { locale: ptBR });

      if (isComparativeMode) {
        return {
          ...item,
          formattedDate,
          seriesReferencePast: item.date <= todayDate ? item.balancePast : null,
          seriesReferenceFuture: item.date >= todayDate ? item.balanceWithoutOverdue : null,
          seriesOverduePast: item.date <= todayDate ? item.balanceWithOverdue : null,
          seriesProjected: item.date >= todayDate ? item.balanceWithOverdue : null,
        };
      }

      return {
        ...item,
        formattedDate,
        seriesReferencePast: item.date <= todayDate ? item.balancePast : null,
        seriesReferenceFuture: null,
        seriesOverduePast: null,
        seriesProjected: item.date >= todayDate ? item.balanceWithoutOverdue : null,
      };
    });
  }, [data, isComparativeMode, todayDate]);

  const { yDomain, minBalance } = useMemo(() => {
    const allValues = formattedData.flatMap((d) =>
      (isComparativeMode
        ? [d.seriesReferencePast, d.seriesReferenceFuture, d.seriesOverduePast, d.seriesProjected]
        : [d.seriesReferencePast, d.seriesProjected]
      ).filter((v): v is number => v !== null && Number.isFinite(v)),
    );

    if (allValues.length === 0) {
      return { yDomain: [0, 100] as [number, number], minBalance: 0 };
    }

    const minVal = Math.min(...allValues);
    const maxVal = Math.max(...allValues);
    const span = maxVal - minVal;
    const padding = span > 0 ? Math.max(span * 0.15, 25) : Math.max(Math.abs(maxVal) * 0.1, 100);

    const rawLower = minVal - padding;
    const lowerBound = minVal >= 0 ? Math.max(0, Math.floor(rawLower)) : Math.floor(rawLower);

    const rawUpper = maxVal + padding;
    const upperBound =
      maxVal === 0 && minVal === 0
        ? 100
        : maxVal <= 0
          ? Math.min(0, Math.ceil(rawUpper))
          : Math.ceil(rawUpper);

    return {
      yDomain: [lowerBound, upperBound] as [number, number],
      minBalance: minVal,
    };
  }, [formattedData, isComparativeMode]);

  const activeFinalBalance = includeOverdue ? finalBalanceWithOverdue : finalBalanceWithoutOverdue;
  const isPositive = activeFinalBalance >= 0;

  const hasTodayInChart = formattedData.some((d) => d.date === todayDate);
  const hasPastData = formattedData.some((d) => d.seriesReferencePast !== null);
  const hasFutureData =
    periodKind === "future"
      ? formattedData.some((d) => d.seriesProjected !== null)
      : formattedData.some((d) => d.date > todayDate && d.seriesProjected !== null);
  const hasOverdueDotsInWindow = isComparativeMode && formattedData.some((d) => d.overdueItemsOfDay.length > 0);

  const renderOverdueDot = (dotProps: DotItemDotProps) => {
    const row = formattedData[dotProps.index];
    if (
      !row ||
      row.overdueItemsOfDay.length === 0 ||
      typeof dotProps.cx !== "number" ||
      typeof dotProps.cy !== "number"
    ) {
      return <g key={`empty-dot-${dotProps.index}`} />;
    }

    const dotColor =
      row.overdueDayNetImpact > 0
        ? CHART_SEMANTIC_COLORS.income
        : row.overdueDayNetImpact < 0
          ? CHART_SEMANTIC_COLORS.expense
          : CHART_SEMANTIC_COLORS.warning;

    return (
      <circle
        key={`overdue-dot-${row.date}`}
        cx={dotProps.cx}
        cy={dotProps.cy}
        r={4.5}
        fill={dotColor}
        stroke="var(--background)"
        strokeWidth={2}
      />
    );
  };

  const overduePastFillId = `planningOverdueFill-${uid}`;
  const pastFillId = `planningPastFill-${uid}`;
  const futureFillId = `planningFutureFill-${uid}`;

  return (
    <Card variant="glass">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 pt-1 px-5 sm:px-6">
        <div className="flex items-center justify-between sm:justify-start gap-2.5">
          <CardTitle className="text-section-title flex items-center gap-2 text-foreground">
            <TrendingUp className="size-5 text-primary shrink-0" />
            Curva de Saldo
          </CardTitle>

          <Badge variant={isPositive ? "success" : "expense"} className="sm:hidden shrink-0">
            {isPositive ? "Saldo Positivo" : "Saldo Negativo"}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
          {hasOverdue && (
            <div
              role="group"
              aria-label="Modo de exibição de lançamentos atrasados"
              className="surface-base inline-flex items-center rounded-full p-1 gap-1 text-xs"
            >
              <button
                type="button"
                onClick={() => onIncludeOverdueChange(true)}
                aria-pressed={includeOverdue}
                className={cn(
                  "px-3 py-1 rounded-full font-medium transition-[color,background-color,box-shadow] duration-180 cursor-pointer",
                  includeOverdue
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-text-secondary hover:text-foreground",
                )}
              >
                Com atrasados
              </button>
              <button
                type="button"
                onClick={() => onIncludeOverdueChange(false)}
                aria-pressed={!includeOverdue}
                className={cn(
                  "px-3 py-1 rounded-full font-medium transition-[color,background-color,box-shadow] duration-180 cursor-pointer",
                  !includeOverdue
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-text-secondary hover:text-foreground",
                )}
              >
                Sem atrasados
              </button>
            </div>
          )}

          <Badge variant={isPositive ? "success" : "expense"} className="hidden sm:inline-flex shrink-0">
            {isPositive ? "Saldo Positivo" : "Saldo Negativo"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="px-4 sm:px-6 pb-2 pt-0 space-y-4">
        {/* Banner de Impacto dos Atrasados */}
        {hasOverdue && (
          <div>
            {includeOverdue ? (
              <div
                className={cn(
                  "rounded-2xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors duration-180",
                  overdueSummary.netImpact < 0
                    ? "bg-expense-soft border-expense-border"
                    : overdueSummary.netImpact > 0
                      ? "bg-income-soft border-income-border"
                      : "bg-warning-soft border-warning-border",
                )}
              >
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                  <div
                    className={cn(
                      "size-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 sm:mt-0",
                      overdueSummary.netImpact < 0
                        ? "bg-expense-soft border-expense-border text-expense"
                        : overdueSummary.netImpact > 0
                          ? "bg-income-soft border-income-border text-income"
                          : "bg-warning-soft border-warning-border text-warning",
                    )}
                  >
                    {overdueSummary.netImpact > 0 ? (
                      <CheckCircle2 className="size-4" />
                    ) : (
                      <AlertTriangle className="size-4" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs sm:text-sm font-semibold text-foreground flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>
                        {overdueSummary.count}{" "}
                        {overdueSummary.count === 1
                          ? "lançamento atrasado considerado"
                          : "lançamentos atrasados considerados"}
                      </span>
                      {overdueSummary.priorPeriodCount > 0 && (
                        <span className="text-xs font-medium text-text-secondary">
                          {overdueSummary.inPeriodCount === 0
                            ? "(de ciclo anterior)"
                            : `(${overdueSummary.priorPeriodCount} de ciclo anterior)`}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-text-secondary flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>
                        Impacto:{" "}
                        <strong
                          className={cn(
                            "tabular-financial font-bold",
                            overdueSummary.netImpact < 0
                              ? "text-expense"
                              : overdueSummary.netImpact > 0
                                ? "text-income"
                                : "text-warning",
                          )}
                        >
                          {formatCurrency(overdueSummary.netImpact, { showSign: true })}
                        </strong>
                      </span>
                      {finalBalanceWithOverdue !== finalBalanceWithoutOverdue && (
                        <>
                          <span aria-hidden="true">•</span>
                          <span className="tabular-financial">
                            {periodKind === "past" ? "Fim do período:" : "Fim do ciclo:"}{" "}
                            <span className="text-foreground/85 font-medium">
                              {formatCurrency(finalBalanceWithoutOverdue)}
                            </span>{" "}
                            →{" "}
                            <strong
                              className={cn(
                                "font-bold",
                                finalBalanceWithOverdue >= 0 ? "text-foreground" : "text-expense",
                              )}
                            >
                              {formatCurrency(finalBalanceWithOverdue)}
                            </strong>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="glass"
                  size="xs"
                  onClick={onOpenOverdueDialog}
                  className="self-end sm:self-center shrink-0 rounded-full px-3 font-semibold"
                >
                  Ver itens
                </Button>
              </div>
            ) : (
              <div className="surface-base rounded-2xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
                <div className="flex items-center gap-2 min-w-0">
                  <EyeOff className="size-3.5 shrink-0 text-text-muted" />
                  <span className="truncate">
                    {overdueSummary.count}{" "}
                    {overdueSummary.count === 1 ? "lançamento atrasado" : "lançamentos atrasados"} (
                    <span className="tabular-financial font-semibold text-foreground">
                      {formatCurrency(overdueSummary.netImpact, { showSign: true })}
                    </span>
                    ) desconsiderado(s) nesta visualização
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={onOpenOverdueDialog}
                  className="text-primary hover:text-primary px-2.5 rounded-full shrink-0 font-semibold"
                >
                  Ver itens
                </Button>
              </div>
            )}
          </div>
        )}

        {formattedData.length === 0 ? (
          <ChartEmptyState
            title="Curva de saldo indisponível"
            description="Nenhuma conta disponível para exibir a curva de saldo."
            className="min-h-[240px]"
          />
        ) : (
          <ChartContainer config={chartConfig} className="min-h-[260px] w-full">
            <AreaChart accessibilityLayer data={formattedData} margin={{ top: 16, left: 4, right: 12, bottom: 0 }}>
              <defs>
                <linearGradient id={overduePastFillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={overdueStrokeColor} stopOpacity={0.24} />
                  <stop offset="100%" stopColor={overdueStrokeColor} stopOpacity={0} />
                </linearGradient>

                <linearGradient id={pastFillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART_SEMANTIC_COLORS.lavender} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={CHART_SEMANTIC_COLORS.lavender} stopOpacity={0} />
                </linearGradient>

                <linearGradient id={futureFillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART_SEMANTIC_COLORS.lavender} stopOpacity={0.34} />
                  <stop offset="100%" stopColor={CHART_SEMANTIC_COLORS.lavender} stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid {...CHART_GRID_PROPS} />

              <XAxis
                dataKey="date"
                tickFormatter={(value: string) => {
                  try {
                    return format(parseISO(value), "dd/MM", { locale: ptBR });
                  } catch {
                    return value;
                  }
                }}
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={24}
                tick={CHART_AXIS_TICK_STYLE}
              />

              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={4}
                domain={yDomain}
                tickFormatter={(value: number) => {
                  if (value === 0) return "R$ 0";
                  return formatCompactCurrency(value);
                }}
                tick={CHART_AXIS_TICK_STYLE}
                width={72}
              />

              {minBalance < 0 && yDomain[0] < 0 && yDomain[1] >= 0 && (
                <ReferenceLine
                  y={0}
                  stroke={CHART_SEMANTIC_COLORS.expense}
                  strokeOpacity={0.45}
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
              )}

              {hasTodayInChart && (
                <ReferenceLine
                  x={todayDate}
                  stroke={CHART_TOKENS.axis}
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: "Hoje",
                    position: "insideTopRight",
                    fontSize: 12,
                    fontWeight: 600,
                    fill: CHART_TOKENS.label,
                    dy: -6,
                  }}
                />
              )}

              <ChartTooltip
                cursor={{ stroke: CHART_TOKENS.cursor, strokeWidth: 1.5, strokeDasharray: "4 4" }}
                content={<PlanningChartTooltip isComparativeMode={isComparativeMode} todayDate={todayDate} />}
              />

              {/* Referência Passado: Saldo Real (sem atrasados) */}
              <Area
                type="monotone"
                dataKey="seriesReferencePast"
                name="seriesReferencePast"
                stroke={isComparativeMode ? CHART_TOKENS.label : CHART_SEMANTIC_COLORS.lavender}
                strokeWidth={isComparativeMode ? 2 : 2.5}
                strokeDasharray="5 5"
                fill={isComparativeMode ? "none" : `url(#${pastFillId})`}
                fillOpacity={isComparativeMode ? 0 : 1}
                dot={false}
                activeDot={{
                  r: 4.5,
                  fill: isComparativeMode ? CHART_TOKENS.label : CHART_SEMANTIC_COLORS.lavender,
                  stroke: "var(--background)",
                  strokeWidth: 2,
                }}
                connectNulls={false}
                isAnimationActive={false}
              />

              {/* Referência Futuro (somente em modo comparativo): Projeção sem atrasados */}
              {isComparativeMode && (
                <Area
                  type="monotone"
                  dataKey="seriesReferenceFuture"
                  name="seriesReferenceFuture"
                  stroke={CHART_TOKENS.label}
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  fill="none"
                  fillOpacity={0}
                  dot={false}
                  activeDot={{ r: 4.5, fill: CHART_TOKENS.label, stroke: "var(--background)", strokeWidth: 2 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}

              {/* Linha Com Atrasados no Passado até Hoje (somente em modo comparativo) */}
              {isComparativeMode && (
                <Area
                  type="monotone"
                  dataKey="seriesOverduePast"
                  name="seriesOverduePast"
                  stroke={overdueStrokeColor}
                  strokeWidth={2.75}
                  fill={`url(#${overduePastFillId})`}
                  dot={renderOverdueDot}
                  activeDot={{ r: 5.5, fill: overdueStrokeColor, stroke: "var(--background)", strokeWidth: 2 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}

              {/* Linha Hero: Projeção Futura (com ou sem atrasados conforme toggle) */}
              <Area
                type="monotone"
                dataKey="seriesProjected"
                name="seriesProjected"
                stroke={CHART_SEMANTIC_COLORS.lavender}
                strokeWidth={3}
                fill={`url(#${futureFillId})`}
                dot={false}
                activeDot={{ r: 6, fill: CHART_SEMANTIC_COLORS.lavender, stroke: "var(--background)", strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
        )}

        {/* Legenda Dinâmica na Base do Gráfico */}
        {formattedData.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 border-t border-border/60">
            {isComparativeMode ? (
              <>
                {(hasPastData || hasFutureData) && (
                  <div className="flex items-center gap-2 text-xs text-text-secondary">
                    <svg width="24" height="4" aria-hidden="true" className="shrink-0">
                      <line
                        x1="0"
                        y1="2"
                        x2="24"
                        y2="2"
                        stroke={CHART_TOKENS.label}
                        strokeWidth="2"
                        strokeDasharray="5 5"
                      />
                    </svg>
                    <span>Saldo Real / Sem atrasados</span>
                  </div>
                )}
                {hasPastData && (
                  <div className="flex items-center gap-2 text-xs text-text-secondary">
                    <span
                      className="inline-block w-6 h-0.5 rounded shrink-0"
                      style={{ backgroundColor: overdueStrokeColor }}
                    />
                    <span>Com atrasados (passado)</span>
                  </div>
                )}
                {hasFutureData && (
                  <div className="flex items-center gap-2 text-xs text-text-secondary">
                    <span
                      className="inline-block w-6 h-0.5 rounded shrink-0"
                      style={{ backgroundColor: CHART_SEMANTIC_COLORS.lavender }}
                    />
                    <span>Projeção (c/ atrasados)</span>
                  </div>
                )}
                {hasOverdueDotsInWindow && (
                  <div className="flex items-center gap-2 text-xs text-text-secondary">
                    <span
                      className="inline-block size-2.5 rounded-full shrink-0 border border-background"
                      style={{ backgroundColor: overdueStrokeColor }}
                    />
                    <span>Dia com lançamento vencido</span>
                  </div>
                )}
              </>
            ) : (
              <>
                {hasPastData && (
                  <div className="flex items-center gap-2 text-xs text-text-secondary">
                    <svg width="24" height="4" aria-hidden="true" className="shrink-0">
                      <line
                        x1="0"
                        y1="2"
                        x2="24"
                        y2="2"
                        stroke={CHART_SEMANTIC_COLORS.lavender}
                        strokeWidth="2.5"
                        strokeDasharray="5 5"
                      />
                    </svg>
                    <span>Saldo Real (Passado)</span>
                  </div>
                )}
                {hasFutureData && (
                  <div className="flex items-center gap-2 text-xs text-text-secondary">
                    <span
                      className="inline-block w-6 h-0.5 rounded shrink-0"
                      style={{ backgroundColor: CHART_SEMANTIC_COLORS.lavender }}
                    />
                    <span>{hasOverdue ? "Projeção (sem atrasados)" : "Projeção (Futuro)"}</span>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
