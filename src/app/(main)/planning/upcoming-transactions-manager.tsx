"use client";

import { TransactionDetailsDialog } from "@/components/transaction-details-dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { formatCurrency } from "@/lib/format-currency";
import { getCashFlowDelta, type PlanningTransactionItem } from "@/lib/planning-balance";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CreditCard, Landmark, WalletCards } from "lucide-react";
import { useState } from "react";

export type Transaction = PlanningTransactionItem;

interface UpcomingTransactionsManagerProps {
  upcomingTransactions: PlanningTransactionItem[];
  overdueTransactions: PlanningTransactionItem[];
  overdueDialogOpen?: boolean;
  onOverdueDialogOpenChange?: (open: boolean) => void;
}

export function UpcomingTransactionsManager({
  upcomingTransactions,
  overdueTransactions,
  overdueDialogOpen,
  onOverdueDialogOpenChange,
}: UpcomingTransactionsManagerProps) {
  const [internalDialogOpen, setInternalDialogOpen] = useState(false);
  const [viewingTransaction, setViewingTransaction] = useState<PlanningTransactionItem | null>(null);

  const isDialogOpen = overdueDialogOpen !== undefined ? overdueDialogOpen : internalDialogOpen;
  const setIsDialogOpen = onOverdueDialogOpenChange ?? setInternalDialogOpen;

  const getLeftDateParts = (dateStr: string) => {
    try {
      const parsed = parseISO(dateStr);
      const dayMonth = format(parsed, "dd/MM");
      const rawWeek = format(parsed, "EEE", { locale: ptBR }).replace(".", "");
      const weekDay = rawWeek.slice(0, 3);
      const capitalizedWeek = weekDay.charAt(0).toUpperCase() + weekDay.slice(1);
      return { dayMonth, weekDay: capitalizedWeek };
    } catch {
      return { dayMonth: dateStr, weekDay: "" };
    }
  };

  const formatFullDate = (dateStr: string) => {
    try {
      return format(parseISO(dateStr), "dd/MM/yyyy", { locale: ptBR });
    } catch {
      return dateStr;
    }
  };

  let totalOverdueExpenses = 0;
  let totalOverdueIncomes = 0;
  let netOverdueAmount = 0;
  for (const tx of overdueTransactions) {
    const delta = getCashFlowDelta(tx);
    if (delta < 0) {
      totalOverdueExpenses += Math.abs(delta);
    } else if (delta > 0) {
      totalOverdueIncomes += delta;
    }
    netOverdueAmount += delta;
  }
  const hasOverdue = overdueTransactions.length > 0;

  const getStatusBadge = (tx: PlanningTransactionItem) => {
    const isInvoice =
      tx.description.toLowerCase().includes("fatura") ||
      Boolean(tx.creditCard) ||
      Boolean(tx.creditCardId) ||
      tx.type === "credit_card_expense";

    const isVirtual = typeof tx.id === "number" && tx.id < 0;

    if (isInvoice) {
      return <Badge variant="lavender">Aberto</Badge>;
    }

    if (isVirtual) {
      return <Badge variant="success">Previsto</Badge>;
    }

    return <Badge variant="warning">Pendente</Badge>;
  };

  const getThematicIcon = (tx: PlanningTransactionItem) => {
    const isInvoice =
      tx.description.toLowerCase().includes("fatura") || Boolean(tx.creditCard) || Boolean(tx.creditCardId);
    const isIncome =
      getCashFlowDelta(tx) > 0 || tx.type === "income" || (tx.type === "transfer" && !!tx.parentTransactionId);

    if (isInvoice) {
      return <CreditCard className="size-4 text-primary" />;
    }
    if (isIncome) {
      return <ArrowUpRight className="size-4 text-income" />;
    }
    if (tx.type === "transfer") {
      return <Landmark className="size-4 text-info" />;
    }
    return <ArrowDownRight className="size-4 text-expense" />;
  };

  return (
    <>
      <Card variant="glass" className="flex flex-col">
        <CardHeader className="flex flex-row items-center justify-between pb-2 pt-1 px-5 sm:px-6">
          <CardTitle className="text-section-title flex items-center gap-2 text-foreground">
            <WalletCards className="size-5 text-primary shrink-0" />
            Próximos Lançamentos
          </CardTitle>
          <Badge variant="glass" className="tabular-financial shrink-0">
            {upcomingTransactions.length} {upcomingTransactions.length === 1 ? "item" : "itens"}
          </Badge>
        </CardHeader>

        <CardContent className="px-4 sm:px-6 pb-2 pt-0 space-y-3 flex-1 overflow-y-auto max-h-[500px]">
          {hasOverdue && (
            <button
              type="button"
              onClick={() => setIsDialogOpen(true)}
              className="w-full text-left p-3.5 rounded-2xl bg-expense-soft hover:bg-expense/20 border border-expense-border cursor-pointer transition-[background-color,border-color] duration-150 flex items-center justify-between gap-3 group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="size-9 rounded-xl bg-expense-soft border border-expense-border text-expense flex items-center justify-center shrink-0">
                  <AlertTriangle className="size-5" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-expense group-hover:underline">
                    {overdueTransactions.length}{" "}
                    {overdueTransactions.length === 1 ? "lançamento vencido" : "lançamentos vencidos"}
                  </span>
                  <span className="text-xs text-text-secondary truncate max-w-[200px] sm:max-w-xs">
                    {overdueTransactions.map((tx) => tx.description).join(", ")}
                  </span>
                </div>
              </div>
              <span
                className={cn(
                  "text-sm font-bold tabular-financial shrink-0",
                  netOverdueAmount >= 0 ? "text-income" : "text-expense",
                )}
              >
                {formatCurrency(netOverdueAmount, { showSign: netOverdueAmount >= 0 })}
              </span>
            </button>
          )}

          {upcomingTransactions.length === 0 && !hasOverdue ? (
            <EmptyState
              surface="transparent"
              size="sm"
              icon={<WalletCards className="size-5 text-text-secondary" />}
              title="Nenhum lançamento previsto"
              description="Não há lançamentos futuros programados para este período."
            />
          ) : (
            <div className="space-y-2.5">
              {upcomingTransactions.map((tx) => {
                const isIncome =
                  getCashFlowDelta(tx) > 0 ||
                  tx.type === "income" ||
                  (tx.type === "transfer" && !!tx.parentTransactionId);
                const accountName = tx.account?.name || tx.creditCard?.name || "Conta";
                const categoryName = tx.category?.name || "Geral";
                const dateParts = getLeftDateParts(tx.dueDate || "");

                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setViewingTransaction(tx)}
                    className="w-full text-left p-3 rounded-2xl surface-base hover:bg-surface-elevated/60 hover:border-glass-border-interactive transition-[background-color,border-color] duration-150 flex items-center justify-between gap-2.5 sm:gap-3 text-sm cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      <div className="flex flex-col items-center justify-center shrink-0 w-10 sm:w-11 text-center select-none leading-tight">
                        <span className="text-xs sm:text-sm font-bold text-foreground tabular-financial">
                          {dateParts.dayMonth}
                        </span>
                        <span className="text-xs font-medium text-text-secondary uppercase tracking-tight">
                          {dateParts.weekDay}
                        </span>
                      </div>

                      <div className="size-9 sm:size-10 rounded-xl bg-surface-elevated border border-glass-border flex items-center justify-center shrink-0">
                        {getThematicIcon(tx)}
                      </div>

                      <div className="flex flex-col min-w-0 flex-1">
                        <span className="font-semibold text-xs sm:text-sm text-foreground truncate" title={tx.description}>
                          {tx.description}
                        </span>
                        <span className="text-xs text-text-secondary truncate">
                          {accountName} • {categoryName}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end shrink-0 gap-1 pl-1">
                      <span
                        className={cn(
                          "font-bold text-xs sm:text-sm tabular-financial leading-tight",
                          isIncome ? "text-income" : "text-expense",
                        )}
                      >
                        {formatCurrency(isIncome ? Number(tx.amount) : -Number(tx.amount), {
                          showSign: isIncome,
                        })}
                      </span>

                      <div>{getStatusBadge(tx)}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de Detalhes dos Lançamentos Vencidos */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-expense text-base sm:text-lg">
              <AlertTriangle className="size-5 shrink-0" />
              Lançamentos Vencidos
            </DialogTitle>
            <DialogDescription>
              Estes lançamentos estão pendentes e a data de vencimento já passou.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-1">
            <div className="rounded-xl border border-expense-border p-3 text-center bg-expense-soft">
              <span className="text-xs text-text-secondary block mb-1 font-medium">Total Saídas</span>
              <span className="font-bold text-expense text-sm tabular-financial">
                {formatCurrency(totalOverdueExpenses)}
              </span>
            </div>
            <div className="rounded-xl border border-income-border p-3 text-center bg-income-soft">
              <span className="text-xs text-text-secondary block mb-1 font-medium">Total Entradas</span>
              <span className="font-bold text-income text-sm tabular-financial">
                {formatCurrency(totalOverdueIncomes)}
              </span>
            </div>
          </div>

          <div className="max-h-[360px] overflow-y-auto space-y-2 pr-0.5">
            {overdueTransactions.map((tx) => {
              const isIncome =
                getCashFlowDelta(tx) > 0 ||
                tx.type === "income" ||
                (tx.type === "transfer" && !!tx.parentTransactionId);
              const accountName = tx.account?.name || tx.creditCard?.name || "Geral";
              const categoryName = tx.category?.name || "Geral";

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setViewingTransaction(tx)}
                  className="w-full text-left p-3 rounded-xl surface-base hover:bg-surface-elevated/60 hover:border-glass-border-interactive transition-[background-color,border-color] duration-150 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="size-9 rounded-lg bg-surface-elevated border border-glass-border flex items-center justify-center shrink-0">
                      {getThematicIcon(tx)}
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="font-semibold text-xs sm:text-sm text-foreground truncate" title={tx.description}>
                        {tx.description}
                      </span>
                      <div className="flex items-center gap-1.5 text-xs text-text-secondary truncate mt-0.5">
                        <span className="text-expense font-semibold tabular-financial shrink-0">
                          {formatFullDate(tx.dueDate)}
                        </span>
                        <span>•</span>
                        <span className="truncate">
                          {accountName} • {categoryName}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end shrink-0">
                    <span
                      className={cn(
                        "font-bold text-xs sm:text-sm tabular-financial whitespace-nowrap",
                        isIncome ? "text-income" : "text-expense",
                      )}
                    >
                      {formatCurrency(isIncome ? Number(tx.amount) : -Number(tx.amount), {
                        showSign: isIncome,
                      })}
                    </span>
                    <span className="text-xs text-warning font-medium">Pendente</span>
                  </div>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <TransactionDetailsDialog
        transaction={viewingTransaction}
        open={!!viewingTransaction}
        onOpenChange={(open) => !open && setViewingTransaction(null)}
      />
    </>
  );
}
