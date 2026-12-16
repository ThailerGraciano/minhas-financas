'use client';

import { ClientDataLoader } from '@/components/client-data-loader';
import { getMarketFullData } from '@/app/actions/market-full';
import { ShoppingCart, PiggyBank } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format-currency';
import { MarketScannerClient } from './market-scanner-client';
import { MarketCategoryChart } from '@/components/market-category-chart';
import { TopMarketItemsChart } from '@/components/top-market-items-chart';
import { MarketReceiptsList } from '@/components/market-receipts-list';
import { MarketCategoryHistoryChart } from '@/components/market-category-history-chart';
import { MarketCategoryItemsChart } from '@/components/market-category-items-chart';
import { MarketTopCategoryItemsChart } from '@/components/market-top-category-items-chart';
import { MarketAllItemsList } from '@/components/market-all-items-list';

type MarketFullData = Awaited<ReturnType<typeof getMarketFullData>>;

export function MarketClientPage({ closingDay, initialData }: { closingDay: number; initialData: MarketFullData }) {
  return (
    <ClientDataLoader
      closingDay={closingDay}
      initialData={initialData}
      fetchAction={getMarketFullData}
      headerContent={
        <div className="space-y-1">
          <h1 className="text-page-title text-foreground">Mercado Inteligente</h1>
          <p className="text-subtitle">
            Análise de compras por categoria, histórico de cupons e extração automática por IA.
          </p>
        </div>
      }
    >
      {(data) => (
        <div className="space-y-6 w-full min-w-0">
          <div className="grid gap-4 md:gap-6 md:grid-cols-2 min-w-0">
            <Card variant="glass">
              <CardContent className="flex flex-col gap-3 py-1">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                    <ShoppingCart className="size-4" />
                  </div>
                  <span className="text-field-label">Gasto Total no Mercado</span>
                </div>
                <div className="text-display-kpi text-foreground tabular-financial">
                  {formatCurrency(data.dashboardData.totalSpent)}
                </div>
              </CardContent>
            </Card>

            <Card variant="glass">
              <CardContent className="flex flex-col gap-3 py-1">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 items-center justify-center rounded-xl border border-income-border bg-income-soft text-income">
                    <PiggyBank className="size-4" />
                  </div>
                  <span className="text-field-label">Economia com Descontos</span>
                </div>
                <div className="text-display-kpi text-income tabular-financial">
                  {formatCurrency(data.dashboardData.totalDiscount)}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2 min-w-0">
            <MarketCategoryChart data={data.dashboardData.spendingByCategory} />
            <MarketCategoryItemsChart data={data.dashboardData.spendingByCategory} />

            <div className="lg:col-span-2 min-w-0">
              <MarketCategoryHistoryChart data={data.categoryHistory} />
            </div>

            <TopMarketItemsChart data={data.dashboardData.topExpensiveItems} />
            <MarketTopCategoryItemsChart data={data.dashboardData.topItemsByCategory} />
          </div>

          <MarketAllItemsList items={data.dashboardData.allItems} />

          <MarketReceiptsList receipts={data.receipts} />

          <MarketScannerClient />
        </div>
      )}
    </ClientDataLoader>
  );
}
