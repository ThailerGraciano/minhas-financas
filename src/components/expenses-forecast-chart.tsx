"use client";

import {
  CHART_AXIS_TICK_STYLE,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  CHART_TOOLTIP_CURSOR,
  ChartEmptyState,
} from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MASKED_CURRENCY, formatCompactCurrency, formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import * as React from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";

const chartConfig = {
  Parcelas: {
    label: "Parcelas",
    color: CHART_SEMANTIC_COLORS.installment,
  },
  Fixas: {
    label: "Fixas",
    color: CHART_SEMANTIC_COLORS.fixed,
  },
  Variáveis: {
    label: "Variáveis",
    color: CHART_SEMANTIC_COLORS.variable,
  },
} satisfies ChartConfig;

type TooltipPayload = {
  dataKey: string;
  name?: string;
  value: number;
  color?: string;
  fill?: string;
  payload: Record<string, unknown>;
};

type CustomTooltipProps = {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: string;
  hoveredKey?: string | null;
  showBalance?: boolean;
};

const CustomTooltip = ({ active, payload, label, hoveredKey, showBalance = true }: CustomTooltipProps) => {
  if (active && payload && payload.length) {
    const isFuture = Boolean(payload[0]?.payload?.isFuture);
    const displayAmount = (val: number) => (showBalance ? formatCurrency(val) : MASKED_CURRENCY);
    const totalVal = payload.reduce((acc, curr) => acc + (Number(curr.value) || 0), 0);

    return (
      <div className="surface-glass-elevated min-w-[215px] space-y-2 rounded-2xl p-3 text-xs text-popover-foreground">
        <div className="flex items-center justify-between border-b border-border/60 pb-1.5 font-semibold">
          <span className="text-foreground">{label}</span>
          <Badge variant={isFuture ? "info" : "success"} className="h-5 px-2 text-xs">
            {isFuture ? "Previsão" : "Realizado"}
          </Badge>
        </div>

        <div className="flex flex-col gap-1.5">
          {payload.map((entry: TooltipPayload, index: number) => {
            const isHovered = hoveredKey === entry.dataKey;
            const isDimmed = hoveredKey && !isHovered;
            const percent = totalVal > 0 ? Math.round((Number(entry.value) / totalVal) * 100) : 0;

            return (
              <div
                key={index}
                className={cn(
                  "flex items-center justify-between gap-3 text-xs transition-opacity duration-150",
                  isDimmed ? "opacity-35" : "opacity-100",
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: entry.color || entry.fill }}
                  />
                  <span className={cn("font-medium", isHovered ? "text-foreground" : "text-text-secondary")}>
                    {entry.dataKey}:
                  </span>
                </div>
                <span className="tabular-financial font-bold text-foreground">
                  {displayAmount(Number(entry.value))} {payload.length > 1 ? `(${percent}%)` : ""}
                </span>
              </div>
            );
          })}
        </div>

        {payload.length > 1 && (
          <div className="flex justify-between border-t border-border/60 pt-1.5 text-xs font-bold">
            <span>Total:</span>
            <span className="tabular-financial text-primary">{displayAmount(totalVal)}</span>
          </div>
        )}
      </div>
    );
  }
  return null;
};

export function ExpensesForecastChart({
  data,
  showBalance = true,
}: {
  data: Record<string, unknown>[];
  showBalance?: boolean;
}) {
  const [hoveredKey, setHoveredKey] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState("todas");

  if (data.length === 0) {
    return (
      <ChartEmptyState
        title="Sem previsão de gastos"
        description="Não há despesas lançadas ou projetadas no intervalo."
      />
    );
  }

  const allKeys = ["Variáveis", "Fixas", "Parcelas"];
  const keys = activeTab === "todas" ? allKeys : [activeTab];
  const isStacked = activeTab === "todas";

  const currentMonthPoint = data.find((d, idx) => {
    const next = data[idx + 1];
    return !d.isFuture && (next ? Boolean(next.isFuture) : true);
  });
  const currentMonthLabel = currentMonthPoint ? String(currentMonthPoint.month) : undefined;

  const formatCompact = (val: number) => {
    if (!showBalance) return "••••";
    return formatCompactCurrency(val);
  };

  return (
    <div className="flex flex-col space-y-5">
      <Tabs defaultValue="todas" value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList variant="pills" className="grid h-auto w-full grid-cols-2 sm:grid-cols-4">
          <TabsTrigger value="todas" className="text-xs">
            Todas
          </TabsTrigger>
          <TabsTrigger value="Fixas" className="text-xs">
            <span className="size-2 rounded-full bg-warning" />
            Fixas
          </TabsTrigger>
          <TabsTrigger value="Parcelas" className="text-xs">
            <span className="size-2 rounded-full bg-info" />
            Parcelas
          </TabsTrigger>
          <TabsTrigger value="Variáveis" className="text-xs">
            <span className="size-2 rounded-full bg-income" />
            Variáveis
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <ChartContainer config={chartConfig} className="h-[280px] sm:h-[320px] w-full aspect-auto">
        <AreaChart accessibilityLayer data={data} margin={{ top: 20, right: 16, left: -8, bottom: 0 }}>
          <defs>
            {keys.map((key, index) => {
              const color = chartConfig[key as keyof typeof chartConfig]?.color;
              return (
                <linearGradient key={key} id={`fill-forecast-${index}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={color} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={color} stopOpacity={0.02} />
                </linearGradient>
              );
            })}
          </defs>

          <CartesianGrid {...CHART_GRID_PROPS} />

          <XAxis dataKey="month" tickLine={false} tickMargin={10} axisLine={false} tick={CHART_AXIS_TICK_STYLE} />

          <YAxis
            tickLine={false}
            axisLine={false}
            tickFormatter={formatCompact}
            tick={CHART_AXIS_TICK_STYLE}
            width={74}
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
            content={<CustomTooltip hoveredKey={hoveredKey} showBalance={showBalance} />}
          />

          {isStacked
            ? keys.map((key, index) => {
                const color = chartConfig[key as keyof typeof chartConfig]?.color;
                return (
                  <Area
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stackId="a"
                    stroke={color}
                    strokeWidth={2}
                    fill={`url(#fill-forecast-${index})`}
                    opacity={hoveredKey ? (hoveredKey === key ? 1 : 0.2) : 1}
                    onMouseEnter={() => setHoveredKey(key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    style={{ transition: "opacity 0.2s ease-in-out", cursor: "pointer" }}
                    isAnimationActive={false}
                  />
                );
              })
            : keys.map((key, index) => {
                const color = chartConfig[key as keyof typeof chartConfig]?.color;
                return (
                  <Area
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stroke={color}
                    strokeWidth={3}
                    fill={`url(#fill-forecast-${index})`}
                    dot={{ r: 3, fill: color }}
                    activeDot={{ r: 6, fill: color, stroke: "var(--background)", strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                );
              })}
        </AreaChart>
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
    </div>
  );
}
