'use client';

import {
  CHART_AXIS_TICK_STYLE,
  CHART_GRID_PROPS,
  CHART_TOOLTIP_CURSOR,
  ChartEmptyState,
  getChartSeriesColor,
} from '@/components/charts/chart-theme';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { formatCompactCurrency, formatCurrency } from '@/lib/format-currency';
import { useId, useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';

interface MarketCategoryHistoryChartProps {
  data: Record<string, string | number>[];
}

export function MarketCategoryHistoryChart({ data }: MarketCategoryHistoryChartProps) {
  const gradientPrefix = useId().replace(/:/g, '');

  const categories = useMemo(() => {
    const cats = new Set<string>();
    data.forEach((monthData) => {
      Object.keys(monthData).forEach((key) => {
        if (key !== 'month') cats.add(key);
      });
    });
    return Array.from(cats);
  }, [data]);

  const config = useMemo(() => {
    return categories.reduce((acc, cat, index) => {
      acc[cat] = {
        label: cat,
        color: getChartSeriesColor(index),
      };
      return acc;
    }, {} as ChartConfig);
  }, [categories]);

  if (data.length === 0 || categories.length === 0) {
    return (
      <Card variant="glass" className="flex flex-col h-full w-full min-w-0">
        <CardHeader className="pb-2">
          <CardTitle className="text-section-title">Evolução por Categoria</CardTitle>
          <CardDescription>Últimos 3 meses</CardDescription>
        </CardHeader>
        <CardContent className="flex-1 flex items-center justify-center min-h-[250px]">
          <ChartEmptyState
            title="Sem histórico no período"
            description="Nenhum dado disponível para comparar os últimos 3 meses."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card variant="glass" className="flex flex-col h-full w-full min-w-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-section-title">Evolução por Categoria</CardTitle>
        <CardDescription>Últimos 3 meses</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 min-h-[260px]">
        <ChartContainer config={config} className="h-full w-full min-h-[260px] aspect-auto">
          <AreaChart data={data} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
            <defs>
              {categories.map((cat, index) => {
                const color = getChartSeriesColor(index);
                return (
                  <linearGradient key={cat} id={`${gradientPrefix}-${index}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={color} stopOpacity={0.38} />
                    <stop offset="95%" stopColor={color} stopOpacity={0.02} />
                  </linearGradient>
                );
              })}
            </defs>
            <CartesianGrid {...CHART_GRID_PROPS} />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tick={CHART_AXIS_TICK_STYLE}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              width={68}
              tick={CHART_AXIS_TICK_STYLE}
              tickFormatter={(value: number) => formatCompactCurrency(value)}
            />
            <ChartTooltip
              cursor={CHART_TOOLTIP_CURSOR}
              content={
                <ChartTooltipContent
                  formatter={(value, name, item) => (
                    <div className="flex flex-1 items-center justify-between gap-4 leading-none">
                      <span className="inline-flex items-center gap-2 text-text-secondary">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color || 'var(--primary)' }}
                        />
                        <span>{String(name)}</span>
                      </span>
                      <span className="tabular-financial font-semibold text-foreground">
                        {formatCurrency(Number(value))}
                      </span>
                    </div>
                  )}
                />
              }
            />
            {categories.map((cat, index) => {
              const color = getChartSeriesColor(index);
              return (
                <Area
                  key={cat}
                  type="monotone"
                  dataKey={cat}
                  stackId="1"
                  stroke={color}
                  strokeWidth={2}
                  fill={`url(#${gradientPrefix}-${index})`}
                  isAnimationActive={false}
                />
              );
            })}
            <ChartLegend content={<ChartLegendContent />} className="mt-4" />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
