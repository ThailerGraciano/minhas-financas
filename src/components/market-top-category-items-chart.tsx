'use client';

import { ChartEmptyState } from '@/components/charts/chart-theme';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { formatCurrency } from '@/lib/format-currency';

interface TopItem {
  description: string;
  netPrice: number;
  quantity: number;
  unitMeasure: string;
}

interface CategoryTopItems {
  category: string;
  items: TopItem[];
}

interface MarketTopCategoryItemsChartProps {
  data: CategoryTopItems[];
}

export function MarketTopCategoryItemsChart({ data }: MarketTopCategoryItemsChartProps) {
  if (data.length === 0) {
    return (
      <Card variant="glass" className="flex flex-col h-full w-full min-w-0">
        <CardHeader className="pb-2">
          <CardTitle className="text-section-title">Top 3 Produtos por Categoria</CardTitle>
          <CardDescription>Os itens mais caros de cada seção</CardDescription>
        </CardHeader>
        <CardContent className="flex-1 flex items-center justify-center min-h-[250px]">
          <ChartEmptyState
            title="Sem dados no período"
            description="Nenhum item registrado por categoria neste mês."
          />
        </CardContent>
      </Card>
    );
  }

  const displayData = data.slice(0, 4);

  return (
    <Card variant="glass" className="flex flex-col h-full w-full min-w-0">
      <CardHeader className="pb-3">
        <CardTitle className="text-section-title">Top 3 Produtos por Categoria</CardTitle>
        <CardDescription>Os itens de maior valor em cada seção</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {displayData.map((catData) => (
            <div key={catData.category} className="surface-base rounded-2xl p-3.5 space-y-3 min-w-0">
              <h4 className="text-sm font-semibold text-primary border-b border-border/70 pb-1.5 truncate">
                {catData.category}
              </h4>
              <div className="space-y-3">
                {catData.items.map((item, idx) => {
                  const maxPrice = catData.items[0]?.netPrice ?? 0;
                  const percentage = maxPrice > 0 ? Math.min(100, (item.netPrice / maxPrice) * 100) : 0;

                  return (
                    <div key={`${item.description}-${idx}`} className="space-y-1.5 min-w-0">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="truncate font-medium text-foreground" title={item.description}>
                          {item.description}
                        </span>
                        <span className="font-semibold text-foreground tabular-financial shrink-0">
                          {formatCurrency(item.netPrice)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-text-secondary tabular-financial">
                        <span>
                          {item.quantity} {item.unitMeasure}
                        </span>
                      </div>
                      <Progress value={percentage} className="h-1.5" />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
