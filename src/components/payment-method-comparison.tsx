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
import { CreditCard, Landmark } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

export interface PaymentMethodMonthItem {
  month: string;
  rawMonth?: string;
  isFuture?: boolean;
  Cartão: number;
  Conta: number;
  [key: string]: unknown;
}

interface PaymentMethodComparisonProps {
  data: PaymentMethodMonthItem[];
  selectedMonth?: string;
  showBalance?: boolean;
}

const COLOR_CARD = CHART_SEMANTIC_COLORS.lavender;
const COLOR_ACCOUNT = CHART_SEMANTIC_COLORS.mint;

const paymentMethodConfig = {
  Conta: {
    label: "Conta",
    color: COLOR_ACCOUNT,
  },
  Cartão: {
    label: "Cartão de Crédito",
    color: COLOR_CARD,
  },
} satisfies ChartConfig;

export function PaymentMethodComparison({ data, selectedMonth, showBalance = true }: PaymentMethodComparisonProps) {
  const [viewMode, setViewMode] = useState<"past" | "future" | "all">("past");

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

  const cardTotal = currentMonthData?.Cartão ?? 0;
  const accountTotal = currentMonthData?.Conta ?? 0;
  const totalCurrent = cardTotal + accountTotal;

  const cardPercent = totalCurrent > 0 ? (cardTotal / totalCurrent) * 100 : 0;
  const accountPercent = totalCurrent > 0 ? (accountTotal / totalCurrent) * 100 : 0;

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
          title="Sem gastos por meio de pagamento"
          description="Nenhum dado de despesas entre cartão de crédito e conta disponível."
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
              <CreditCard className="size-4" />
            </div>
            <div>
              <h2 className="text-section-title text-foreground">Gastos: Cartão vs. Conta</h2>
              <p className="text-xs text-text-secondary">
                Comparação mensal entre despesas no cartão de crédito e em conta
              </p>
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="surface-base flex flex-col justify-between rounded-xl p-4 transition-colors duration-150 hover:border-primary/40">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full bg-primary" />
                    <CreditCard className="size-3.5 text-text-secondary" />
                    <span className="text-xs font-semibold text-foreground">Cartão de Crédito</span>
                  </div>
                  <Badge variant="lavender" className="tabular-financial">
                    {formatPercentage(cardPercent)}
                  </Badge>
                </div>
                <div className="text-metric tabular-financial mt-2 text-foreground">{displayAmount(cardTotal)}</div>
              </div>

              <div className="surface-base flex flex-col justify-between rounded-xl p-4 transition-colors duration-150 hover:border-aurora-mint/40">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full bg-aurora-mint" />
                    <Landmark className="size-3.5 text-text-secondary" />
                    <span className="text-xs font-semibold text-foreground">Conta</span>
                  </div>
                  <Badge variant="mint" className="tabular-financial">
                    {formatPercentage(accountPercent)}
                  </Badge>
                </div>
                <div className="text-metric tabular-financial mt-2 text-foreground">{displayAmount(accountTotal)}</div>
              </div>
            </div>
          </div>
        )}

        <ChartContainer config={paymentMethodConfig} className="h-[280px] sm:h-[320px] w-full aspect-auto">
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
                  const item = payload[0].payload as PaymentMethodMonthItem;
                  const total = item.Cartão + item.Conta;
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
                            <span className="size-2.5 rounded-full bg-primary" />
                            <span className="text-text-secondary">Cartão de Crédito:</span>
                          </div>
                          <span className="tabular-financial font-semibold text-foreground">
                            {displayAmount(item.Cartão)} ({total > 0 ? Math.round((item.Cartão / total) * 100) : 0}%)
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5">
                            <span className="size-2.5 rounded-full bg-aurora-mint" />
                            <span className="text-text-secondary">Conta:</span>
                          </div>
                          <span className="tabular-financial font-semibold text-foreground">
                            {displayAmount(item.Conta)} ({total > 0 ? Math.round((item.Conta / total) * 100) : 0}%)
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
            <Bar dataKey="Conta" stackId="a" fill={COLOR_ACCOUNT} radius={[0, 0, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="Cartão" stackId="a" fill={COLOR_CARD} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ChartContainer>

        <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-text-secondary">
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-primary" />
            <span>Cartão de Crédito</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-aurora-mint" />
            <span>Conta</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
