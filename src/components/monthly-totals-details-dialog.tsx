"use client";

import type { MonthlyTotalsDetailItem, MonthlyTotalsKind } from "@/app/actions/dashboard";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { MASKED_CURRENCY, formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowDownCircle, ArrowUpCircle, CreditCard, Inbox, Landmark } from "lucide-react";
import { useMemo } from "react";

interface MonthlyTotalsDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: MonthlyTotalsKind;
  selectedMonth: string;
  dateMode: "due_date" | "launch_date";
  items: MonthlyTotalsDetailItem[] | null;
  isLoading: boolean;
  error: string | null;
  showBalance: boolean;
}

type ItemGroup = {
  key: string;
  label: string;
  isCard: boolean;
  total: number;
  items: MonthlyTotalsDetailItem[];
};

function groupItems(items: MonthlyTotalsDetailItem[]): ItemGroup[] {
  const map = new Map<string, ItemGroup>();
  for (const item of items) {
    const isCard = item.type === "credit_card_expense";
    const label = isCard ? (item.creditCardName ?? "Cartão") : (item.accountName ?? "Sem conta");
    const key = `${isCard ? "card" : "account"}:${label}`;
    const group = map.get(key) ?? { key, label, isCard, total: 0, items: [] };
    group.total += item.amount;
    group.items.push(item);
    map.set(key, group);
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

export function MonthlyTotalsDetailsDialog({
  open,
  onOpenChange,
  kind,
  selectedMonth,
  dateMode,
  items,
  isLoading,
  error,
  showBalance,
}: MonthlyTotalsDetailsDialogProps) {
  const isIncome = kind === "income";
  const displayAmount = (value: number) => (showBalance ? formatCurrency(value) : MASKED_CURRENCY);

  const groups = useMemo(() => (items ? groupItems(items) : []), [items]);
  const total = useMemo(() => (items ? items.reduce((acc, i) => acc + i.amount, 0) : 0), [items]);

  const monthLabel = format(parseISO(`${selectedMonth}-01`), "MMMM 'de' yyyy", { locale: ptBR });
  const Icon = isIncome ? ArrowUpCircle : ArrowDownCircle;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="border-b border-border/70 p-5 pb-4 sm:p-6">
          <DialogTitle className="flex items-center gap-2">
            <Icon className={cn("size-5", isIncome ? "text-income" : "text-expense")} />
            {isIncome ? "Receitas" : "Despesas"} do mês
          </DialogTitle>
          <DialogDescription>
            Competência de {monthLabel} · {dateMode === "due_date" ? "por vencimento" : "por lançamento"}
          </DialogDescription>
          <div className="flex items-end justify-between pt-2">
            <span className="text-xs text-text-secondary">
              {isLoading || !items
                ? "Carregando..."
                : `${items.length} ${items.length === 1 ? "lançamento" : "lançamentos"}`}
            </span>
            <div className={cn("text-metric tabular-financial", isIncome ? "text-income" : "text-expense")}>
              {isLoading || !items ? <Skeleton className="h-7 w-32" /> : displayAmount(total)}
            </div>
          </div>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto p-3 sm:p-4">
          {error ? (
            <EmptyState
              surface="transparent"
              size="sm"
              title="Erro ao carregar lançamentos"
              description={error}
              className="border-expense-border text-expense"
            />
          ) : isLoading || !items ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              surface="transparent"
              size="sm"
              icon={<Inbox className="size-5 text-text-secondary" />}
              title={`Nenhuma ${isIncome ? "receita" : "despesa"} nesta competência`}
              description="Não há movimentações registradas neste período."
            />
          ) : (
            groups.map((group) => (
              <section key={group.key} className="space-y-1.5">
                <div className="flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-text-secondary">
                  <span className="flex items-center gap-1.5">
                    {group.isCard ? <CreditCard className="size-3.5 text-primary" /> : <Landmark className="size-3.5 text-info" />}
                    {group.isCard ? `Fatura ${group.label}` : group.label}
                  </span>
                  <span className="tabular-financial text-foreground">{displayAmount(group.total)}</span>
                </div>
                <ul className="surface-base divide-y divide-border/60 rounded-xl overflow-hidden">
                  {group.items.map((item) => {
                    const dateStr = dateMode === "due_date" ? item.dueDate : item.launchDate;
                    const isPaid = item.status === "paid";
                    return (
                      <li key={item.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">{item.description}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-text-secondary">
                            <span>{format(parseISO(dateStr), "dd/MM/yyyy")}</span>
                            {item.categoryName && <span>· {item.categoryName}</span>}
                            {item.installmentTotal && item.installmentTotal > 1 && (
                              <Badge variant="info" className="h-5 px-2 text-xs">
                                {item.installmentCurrent}/{item.installmentTotal}
                              </Badge>
                            )}
                            {item.isFixed && (
                              <Badge variant="warning" className="h-5 px-2 text-xs">
                                Fixa
                              </Badge>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-0.5">
                          <span
                            className={cn(
                              "tabular-financial text-sm font-semibold",
                              isIncome ? "text-income" : "text-foreground",
                            )}
                          >
                            {displayAmount(item.amount)}
                          </span>
                          <span className={cn("text-xs font-medium", isPaid ? "text-income" : "text-warning")}>
                            {isPaid ? (isIncome ? "Recebido" : "Pago") : "Pendente"}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
