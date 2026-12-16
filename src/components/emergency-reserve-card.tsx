"use client";

import type { ReserveData, ReserveSparklinePoint } from "@/app/actions/dashboard";
import {
  CHART_GRADIENTS,
  CHART_SEMANTIC_COLORS,
  CHART_TOOLTIP_CURSOR,
} from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Divider } from "@/components/ui/divider";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { MASKED_CURRENCY, formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { Area, AreaChart, ReferenceLine, XAxis } from "recharts";

interface EmergencyReserveCardProps {
  reserveData: ReserveData | null;
  showBalance?: boolean;
}

const reserveSparklineConfig: ChartConfig = {
  balancePast: {
    label: "Histórico",
    color: CHART_SEMANTIC_COLORS.periwinkle,
  },
  balanceFuture: {
    label: "Projeção (+3m)",
    color: CHART_SEMANTIC_COLORS.income,
  },
};

export function EmergencyReserveCard({ reserveData, showBalance = true }: EmergencyReserveCardProps) {
  const displayAmount = (value: number, showSign = false) =>
    showBalance ? formatCurrency(value, { showSign }) : MASKED_CURRENCY;

  if (!reserveData) {
    return (
      <Card variant="glass" className="h-full justify-center p-5 sm:p-6">
        <EmptyState
          surface="transparent"
          size="sm"
          icon={<ShieldCheck className="size-5 text-info" />}
          title="Reserva de Emergência"
          description='Nenhuma conta identificada como reserva (tipo Poupança ou nome "Reserva").'
        />
      </Card>
    );
  }

  const {
    currentBalance,
    monthAporte,
    fixedAporte,
    variableAporte,
    growthAmount,
    growthPercentage,
    coverageMonths,
    targetAmount,
    sparkline,
  } = reserveData;

  const isPositiveGrowth = growthAmount >= 0;

  return (
    <Card variant="glass" className="relative h-full justify-between p-5 sm:p-6">
      <div
        className="pointer-events-none absolute -top-12 -right-12 size-48 rounded-full bg-[radial-gradient(circle,var(--info-soft)_0%,transparent_70%)]"
        aria-hidden="true"
      />

      <CardHeader className="relative z-10 p-0 gap-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-info-border bg-info-soft text-info">
              <ShieldCheck className="size-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-section-title text-foreground truncate">Reserva de Emergência</h2>
              <p className="text-xs text-text-secondary truncate">{reserveData.accountName}</p>
            </div>
          </div>

          {coverageMonths !== null && coverageMonths > 0 && (
            <Badge variant="info" className="tabular-financial shrink-0">
              {coverageMonths.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} meses
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="relative z-10 flex flex-1 flex-col justify-between gap-4 p-0">
        {/* Saldo Atual & Crescimento */}
        <div className="space-y-1">
          <span className="text-field-label">Reserva Atual</span>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-display-kpi text-foreground whitespace-nowrap">
              {displayAmount(currentBalance)}
            </div>

            <Badge variant={isPositiveGrowth ? "success" : "expense"} className="tabular-financial">
              {isPositiveGrowth ? <ArrowUpRight className="size-3.5" /> : null}
              {displayAmount(growthAmount, isPositiveGrowth)} ({formatPercentage(growthPercentage)})
            </Badge>
          </div>

          {coverageMonths !== null && (
            <p className="pt-1 text-xs text-text-secondary">
              Equivale a{" "}
              <span className="tabular-financial font-semibold text-foreground">
                {coverageMonths.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} meses
              </span>{" "}
              de despesas essenciais
            </p>
          )}
        </div>

        {/* Meta se configurada no sistema */}
        {targetAmount !== null && targetAmount > 0 && (
          <div className="surface-base space-y-2 rounded-xl p-3">
            <div className="flex justify-between gap-2 text-xs font-medium">
              <span className="text-text-secondary">Meta de Reserva</span>
              <span className="tabular-financial font-semibold text-foreground">
                {Math.min(100, Math.round((currentBalance / targetAmount) * 100))}% de {displayAmount(targetAmount)}
              </span>
            </div>
            <Progress value={Math.min(100, (currentBalance / targetAmount) * 100)} variant="info" className="h-2" />
          </div>
        )}

        {/* Separação Visual de Aportes */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="surface-base flex min-w-0 flex-col rounded-xl p-2.5">
            <span className="truncate text-xs font-medium text-text-secondary">Fixo</span>
            <span className="tabular-financial mt-1 text-xs sm:text-sm font-bold text-foreground whitespace-nowrap">
              {displayAmount(fixedAporte)}
            </span>
          </div>
          <div className="surface-base flex min-w-0 flex-col rounded-xl p-2.5">
            <span className="truncate text-xs font-medium text-text-secondary">Variável</span>
            <span className="tabular-financial mt-1 text-xs sm:text-sm font-bold text-foreground whitespace-nowrap">
              {displayAmount(variableAporte)}
            </span>
          </div>
          <div className="flex min-w-0 flex-col rounded-xl border border-info-border bg-info-soft p-2.5">
            <span className="truncate text-xs font-medium text-info">Total</span>
            <span className="tabular-financial mt-1 text-xs sm:text-sm font-bold text-info whitespace-nowrap">
              {displayAmount(monthAporte)}
            </span>
          </div>
        </div>

        {/* Mini Area Chart / Sparkline */}
        {sparkline.length > 0 && (
          <div className="space-y-2 pt-1">
            <Divider variant="subtle" />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-text-secondary">
              <span className="font-medium">Evolução da Reserva</span>
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1.5 text-info">
                  <span className="inline-block h-0.5 w-3 rounded-full bg-info" />
                  Histórico
                </span>
                <span className="flex items-center gap-1.5 font-medium text-income">
                  <span className="inline-block w-3.5 border-t-2 border-dotted border-income" />
                  Projeção (+3m)
                </span>
              </div>
            </div>

            <ChartContainer
              config={reserveSparklineConfig}
              className="h-16 w-full aspect-auto"
              initialDimension={{ width: 320, height: 64 }}
            >
              <AreaChart data={sparkline} margin={{ top: 6, right: 6, left: 6, bottom: 2 }}>
                <defs>
                  <linearGradient id="reserveSparkPast" x1="0" y1="0" x2="0" y2="1">
                    {CHART_GRADIENTS.periwinkle.stops.map((stop) => (
                      <stop
                        key={stop.offset}
                        offset={stop.offset}
                        stopColor={stop.stopColor}
                        stopOpacity={stop.stopOpacity}
                      />
                    ))}
                  </linearGradient>
                  <linearGradient id="reserveSparkFuture" x1="0" y1="0" x2="0" y2="1">
                    {CHART_GRADIENTS.income.stops.map((stop) => (
                      <stop
                        key={stop.offset}
                        offset={stop.offset}
                        stopColor={stop.stopColor}
                        stopOpacity={stop.stopOpacity}
                      />
                    ))}
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" hide />
                {sparkline.find((p) => p.isCurrent) && (
                  <ReferenceLine
                    x={sparkline.find((p) => p.isCurrent)?.month}
                    stroke="var(--chart-axis)"
                    strokeDasharray="2 2"
                    strokeWidth={1}
                  />
                )}
                <ChartTooltip
                  cursor={CHART_TOOLTIP_CURSOR}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const point = payload[0].payload as ReserveSparklinePoint;
                      return (
                        <div className="surface-glass-elevated space-y-1 rounded-xl px-3 py-2 text-xs text-popover-foreground">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">{point.month}</span>
                            <Badge variant={point.isFuture ? "success" : point.isCurrent ? "info" : "outline"} className="h-5 px-2 text-xs">
                              {point.isFuture ? "Projeção" : point.isCurrent ? "Hoje" : "Real"}
                            </Badge>
                          </div>
                          <div className={cn("tabular-financial text-sm font-bold", point.isFuture ? "text-income" : "text-foreground")}>
                            {displayAmount(point.balance)}
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="balancePast"
                  stroke={CHART_SEMANTIC_COLORS.periwinkle}
                  strokeWidth={2}
                  fill="url(#reserveSparkPast)"
                  dot={false}
                  activeDot={{ r: 3.5, fill: CHART_SEMANTIC_COLORS.periwinkle, stroke: "var(--background)", strokeWidth: 1.5 }}
                  connectNulls
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="balanceFuture"
                  stroke={CHART_SEMANTIC_COLORS.income}
                  strokeWidth={2.5}
                  strokeDasharray="3 3"
                  fill="url(#reserveSparkFuture)"
                  dot={{ r: 2.5, fill: CHART_SEMANTIC_COLORS.income, strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: CHART_SEMANTIC_COLORS.income, stroke: "var(--background)", strokeWidth: 1.5 }}
                  connectNulls
                  isAnimationActive={false}
                />
              </AreaChart>
            </ChartContainer>

            <div className="flex items-center justify-between px-1 text-xs">
              {sparkline.map((item, idx) => (
                <span
                  key={idx}
                  className={cn(
                    "transition-colors",
                    item.isCurrent
                      ? "rounded-md border border-info-border bg-info-soft px-1.5 py-0.5 font-semibold text-info"
                      : item.isFuture
                        ? "font-medium text-income"
                        : "text-text-muted",
                  )}
                >
                  {item.month}
                </span>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
