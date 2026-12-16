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
import { formatCompactCurrency, formatCurrency } from '@/lib/format-currency';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';

interface TopMarketItemsChartProps {
  data: {
    description: string;
    netPrice: number;
    quantity: number;
    unitMeasure: string;
  }[];
}

const chartConfig = {
  netPrice: {
    label: 'Total (R$)',
    color: CHART_SEMANTIC_COLORS.periwinkle,
  },
} satisfies ChartConfig;

export function TopMarketItemsChart({ data }: TopMarketItemsChartProps) {
  const chartData = data.map((item) => ({
    ...item,
    shortDescription: item.description.length > 20 ? `${item.description.substring(0, 20)}...` : item.description,
  }));

  if (data.length === 0) {
    return (
      <Card variant="glass" className="flex flex-col h-full w-full min-w-0">
        <CardHeader className="pb-2">
          <CardTitle className="text-section-title">Produtos Mais Caros</CardTitle>
          <CardDescription>Itens com maior gasto no ciclo</CardDescription>
        </CardHeader>
        <CardContent className="flex-1 flex items-center justify-center min-h-[250px]">
          <ChartEmptyState
            title="Sem dados no período"
            description="Nenhum produto encontrado para este mês."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card variant="glass" className="flex flex-col h-full w-full min-w-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-section-title">Produtos Mais Caros</CardTitle>
        <CardDescription>Itens com maior impacto no orçamento</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 min-h-[260px]">
        <ChartContainer config={chartConfig} className="w-full h-full min-h-[260px] aspect-auto">
          <BarChart
            accessibilityLayer
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
          >
            <CartesianGrid {...CHART_GRID_PROPS} horizontal={false} vertical />
            <XAxis
              type="number"
              tickLine={false}
              axisLine={false}
              tick={CHART_AXIS_TICK_STYLE}
              tickFormatter={(value: number) => formatCompactCurrency(value)}
            />
            <YAxis
              dataKey="shortDescription"
              type="category"
              tickLine={false}
              axisLine={false}
              tick={CHART_AXIS_TICK_STYLE}
              width={112}
            />
            <ChartTooltip
              cursor={CHART_BAR_CURSOR}
              content={
                <ChartTooltipContent
                  formatter={(value, _name, item) => {
                    const payload = item?.payload as
                      | { description?: string; quantity?: number; unitMeasure?: string }
                      | undefined;
                    return (
                      <div className="flex flex-1 items-center justify-between gap-4 leading-none">
                        <span className="inline-flex items-center gap-2 text-text-secondary">
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: CHART_SEMANTIC_COLORS.periwinkle }}
                          />
                          <span>
                            {payload?.description ?? 'Produto'} ({payload?.quantity ?? 0}{' '}
                            {payload?.unitMeasure ?? ''})
                          </span>
                        </span>
                        <span className="tabular-financial font-semibold text-foreground">
                          {formatCurrency(Number(value))}
                        </span>
                      </div>
                    );
                  }}
                />
              }
            />
            <Bar
              dataKey="netPrice"
              fill={CHART_SEMANTIC_COLORS.periwinkle}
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
