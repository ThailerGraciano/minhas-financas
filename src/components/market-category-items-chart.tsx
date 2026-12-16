'use client';

import {
  CHART_AXIS_TICK_STYLE,
  CHART_BAR_CURSOR,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  ChartEmptyState,
} from '@/components/charts/chart-theme';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { formatCurrency } from '@/lib/format-currency';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';

interface MarketCategoryItemsChartProps {
  data: { category: string; value: number }[];
}

const chartConfig = {
  value: {
    label: 'Valor',
    color: CHART_SEMANTIC_COLORS.lavender,
  },
} satisfies ChartConfig;

export function MarketCategoryItemsChart({ data }: MarketCategoryItemsChartProps) {
  if (data.length === 0) {
    return (
      <Card variant="glass" className="flex flex-col h-full w-full min-w-0">
        <CardHeader className="pb-2">
          <CardTitle className="text-section-title">Volume por Categoria</CardTitle>
          <CardDescription>Valor total gasto por categoria</CardDescription>
        </CardHeader>
        <CardContent className="flex-1 flex items-center justify-center min-h-[250px]">
          <ChartEmptyState
            title="Sem dados no período"
            description="Nenhum gasto por categoria registrado neste ciclo."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card variant="glass" className="flex flex-col h-full w-full min-w-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-section-title">Volume por Categoria</CardTitle>
        <CardDescription>Valor total gasto por categoria</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 min-h-[260px]">
        <ChartContainer config={chartConfig} className="h-full w-full min-h-[260px] aspect-auto">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 20, left: 0, bottom: 0 }}
          >
            <CartesianGrid {...CHART_GRID_PROPS} horizontal={false} vertical />
            <XAxis type="number" hide />
            <YAxis
              dataKey="category"
              type="category"
              axisLine={false}
              tickLine={false}
              tickMargin={10}
              width={108}
              tick={CHART_AXIS_TICK_STYLE}
              tickFormatter={(value: string) => (value.length > 13 ? `${value.substring(0, 13)}...` : value)}
            />
            <ChartTooltip
              cursor={CHART_BAR_CURSOR}
              content={
                <ChartTooltipContent
                  formatter={(value, name, item) => (
                    <div className="flex flex-1 items-center justify-between gap-4 leading-none">
                      <span className="inline-flex items-center gap-2 text-text-secondary">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color || CHART_SEMANTIC_COLORS.lavender }}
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
            <Bar
              dataKey="value"
              fill={CHART_SEMANTIC_COLORS.lavender}
              radius={[0, 6, 6, 0]}
              stroke="transparent"
              isAnimationActive={false}
            />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
