"use client";

import {
  CHART_AXIS_TICK_STYLE,
  CHART_BAR_CURSOR,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  ChartEmptyState,
} from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MASKED_CURRENCY, formatCompactCurrency, formatCurrency, formatPercentage } from "@/lib/format-currency";
import { Layers } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

interface ForecastMonthItem {
  month: string;
  rawMonth?: string;
  isFuture?: boolean;
  Parcelas: number;
  Fixas: number;
  Variáveis: number;
  [key: string]: unknown;
}

interface ExpenseTypeComparisonProps {
  data: ForecastMonthItem[];
  selectedMonth?: string;
  showBalance?: boolean;
}

const expenseTypeConfig = {
  Fixas: {
    label: "Fixas",
    color: CHART_SEMANTIC_COLORS.fixed,
  },
  Variáveis: {
    label: "Variáveis",
    color: CHART_SEMANTIC_COLORS.variable,
  },
  Parcelas: {
    label: "Parceladas",
    color: CHART_SEMANTIC_COLORS.installment,
  },
} satisfies ChartConfig;

export function ExpenseTypeComparison({ data, selectedMonth, showBalance = true }: ExpenseTypeComparisonProps) {
  const [viewMode, setViewMode] = useState<"past" | "future" | "all">("all");

  const displayAmount = (value: number) => (showBalance ? formatCurrency(value) : MASKED_CURRENCY);
  const formatCompact = (value: number) => (showBalance ? formatCompactCurrency(value) : "••••");

  const currentMonthData = useMemo(() => {
    if (!data || data.length === 0) return null;
    if (selectedMonth) {
      const found = data.find((d) => d.rawMonth === selectedMonth);
      if (found) return found;
    }
    const current = data.find((d) => !d.isFuture);
    return current || data[0];
  }, [data, selectedMonth]);

  const totalCurrent =
    (currentMonthData?.Fixas || 0) + (currentMonthData?.Variáveis || 0) + (currentMonthData?.Parcelas || 0);

  const fixedPercent = totalCurrent > 0 ? ((currentMonthData?.Fixas || 0) / totalCurrent) * 100 : 0;
  const variablePercent = totalCurrent > 0 ? ((currentMonthData?.Variáveis || 0) / totalCurrent) * 100 : 0;
  const installmentPercent = totalCurrent > 0 ? ((currentMonthData?.Parcelas || 0) / totalCurrent) * 100 : 0;

  const filteredData = useMemo(() => {
    if (!data) return [];
    if (viewMode === "past") return data.filter((d) => !d.isFuture);
    if (viewMode === "future") return data.filter((d) => d.isFuture);
    return data;
  }, [data, viewMode]);

  if (!data || data.length === 0) {
    return (
      <Card variant="glass" className="p-5 sm:p-6">
        <ChartEmptyState
          title="Sem composição de despesas"
          description="Nenhum dado de composição entre fixas, variáveis e parceladas disponível."
        />
      </Card>
    );
  }

  return (
    <Card variant="glass" className="w-full min-w-0 justify-between gap-5 p-5 sm:p-6">
      <CardHeader className="p-0 gap-0">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
              <Layers className="size-4" />
            </div>
            <div>
              <h2 className="text-section-title text-foreground">Composição das Despesas</h2>
              <p className="text-xs text-text-secondary">Comparação mensal entre Fixas, Variáveis e Parceladas</p>
            </div>
          </div>

          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as "past" | "future" | "all")}>
            <TabsList variant="pills">
              <TabsTrigger value="past" className="text-xs">
                Últimos 6m
              </TabsTrigger>
              <TabsTrigger value="future" className="text-xs">
                Próximos 6m
              </TabsTrigger>
              <TabsTrigger value="all" className="text-xs">
                12 Meses
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 p-0">
        {currentMonthData && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1 text-xs text-text-secondary">
              <span>
                Mês: <strong className="font-semibold text-foreground">{currentMonthData.month}</strong>
              </span>
              <span>
                Total: <strong className="tabular-financial font-semibold text-foreground">{displayAmount(totalCurrent)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* Fixas */}
              <div className="surface-base flex flex-col justify-between rounded-xl p-4 transition-colors duration-150 hover:border-warning-border">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full bg-warning" />
                    <span className="text-xs font-semibold text-foreground">Fixas</span>
                  </div>
                  <Badge variant="warning" className="tabular-financial">
                    {formatPercentage(fixedPercent)}
                  </Badge>
                </div>
                <div className="text-metric tabular-financial mt-2 text-foreground">
                  {displayAmount(currentMonthData.Fixas)}
                </div>
              </div>

              {/* Variáveis */}
              <div className="surface-base flex flex-col justify-between rounded-xl p-4 transition-colors duration-150 hover:border-income-border">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full bg-income" />
                    <span className="text-xs font-semibold text-foreground">Variáveis</span>
                  </div>
                  <Badge variant="success" className="tabular-financial">
                    {formatPercentage(variablePercent)}
                  </Badge>
                </div>
                <div className="text-metric tabular-financial mt-2 text-foreground">
                  {displayAmount(currentMonthData.Variáveis)}
                </div>
              </div>

              {/* Parceladas */}
              <div className="surface-base flex flex-col justify-between rounded-xl p-4 transition-colors duration-150 hover:border-info-border">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full bg-info" />
                    <span className="text-xs font-semibold text-foreground">Parceladas</span>
                  </div>
                  <Badge variant="info" className="tabular-financial">
                    {formatPercentage(installmentPercent)}
                  </Badge>
                </div>
                <div className="text-metric tabular-financial mt-2 text-foreground">
                  {displayAmount(currentMonthData.Parcelas)}
                </div>
              </div>
            </div>
          </div>
        )}

        <ChartContainer config={expenseTypeConfig} className="h-[280px] sm:h-[320px] w-full aspect-auto">
          <BarChart data={filteredData} margin={{ top: 12, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid {...CHART_GRID_PROPS} />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} tick={CHART_AXIS_TICK_STYLE} />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickFormatter={formatCompact}
              tick={CHART_AXIS_TICK_STYLE}
              width={70}
            />
            <ChartTooltip
              cursor={CHART_BAR_CURSOR}
              content={({ active, payload, label }) => {
                if (active && payload && payload.length) {
                  const item = payload[0].payload as ForecastMonthItem;
                  const total = item.Fixas + item.Variáveis + item.Parcelas;
                  return (
                    <div className="surface-glass-elevated min-w-[220px] space-y-2 rounded-2xl p-3 text-xs text-popover-foreground">
                      <div className="flex items-center justify-between border-b border-border/60 pb-1.5">
                        <span className="font-semibold text-foreground">{label}</span>
                        {item.isFuture && (
                          <Badge variant="info" className="h-5 px-2 text-xs">
                            Projeção
                          </Badge>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            <span className="size-2.5 rounded-full bg-warning" />
                            <span className="text-text-secondary">Fixas:</span>
                          </div>
                          <span className="tabular-financial font-semibold text-foreground">
                            {displayAmount(item.Fixas)} ({total > 0 ? Math.round((item.Fixas / total) * 100) : 0}%)
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            <span className="size-2.5 rounded-full bg-income" />
                            <span className="text-text-secondary">Variáveis:</span>
                          </div>
                          <span className="tabular-financial font-semibold text-foreground">
                            {displayAmount(item.Variáveis)} (
                            {total > 0 ? Math.round((item.Variáveis / total) * 100) : 0}%)
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            <span className="size-2.5 rounded-full bg-info" />
                            <span className="text-text-secondary">Parceladas:</span>
                          </div>
                          <span className="tabular-financial font-semibold text-foreground">
                            {displayAmount(item.Parcelas)} (
                            {total > 0 ? Math.round((item.Parcelas / total) * 100) : 0}%)
                          </span>
                        </div>
                      </div>

                      <div className="flex justify-between border-t border-border/60 pt-1.5 font-bold">
                        <span>Total:</span>
                        <span className="tabular-financial text-primary">{displayAmount(total)}</span>
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Bar dataKey="Fixas" stackId="a" fill={CHART_SEMANTIC_COLORS.fixed} radius={[0, 0, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="Variáveis" stackId="a" fill={CHART_SEMANTIC_COLORS.variable} radius={[0, 0, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="Parcelas" stackId="a" fill={CHART_SEMANTIC_COLORS.installment} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ChartContainer>

        <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-text-secondary">
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-warning" />
            <span>Fixas</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-income" />
            <span>Variáveis</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-info" />
            <span>Parceladas</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
