'use client';

import { MarketReceiptData, MarketReceiptItem, getRecentMarketTransactions } from '@/app/actions/market';
import { TransactionFormDialog } from '@/components/transaction-form-dialog';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCurrency } from '@/lib/format-currency';
import { cn } from '@/lib/utils';
import { parse } from 'date-fns';
import { Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

const CATEGORIAS = [
  'Açougue',
  'Hortifruti',
  'Limpeza',
  'Higiene',
  'Mercearia',
  'Bebidas',
  'Padaria',
  'Frios',
  'Outros',
];

const UNIDADES = ['UN', 'KG', 'L', 'PCT', 'CX'];

interface ReceiptReviewGridProps {
  initialData: MarketReceiptData;
  onSave?: (data: MarketReceiptData, selectedTxIds: number[]) => void;
  isSaving?: boolean;
}

type RecentTransaction = {
  id: number;
  description: string;
  amount: string;
  date: string;
  type: string;
};

function normalizeDateForPicker(raw: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const parsed = parse(raw, 'yyyy-MM-dd', new Date());
    if (!Number.isNaN(parsed.getTime())) return raw;
  }
  const brMatch = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    const iso = `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    const parsed = parse(iso, 'yyyy-MM-dd', new Date());
    if (!Number.isNaN(parsed.getTime())) return iso;
  }
  return '';
}

export function ReceiptReviewGrid({ initialData, onSave, isSaving }: ReceiptReviewGridProps) {
  const [data, setData] = useState<MarketReceiptData>(initialData);
  const [recentTransactions, setRecentTransactions] = useState<RecentTransaction[]>([]);
  const [selectedTxIds, setSelectedTxIds] = useState<number[]>([]);
  const [searchTx, setSearchTx] = useState('');

  const loadTransactions = () => {
    getRecentMarketTransactions().then(setRecentTransactions).catch(console.error);
  };

  useEffect(() => {
    loadTransactions();
  }, []);

  const handleItemChange = <K extends keyof MarketReceiptItem>(
    index: number,
    field: K,
    value: MarketReceiptItem[K],
  ) => {
    const newItems = [...data.items];
    const item = { ...newItems[index], [field]: value };

    // Autocalculate net_price, discount_amount, and unit_price
    if (field === 'quantity') {
      const qty = Number(value) || 1;
      item.unit_price = Number((Number(item.original_price) / qty).toFixed(2));
    } else if (field === 'unit_price') {
      const qty = Number(item.quantity) || 1;
      item.original_price = Number((Number(value) * qty).toFixed(2));
      item.net_price = Number((item.original_price - Number(item.discount_amount)).toFixed(2));
    } else if (field === 'original_price') {
      const qty = Number(item.quantity) || 1;
      item.unit_price = Number((Number(value) / qty).toFixed(2));
      item.net_price = Number((Number(value) - Number(item.discount_amount)).toFixed(2));
    } else if (field === 'discount_amount') {
      item.net_price = Number((Number(item.original_price) - Number(value)).toFixed(2));
    } else if (field === 'net_price') {
      item.discount_amount = Number((Number(item.original_price) - Number(value)).toFixed(2));
    }

    newItems[index] = item;
    setData({ ...data, items: newItems });
  };

  const handleRemoveItem = (index: number) => {
    const newItems = [...data.items];
    newItems.splice(index, 1);
    setData({ ...data, items: newItems });
  };

  const handleAddItem = () => {
    setData({
      ...data,
      items: [
        ...data.items,
        {
          description: '',
          quantity: 1,
          unit_measure: 'UN',
          category: 'Outros',
          unit_price: 0,
          original_price: 0,
          discount_amount: 0,
          net_price: 0,
        },
      ],
    });
  };

  const total = useMemo(() => {
    return data.items.reduce((acc, item) => acc + (Number(item.net_price) || 0), 0);
  }, [data.items]);

  const sortedAndFilteredTxs = useMemo(() => {
    const filtered = searchTx
      ? recentTransactions.filter((tx) => {
          const lower = searchTx.toLowerCase();
          return tx.description.toLowerCase().includes(lower) || tx.amount.includes(searchTx);
        })
      : [...recentTransactions];

    // Sort by absolute difference to total, then date
    const finalTotal = total || 0;
    filtered.sort((a, b) => {
      const diffA = Math.abs(Number(a.amount) - finalTotal);
      const diffB = Math.abs(Number(b.amount) - finalTotal);
      if (Math.abs(diffA - diffB) > 2) {
        return diffA - diffB;
      }
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });

    return filtered;
  }, [recentTransactions, searchTx, total]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="receipt-store-name" className="text-field-label">
            Estabelecimento
          </Label>
          <Input
            id="receipt-store-name"
            value={data.storeName}
            onChange={(e) => setData({ ...data, storeName: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="receipt-date" className="text-field-label">
            Data
          </Label>
          <DatePicker
            id="receipt-date"
            value={normalizeDateForPicker(data.date)}
            onChange={(nextDate) => setData({ ...data, date: nextDate })}
          />
        </div>
      </div>

      <div className="surface-base rounded-2xl overflow-x-auto">
        <Table className="min-w-[840px]">
          <TableHeader className="bg-surface-elevated/60">
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[340px] min-w-[200px]">Descrição</TableHead>
              <TableHead className="w-[88px]">Qtd</TableHead>
              <TableHead className="w-[104px]">Unidade</TableHead>
              <TableHead className="w-[160px]">Categoria</TableHead>
              <TableHead className="w-[104px]">Valor Un.</TableHead>
              <TableHead className="w-[116px]">Valor Bruto</TableHead>
              <TableHead className="w-[116px]">Desconto</TableHead>
              <TableHead className="w-[116px]">Líquido</TableHead>
              <TableHead className="w-[52px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((item, i) => (
              <TableRow key={i}>
                <TableCell className="p-1.5 md:p-2">
                  <Input
                    inputSize="sm"
                    value={item.description}
                    onChange={(e) => handleItemChange(i, 'description', e.target.value)}
                  />
                </TableCell>
                <TableCell className="p-1.5 md:p-2">
                  <Input
                    inputSize="sm"
                    type="number"
                    step="0.001"
                    value={item.quantity}
                    onChange={(e) => handleItemChange(i, 'quantity', parseFloat(e.target.value) || 0)}
                    className="px-2 tabular-financial"
                  />
                </TableCell>
                <TableCell className="p-1.5 md:p-2">
                  <Select value={item.unit_measure} onValueChange={(val) => handleItemChange(i, 'unit_measure', val)}>
                    <SelectTrigger size="sm" className="w-full px-2">
                      <SelectValue placeholder="UN" />
                    </SelectTrigger>
                    <SelectContent>
                      {UNIDADES.map((u) => (
                        <SelectItem key={u} value={u}>
                          {u}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="p-1.5 md:p-2">
                  <Select value={item.category} onValueChange={(val) => handleItemChange(i, 'category', val)}>
                    <SelectTrigger size="sm" className="w-full px-2">
                      <SelectValue placeholder="Cat..." />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIAS.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="p-1.5 md:p-2">
                  <Input
                    inputSize="sm"
                    type="number"
                    step="0.01"
                    value={item.unit_price}
                    onChange={(e) => handleItemChange(i, 'unit_price', parseFloat(e.target.value) || 0)}
                    className="px-2 tabular-financial"
                  />
                </TableCell>
                <TableCell className="p-1.5 md:p-2">
                  <Input
                    inputSize="sm"
                    type="number"
                    step="0.01"
                    value={item.original_price}
                    onChange={(e) => handleItemChange(i, 'original_price', parseFloat(e.target.value) || 0)}
                    className="px-2 tabular-financial"
                  />
                </TableCell>
                <TableCell className="p-1.5 md:p-2">
                  <Input
                    inputSize="sm"
                    type="number"
                    step="0.01"
                    value={item.discount_amount}
                    onChange={(e) => handleItemChange(i, 'discount_amount', parseFloat(e.target.value) || 0)}
                    className={cn('px-2 tabular-financial', item.discount_amount > 0 && 'text-income font-semibold')}
                  />
                </TableCell>
                <TableCell className="p-1.5 md:p-2">
                  <Input
                    inputSize="sm"
                    type="number"
                    step="0.01"
                    value={item.net_price}
                    onChange={(e) => handleItemChange(i, 'net_price', parseFloat(e.target.value) || 0)}
                    className="px-2 font-semibold tabular-financial"
                  />
                </TableCell>
                <TableCell className="p-1.5 md:p-2 text-center">
                  <IconButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Remover item do cupom"
                    tooltip="Remover item"
                    onClick={() => handleRemoveItem(i)}
                    className="text-expense hover:text-expense hover:bg-expense-soft"
                  >
                    <Trash2 className="size-4" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={7} className="text-right font-medium text-text-secondary">
                Total Calculado:
              </TableCell>
              <TableCell className="font-bold text-foreground tabular-financial">{formatCurrency(total)}</TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        </Table>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4">
          <div className="space-y-0.5">
            <h3 className="text-section-title text-foreground">Vincular Transações</h3>
            <p className="text-subtitle">Selecione as transações correspondentes a este cupom (opcional).</p>
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted pointer-events-none" />
              <Input
                placeholder="Buscar..."
                className="pl-9"
                value={searchTx}
                onChange={(e) => setSearchTx(e.target.value)}
              />
            </div>
            <TransactionFormDialog
              trigger={
                <IconButton type="button" variant="glass" aria-label="Nova despesa" tooltip="Nova despesa">
                  <Plus className="size-4" />
                </IconButton>
              }
              onSuccess={loadTransactions}
            />
          </div>
        </div>

        <div className="surface-base grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[300px] overflow-y-auto p-3 rounded-2xl">
          {sortedAndFilteredTxs.map((tx) => {
            const isSelected = selectedTxIds.includes(tx.id);
            return (
              <button
                key={tx.id}
                type="button"
                aria-pressed={isSelected}
                data-selected={isSelected || undefined}
                onClick={() => {
                  setSelectedTxIds((prev) =>
                    isSelected ? prev.filter((id) => id !== tx.id) : [...prev, tx.id],
                  );
                }}
                className="surface-glass-interactive w-full rounded-2xl p-3.5 text-left"
              >
                <div className="flex justify-between items-start gap-2">
                  <span className="font-medium text-sm text-foreground truncate">{tx.description}</span>
                  <span
                    className={cn(
                      'text-sm font-semibold tabular-financial whitespace-nowrap shrink-0',
                      tx.type === 'income' ? 'text-income' : 'text-expense',
                    )}
                  >
                    {formatCurrency(Number(tx.amount))}
                  </span>
                </div>
                <div className="text-xs text-text-secondary tabular-financial mt-1">
                  {new Date(`${tx.date}T00:00:00`).toLocaleDateString('pt-BR')}
                </div>
              </button>
            );
          })}
          {sortedAndFilteredTxs.length === 0 && (
            <div className="col-span-full p-4 text-center text-sm text-text-secondary">
              {recentTransactions.length === 0 ? 'Buscando transações recentes...' : 'Nenhuma transação encontrada.'}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
        <Button
          type="button"
          variant="glass"
          onClick={handleAddItem}
          disabled={isSaving}
        >
          <Plus className="size-4" />
          Adicionar Linha
        </Button>
        <Button
          type="button"
          onClick={() => onSave?.(data, selectedTxIds)}
          isLoading={isSaving}
          disabled={isSaving}
        >
          {isSaving ? 'Salvando...' : 'Salvar Compra'}
        </Button>
      </div>
    </div>
  );
}
