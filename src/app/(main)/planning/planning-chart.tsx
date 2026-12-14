"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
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
    color: "var(--muted-foreground)",
  },
  seriesReferenceFuture: {
    label: "Projeção sem atrasados",
    color: "var(--muted-foreground)",
  },
  seriesOverduePast: {
    label: "Com atrasados",
    color: "var(--destructive)",
  },
  seriesProjected: {
    label: "Projeção",
    color: "var(--primary)",
  },
} satisfies ChartConfig;

function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

function formatSignedCurrencyBRL(value: number): string {
  if (value === 0) return formatCurrencyBRL(0);
  const absFormatted = formatCurrencyBRL(Math.abs(value));
  return value > 0 ? `+${absFormatted}` : `-${absFormatted}`;
}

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
    <div className="bg-popover/95 border border-white/15 text-popover-foreground rounded-2xl shadow-2xl p-3.5 min-w-[235px] max-w-[300px] space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex flex-col">
          <span className="font-bold text-foreground tabular-nums">{fullDate}</span>
          <span className="text-[11px] text-muted-foreground">{weekday}</span>
        </div>
        <Badge
          variant="outline"
          className={cn(
            "text-[10px] font-semibold px-2 py-0.5 rounded-full",
            isToday
              ? "bg-primary/15 text-primary border-primary/30"
              : isPast
                ? "bg-white/5 text-muted-foreground border-white/15"
                : "bg-sky-500/10 text-sky-400 border-sky-500/25",
          )}
        >
          {isToday ? "Hoje" : isPast ? "Passado" : "Projeção"}
        </Badge>
      </div>

      <div className="space-y-1.5">
        {isComparativeMode ? (
          <>
            {row.balanceWithOverdue !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">
                  {row.date <= todayDate ? "Saldo c/ atrasados:" : "Projeção c/ atrasados:"}
                </span>
                <span
                  className={cn(
                    "font-bold tabular-nums",
                    row.balanceWithOverdue >= 0 ? "text-foreground" : "text-rose-400",
                  )}
                >
                  {formatCurrencyBRL(row.balanceWithOverdue)}
                </span>
              </div>
            )}

            {row.date <= todayDate && row.balancePast !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Saldo real em conta:</span>
                <span className="font-semibold tabular-nums text-slate-300">
                  {formatCurrencyBRL(row.balancePast)}
                </span>
              </div>
            )}

            {row.date >= todayDate && row.balanceWithoutOverdue !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Sem atrasados:</span>
                <span className="font-semibold tabular-nums text-slate-300">
                  {formatCurrencyBRL(row.balanceWithoutOverdue)}
                </span>
              </div>
            )}

            {row.cumulativeOverdueImpact !== 0 && (
              <div className="flex items-center justify-between gap-3 pt-1 border-t border-white/5">
                <span className="text-muted-foreground">Impacto de atrasados:</span>
                <span
                  className={cn(
                    "font-bold tabular-nums",
                    row.cumulativeOverdueImpact < 0 ? "text-rose-400" : "text-emerald-400",
                  )}
                >
                  {formatSignedCurrencyBRL(row.cumulativeOverdueImpact)}
                </span>
              </div>
            )}
          </>
        ) : (
          <>
            {row.date <= todayDate && row.balancePast !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Saldo real:</span>
                <span className="font-bold tabular-nums text-foreground">
                  {formatCurrencyBRL(row.balancePast)}
                </span>
              </div>
            )}

            {row.date >= todayDate && row.balanceWithoutOverdue !== null && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Saldo previsto:</span>
                <span
                  className={cn(
                    "font-bold tabular-nums",
                    row.balanceWithoutOverdue >= 0 ? "text-foreground" : "text-rose-400",
                  )}
                >
                  {formatCurrencyBRL(row.balanceWithoutOverdue)}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {isComparativeMode && row.overdueItemsOfDay.length > 0 && (
        <div className="border-t border-white/10 pt-2 space-y-1.5">
          <div className="text-[11px] font-semibold text-rose-400 flex items-center justify-between">
            <span>Vencido neste dia ({row.overdueItemsOfDay.length})</span>
            {row.overdueDayNetImpact !== 0 && (
              <span className="tabular-nums">{formatSignedCurrencyBRL(row.overdueDayNetImpact)}</span>
            )}
          </div>
          <div className="space-y-1">
            {visibleOverdueItems.map((item) => (
              <div key={String(item.id)} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-foreground/90 truncate">{item.description}</span>
                <span
                  className={cn(
                    "font-semibold tabular-nums shrink-0",
                    item.delta >= 0 ? "text-emerald-400" : "text-rose-400",
                  )}
                >
                  {formatSignedCurrencyBRL(item.delta)}
                </span>
              </div>
            ))}
            {remainingOverdueCount > 0 && (
              <div className="text-[10px] text-muted-foreground">
                +{remainingOverdueCount} {remainingOverdueCount === 1 ? "outro lançamento" : "outros lançamentos"}
              </div>
            )}
          </div>
        </div>
      )}

      {row.date >= todayDate && row.pendingDayNetImpact !== 0 && (
        <div className="border-t border-white/10 pt-1.5 flex items-center justify-between gap-3 text-[11px]">
          <span className="text-muted-foreground">Previsto no dia:</span>
          <span
            className={cn(
              "font-bold tabular-nums",
              row.pendingDayNetImpact > 0 ? "text-emerald-400" : "text-rose-400",
            )}
          >
            {formatSignedCurrencyBRL(row.pendingDayNetImpact)}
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
      ? "var(--destructive)"
      : overdueSummary.netImpact > 0
        ? "var(--success)"
        : "#F59E0B";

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
        ? "var(--success)"
        : row.overdueDayNetImpact < 0
          ? "var(--destructive)"
          : "#F59E0B";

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
    <Card className="rounded-[1.5rem] sm:rounded-[2rem] border-white/[0.08] shadow-[inset_0_1px_1px_rgba(255,255,255,0.08),0_8px_24px_rgba(0,0,0,0.35)] overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 pt-5 px-5 sm:px-6">
        <div className="flex items-center justify-between sm:justify-start gap-2.5">
          <CardTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
            <TrendingUp className="w-5 h-5 text-primary shrink-0" />
            Curva de Saldo
          </CardTitle>

          {/* Badge mobile ao lado do título */}
          <Badge
            variant="outline"
            className={cn(
              "sm:hidden font-semibold text-[11px] px-2.5 py-0.5 rounded-full border transition-colors shrink-0",
              isPositive
                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                : "bg-rose-500/15 text-rose-400 border-rose-500/30",
            )}
          >
            {isPositive ? "Saldo Positivo" : "Saldo Negativo"}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
          {hasOverdue && (
            <div
              role="group"
              aria-label="Modo de exibição de lançamentos atrasados"
              className="inline-flex items-center rounded-full bg-white/[0.04] p-0.5 border border-white/[0.08] text-[11px]"
            >
              <button
                type="button"
                onClick={() => onIncludeOverdueChange(true)}
                aria-pressed={includeOverdue}
                className={cn(
                  "px-3 py-1 rounded-full font-medium transition-all cursor-pointer",
                  includeOverdue
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Com atrasados
              </button>
              <button
                type="button"
                onClick={() => onIncludeOverdueChange(false)}
                aria-pressed={!includeOverdue}
                className={cn(
                  "px-3 py-1 rounded-full font-medium transition-all cursor-pointer",
                  !includeOverdue
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Sem atrasados
              </button>
            </div>
          )}

          {/* Badge desktop */}
          <Badge
            variant="outline"
            className={cn(
              "hidden sm:inline-flex font-semibold text-xs px-3 py-1 rounded-full border transition-colors shrink-0",
              isPositive
                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                : "bg-rose-500/15 text-rose-400 border-rose-500/30",
            )}
          >
            {isPositive ? "Saldo Positivo" : "Saldo Negativo"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="px-3 sm:px-6 pb-5 pt-1 space-y-4">
        {/* Banner de Impacto dos Atrasados */}
        {hasOverdue && (
          <div className="px-2 sm:px-0">
            {includeOverdue ? (
              <div
                className={cn(
                  "rounded-2xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors",
                  overdueSummary.netImpact < 0
                    ? "bg-rose-500/[0.08] border-rose-500/25"
                    : overdueSummary.netImpact > 0
                      ? "bg-emerald-500/[0.08] border-emerald-500/25"
                      : "bg-amber-500/[0.08] border-amber-500/25",
                )}
              >
                <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                  <div
                    className={cn(
                      "w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 sm:mt-0",
                      overdueSummary.netImpact < 0
                        ? "bg-rose-500/15 border-rose-500/30 text-rose-400"
                        : overdueSummary.netImpact > 0
                          ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                          : "bg-amber-500/15 border-amber-500/30 text-amber-400",
                    )}
                  >
                    {overdueSummary.netImpact > 0 ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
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
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {overdueSummary.inPeriodCount === 0
                            ? "(de ciclo anterior)"
                            : `(${overdueSummary.priorPeriodCount} de ciclo anterior)`}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] sm:text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>
                        Impacto:{" "}
                        <strong
                          className={cn(
                            "tabular-nums font-bold",
                            overdueSummary.netImpact < 0
                              ? "text-rose-400"
                              : overdueSummary.netImpact > 0
                                ? "text-emerald-400"
                                : "text-amber-400",
                          )}
                        >
                          {formatSignedCurrencyBRL(overdueSummary.netImpact)}
                        </strong>
                      </span>
                      {finalBalanceWithOverdue !== finalBalanceWithoutOverdue && (
                        <>
                          <span aria-hidden="true">•</span>
                          <span className="tabular-nums">
                            {periodKind === "past" ? "Fim do período:" : "Fim do ciclo:"}{" "}
                            <span className="text-slate-300 font-medium">
                              {formatCurrencyBRL(finalBalanceWithoutOverdue)}
                            </span>{" "}
                            →{" "}
                            <strong
                              className={cn(
                                "font-bold",
                                finalBalanceWithOverdue >= 0 ? "text-foreground" : "text-rose-400",
                              )}
                            >
                              {formatCurrencyBRL(finalBalanceWithOverdue)}
                            </strong>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={onOpenOverdueDialog}
                  className="self-end sm:self-center shrink-0 rounded-full border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-xs font-semibold h-7 px-3 cursor-pointer"
                >
                  Ver itens
                </Button>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-2 min-w-0">
                  <EyeOff className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">
                    {overdueSummary.count}{" "}
                    {overdueSummary.count === 1 ? "lançamento atrasado" : "lançamentos atrasados"} (
                    <span className="tabular-nums font-semibold text-foreground/80">
                      {formatSignedCurrencyBRL(overdueSummary.netImpact)}
                    </span>
                    ) desconsiderado(s) nesta visualização
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={onOpenOverdueDialog}
                  className="text-xs font-semibold text-primary hover:text-primary h-6 px-2.5 rounded-full cursor-pointer shrink-0"
                >
                  Ver itens
                </Button>
              </div>
            )}
          </div>
        )}

        {formattedData.length === 0 ? (
          <div className="min-h-[240px] flex items-center justify-center text-sm text-muted-foreground border border-dashed border-white/10 rounded-2xl mx-2 sm:mx-0">
            Nenhuma conta disponível para exibir a curva de saldo.
          </div>
        ) : (
          <ChartContainer config={chartConfig} className="min-h-[260px] w-full">
            <AreaChart accessibilityLayer data={formattedData} margin={{ top: 16, left: -8, right: 12, bottom: 0 }}>
              <defs>
                <linearGradient id={overduePastFillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={overdueStrokeColor} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={overdueStrokeColor} stopOpacity={0} />
                </linearGradient>

                <linearGradient id={pastFillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                </linearGradient>

                <linearGradient id={futureFillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.38} />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />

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
                className="text-xs text-muted-foreground"
              />

              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={4}
                domain={yDomain}
                tickFormatter={(value: number) => {
                  if (value === 0) return "R$ 0";
                  return `R$ ${Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(value)}`;
                }}
                className="text-xs text-muted-foreground"
                width={62}
              />

              {minBalance < 0 && yDomain[0] < 0 && yDomain[1] >= 0 && (
                <ReferenceLine y={0} stroke="rgba(255, 77, 109, 0.35)" strokeDasharray="3 3" strokeWidth={1} />
              )}

              {hasTodayInChart && (
                <ReferenceLine
                  x={todayDate}
                  stroke="var(--muted-foreground)"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: "Hoje",
                    position: "insideTopRight",
                    fontSize: 11,
                    fontWeight: 600,
                    fill: "var(--muted-foreground)",
                    dy: -6,
                  }}
                />
              )}

              <ChartTooltip
                cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1, strokeDasharray: "4 4" }}
                content={<PlanningChartTooltip isComparativeMode={isComparativeMode} todayDate={todayDate} />}
              />

              {/* Referência Passado: Saldo Real (sem atrasados) */}
              <Area
                type="monotone"
                dataKey="seriesReferencePast"
                name="seriesReferencePast"
                stroke={isComparativeMode ? "#94A3B8" : "var(--primary)"}
                strokeWidth={isComparativeMode ? 2 : 2.5}
                strokeDasharray="5 5"
                fill={isComparativeMode ? "none" : `url(#${pastFillId})`}
                fillOpacity={isComparativeMode ? 0 : 1}
                dot={false}
                activeDot={{
                  r: 4.5,
                  fill: isComparativeMode ? "#94A3B8" : "var(--primary)",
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
                  stroke="#94A3B8"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  fill="none"
                  fillOpacity={0}
                  dot={false}
                  activeDot={{ r: 4.5, fill: "#94A3B8", stroke: "var(--background)", strokeWidth: 2 }}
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
                stroke="var(--primary)"
                strokeWidth={3}
                fill={`url(#${futureFillId})`}
                dot={false}
                activeDot={{ r: 6, fill: "var(--primary)", stroke: "var(--background)", strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
        )}

        {/* Legenda Dinâmica na Base do Gráfico */}
        {formattedData.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 border-t border-white/5 px-2 sm:px-1">
            {isComparativeMode ? (
              <>
                {(hasPastData || hasFutureData) && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <svg width="24" height="4" aria-hidden="true" className="shrink-0">
                      <line x1="0" y1="2" x2="24" y2="2" stroke="#94A3B8" strokeWidth="2" strokeDasharray="5 5" />
                    </svg>
                    <span>Saldo Real / Sem atrasados</span>
                  </div>
                )}
                {hasPastData && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span
                      className="inline-block w-6 h-0.5 rounded shrink-0"
                      style={{ backgroundColor: overdueStrokeColor }}
                    />
                    <span>Com atrasados (passado)</span>
                  </div>
                )}
                {hasFutureData && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-block w-6 h-0.5 rounded bg-primary shrink-0" />
                    <span>Projeção (c/ atrasados)</span>
                  </div>
                )}
                {hasOverdueDotsInWindow && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span
                      className="inline-block w-2.5 h-2.5 rounded-full shrink-0 border border-background"
                      style={{ backgroundColor: overdueStrokeColor }}
                    />
                    <span>Dia com lançamento vencido</span>
                  </div>
                )}
              </>
            ) : (
              <>
                {hasPastData && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <svg width="24" height="4" aria-hidden="true" className="shrink-0">
                      <line
                        x1="0"
                        y1="2"
                        x2="24"
                        y2="2"
                        stroke="var(--primary)"
                        strokeWidth="2.5"
                        strokeDasharray="5 5"
                      />
                    </svg>
                    <span>Saldo Real (Passado)</span>
                  </div>
                )}
                {hasFutureData && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-block w-6 h-0.5 rounded bg-primary shrink-0" />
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
