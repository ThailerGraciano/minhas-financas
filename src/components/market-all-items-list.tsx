'use client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCurrency } from '@/lib/format-currency';
import { cn } from '@/lib/utils';
import { ArrowUpDown, List, ShoppingBasket } from 'lucide-react';
import { useMemo, useState } from 'react';

export type MarketItem = {
  description: string;
  netPrice: number;
  quantity: number;
  unitMeasure: string;
  category: string;
};

interface MarketAllItemsListProps {
  items: MarketItem[];
}

type SortKey = 'description' | 'category' | 'quantity' | 'netPrice';
type SortOrder = 'asc' | 'desc';

export function MarketAllItemsList({ items }: MarketAllItemsListProps) {
  const [sortKey, setSortKey] = useState<SortKey>('netPrice');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  const formatQuantity = (qty: number, measure: string) => {
    const formattedQty = Number.isInteger(qty) ? qty : qty.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
    return `${formattedQty} ${measure}`;
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortOrder(key === 'netPrice' || key === 'quantity' ? 'desc' : 'asc');
    }
  };

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      let aVal: string | number = a[sortKey];
      let bVal: string | number = b[sortKey];

      if (typeof aVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = (bVal as string).toLowerCase();
      }

      if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [items, sortKey, sortOrder]);

  return (
    <Card variant="glass" className="w-full min-w-0">
      <CardHeader className="flex flex-row items-center gap-3 pb-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
          <List className="size-4" />
        </div>
        <div className="space-y-0.5">
          <CardTitle className="text-section-title">Todos os Itens Comprados</CardTitle>
          <CardDescription>Listagem completa de itens do mês</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState
            surface="transparent"
            size="sm"
            icon={<ShoppingBasket className="size-5 text-text-secondary" />}
            title="Nenhum item comprado neste mês"
            description="Escaneie ou importe um cupom fiscal abaixo para analisar seus produtos."
          />
        ) : (
          <div className="surface-base overflow-auto max-h-[400px] rounded-2xl">
            <Table>
              <TableHeader className="bg-surface-elevated sticky top-0 z-10">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-3">
                    <button
                      type="button"
                      onClick={() => handleSort('description')}
                      className={cn(
                        'inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:text-foreground',
                        sortKey === 'description' && 'text-primary',
                      )}
                    >
                      <span>Produto</span>
                      {sortKey === 'description' && <ArrowUpDown className="size-3.5 shrink-0" />}
                    </button>
                  </TableHead>
                  <TableHead className="hidden sm:table-cell">
                    <button
                      type="button"
                      onClick={() => handleSort('category')}
                      className={cn(
                        'inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:text-foreground',
                        sortKey === 'category' && 'text-primary',
                      )}
                    >
                      <span>Categoria</span>
                      {sortKey === 'category' && <ArrowUpDown className="size-3.5 shrink-0" />}
                    </button>
                  </TableHead>
                  <TableHead className="hidden sm:table-cell text-right sm:w-[110px]">
                    <button
                      type="button"
                      onClick={() => handleSort('quantity')}
                      className={cn(
                        'inline-flex items-center justify-end gap-1.5 w-full cursor-pointer transition-colors hover:text-foreground',
                        sortKey === 'quantity' && 'text-primary',
                      )}
                    >
                      <span>Qtd</span>
                      {sortKey === 'quantity' && <ArrowUpDown className="size-3.5 shrink-0" />}
                    </button>
                  </TableHead>
                  <TableHead className="px-3 text-right sm:w-[130px]">
                    <button
                      type="button"
                      onClick={() => handleSort('netPrice')}
                      className={cn(
                        'inline-flex items-center justify-end gap-1.5 w-full cursor-pointer transition-colors hover:text-foreground',
                        sortKey === 'netPrice' && 'text-primary',
                      )}
                    >
                      <span>Total</span>
                      {sortKey === 'netPrice' && <ArrowUpDown className="size-3.5 shrink-0" />}
                    </button>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedItems.map((item, index) => (
                  <TableRow key={`${item.description}-${index}`}>
                    <TableCell className="px-3 font-medium text-sm text-foreground whitespace-normal min-w-0">
                      <span className="block break-words">{item.description}</span>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 sm:hidden">
                        <Badge variant="secondary" className="h-5 px-2 text-xs">
                          {item.category}
                        </Badge>
                        <span className="text-xs font-normal text-text-secondary tabular-financial">
                          {formatQuantity(item.quantity, item.unitMeasure)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge variant="secondary">{item.category}</Badge>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-right text-text-secondary text-sm tabular-financial">
                      {formatQuantity(item.quantity, item.unitMeasure)}
                    </TableCell>
                    <TableCell className="px-3 text-right font-semibold text-sm text-foreground tabular-financial whitespace-nowrap">
                      {formatCurrency(item.netPrice)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
