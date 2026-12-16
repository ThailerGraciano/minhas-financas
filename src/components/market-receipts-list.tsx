'use client';

import { getMarketReceiptDetails } from '@/app/actions/market';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCurrency } from '@/lib/format-currency';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Receipt, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';

interface MarketReceiptsListProps {
  receipts: {
    id: string;
    storeName: string;
    date: Date;
    totalAmount: string;
  }[];
}

type MarketItem = {
  id: string;
  description: string;
  quantity: string;
  unitMeasure: string;
  category: string | null;
  unitPrice: string;
  originalPrice: string;
  discountAmount: string;
  netPrice: string;
};

export function MarketReceiptsList({ receipts }: MarketReceiptsListProps) {
  const [selectedReceipt, setSelectedReceipt] = useState<{ id: string; storeName: string; date: Date } | null>(null);
  const [items, setItems] = useState<MarketItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (selectedReceipt) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsLoading(true);
      getMarketReceiptDetails(selectedReceipt.id)
        .then((res) => setItems(res))
        .catch((err) => console.error(err))
        .finally(() => setIsLoading(false));
    } else {
      setItems([]);
    }
  }, [selectedReceipt]);

  return (
    <>
      <Card variant="glass" className="w-full min-w-0">
        <CardHeader className="flex flex-row items-center gap-3 pb-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
            <ShoppingBag className="size-4" />
          </div>
          <div className="space-y-0.5">
            <CardTitle className="text-section-title">Histórico de Compras</CardTitle>
            <CardDescription>Clique em um cupom para visualizar os itens detalhados</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {receipts.length === 0 ? (
            <EmptyState
              surface="transparent"
              size="sm"
              icon={<Receipt className="size-5 text-text-secondary" />}
              title="Nenhuma compra encontrada neste mês"
              description="As notas fiscais importadas ou escaneadas aparecerão aqui."
            />
          ) : (
            <div className="surface-base rounded-2xl overflow-hidden">
              <Table>
                <TableHeader className="bg-surface-elevated/60">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="hidden sm:table-cell">Data</TableHead>
                    <TableHead className="px-3 sm:px-3">Mercado/Loja</TableHead>
                    <TableHead className="px-3 sm:px-3 text-right">
                      <span className="sm:hidden">Total</span>
                      <span className="hidden sm:inline">Valor Total</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receipts.map((receipt) => (
                    <TableRow
                      key={receipt.id}
                      className="cursor-pointer"
                      tabIndex={0}
                      role="button"
                      onClick={() => setSelectedReceipt(receipt)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedReceipt(receipt);
                        }
                      }}
                    >
                      <TableCell className="hidden sm:table-cell tabular-financial text-text-secondary">
                        {format(new Date(receipt.date), 'dd/MM/yyyy')}
                      </TableCell>
                      <TableCell className="px-3 font-medium text-foreground whitespace-normal min-w-0">
                        <span className="block break-words">{receipt.storeName}</span>
                        <span className="mt-0.5 block text-xs font-normal text-text-secondary tabular-financial sm:hidden">
                          {format(new Date(receipt.date), 'dd/MM/yyyy')}
                        </span>
                      </TableCell>
                      <TableCell className="px-3 text-right font-semibold text-foreground tabular-financial whitespace-nowrap">
                        {formatCurrency(Number(receipt.totalAmount))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selectedReceipt} onOpenChange={(open) => !open && setSelectedReceipt(null)}>
        <DialogContent className="max-w-[95vw] md:max-w-[90vw] lg:max-w-5xl xl:max-w-6xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalhes da Compra</DialogTitle>
            <DialogDescription>
              {selectedReceipt ? (
                <>
                  <span className="font-semibold text-foreground">{selectedReceipt.storeName}</span>
                  {' • '}
                  {format(new Date(selectedReceipt.date), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                </>
              ) : (
                'Itens extraídos do cupom fiscal.'
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : (
              <div className="surface-base rounded-2xl overflow-x-auto">
                <Table>
                  <TableHeader className="bg-surface-elevated/60">
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Descrição</TableHead>
                      <TableHead>Qtd</TableHead>
                      <TableHead>Un</TableHead>
                      <TableHead>Categoria</TableHead>
                      <TableHead className="text-right">Preço Un.</TableHead>
                      <TableHead className="text-right">Total Item</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => {
                      const discountValue = Number(item.discountAmount);
                      const isDiscounted = discountValue > 0;
                      return (
                        <TableRow
                          key={item.id}
                          className={cn(isDiscounted && 'bg-income-soft/35 hover:bg-income-soft/55')}
                        >
                          <TableCell className="font-medium text-foreground whitespace-normal">
                            <span>{item.description}</span>
                            {isDiscounted && (
                              <Badge variant="success" className="ml-2 tabular-financial">
                                -{formatCurrency(discountValue)}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="tabular-financial text-text-secondary">{item.quantity}</TableCell>
                          <TableCell className="text-text-secondary">{item.unitMeasure}</TableCell>
                          <TableCell>
                            <Badge variant="secondary">{item.category || 'Outros'}</Badge>
                          </TableCell>
                          <TableCell className="text-right tabular-financial text-text-secondary">
                            {formatCurrency(Number(item.unitPrice))}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-financial text-foreground">
                            {formatCurrency(Number(item.netPrice))}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
