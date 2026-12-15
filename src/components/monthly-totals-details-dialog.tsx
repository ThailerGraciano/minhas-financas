"use client";

import type { MonthlyTotalsDetailItem, MonthlyTotalsKind } from "@/app/actions/dashboard";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowDownCircle, ArrowUpCircle, CreditCard, Landmark } from "lucide-react";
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

const currencyFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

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
  const formatCurrency = (value: number) => (showBalance ? currencyFormatter.format(value) : "R$ ••••••");

  const groups = useMemo(() => (items ? groupItems(items) : []), [items]);
  const total = useMemo(() => (items ? items.reduce((acc, i) => acc + i.amount, 0) : 0), [items]);

  const monthLabel = format(parseISO(`${selectedMonth}-01`), "MMMM 'de' yyyy", { locale: ptBR });
  const Icon = isIncome ? ArrowUpCircle : ArrowDownCircle;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl p-0 gap-0 overflow-hidden flex flex-col">
        <DialogHeader className="p-5 sm:p-6 pb-4 border-b border-white/[0.08]">
          <DialogTitle className="flex items-center gap-2">
            <Icon className={cn("h-5 w-5", isIncome ? "text-emerald-500" : "text-rose-500")} />
            {isIncome ? "Receitas" : "Despesas"} do mês
          </DialogTitle>
          <DialogDescription>
            Competência de {monthLabel} · {dateMode === "due_date" ? "por vencimento" : "por lançamento"}
          </DialogDescription>
          <div className="flex items-end justify-between pt-2">
            <span className="text-xs text-muted-foreground">
              {isLoading || !items ? "Carregando..." : `${items.length} lançamento${items.length === 1 ? "" : "s"}`}
            </span>
            <div className="text-2xl font-bold tabular-nums">
              {isLoading || !items ? <Skeleton className="h-7 w-32" /> : formatCurrency(total)}
            </div>
          </div>
        </DialogHeader>

        <div className="overflow-y-auto max-h-[60vh] p-3 sm:p-4 space-y-4">
          {error ? (
            <p className="text-center text-sm text-rose-400 py-8">{error}</p>
          ) : isLoading || !items ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">
              Nenhuma {isIncome ? "receita" : "despesa"} nesta competência.
            </p>
          ) : (
            groups.map((group) => (
              <section key={group.key} className="space-y-1.5">
                <div className="flex items-center justify-between px-1 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  <span className="flex items-center gap-1.5">
                    {group.isCard ? <CreditCard className="h-3.5 w-3.5" /> : <Landmark className="h-3.5 w-3.5" />}
                    {group.isCard ? `Fatura ${group.label}` : group.label}
                  </span>
                  <span className="tabular-nums">{formatCurrency(group.total)}</span>
                </div>
                <ul className="rounded-xl border border-white/[0.06] bg-card/60 divide-y divide-white/[0.06]">
                  {group.items.map((item) => {
                    const dateStr = dateMode === "due_date" ? item.dueDate : item.launchDate;
                    const isPaid = item.status === "paid";
                    return (
                      <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-foreground">{item.description}</p>
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-muted-foreground mt-0.5">
                            <span>{format(parseISO(dateStr), "dd/MM/yyyy")}</span>
                            {item.categoryName && <span>· {item.categoryName}</span>}
                            {item.installmentTotal && item.installmentTotal > 1 && (
                              <span className="rounded-full bg-white/[0.06] px-1.5 py-px">
                                {item.installmentCurrent}/{item.installmentTotal}
                              </span>
                            )}
                            {item.isFixed && <span className="rounded-full bg-white/[0.06] px-1.5 py-px">Fixa</span>}
                          </div>
                        </div>
                        <div className="flex flex-col items-end shrink-0">
                          <span className="font-semibold tabular-nums">{formatCurrency(item.amount)}</span>
                          <span
                            className={cn(
                              "text-[10px] font-medium",
                              isPaid ? "text-emerald-500" : "text-amber-400",
                            )}
                          >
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
