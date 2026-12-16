"use client";

import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { ArrowDown, ArrowUp, Scale } from "lucide-react";
import { useMemo } from "react";
import { type TransactionWithRelations } from "./transaction-list";

interface TransactionSummaryCardsProps {
  transactions: TransactionWithRelations[];
  accountId?: number;
}

export function TransactionSummaryCards({ transactions, accountId }: TransactionSummaryCardsProps) {
  const { totalIncome, incomeCount, totalExpense, expenseCount, netBalance, totalPending } = useMemo(() => {
    let incomeSum = 0;
    let inCount = 0;
    let expenseSum = 0;
    let expCount = 0;
    let pendingSum = 0;

    for (const tx of transactions) {
      const amount = Number(tx.amount) || 0;

      if (accountId) {
        const isIncoming = tx.type === "income" || (tx.type === "transfer" && tx.parentTransactionId !== null);
        const isOutgoing =
          tx.type === "expense" ||
          tx.type === "credit_card_expense" ||
          (tx.type === "transfer" && tx.parentTransactionId === null);

        if (isIncoming) {
          incomeSum += amount;
          inCount++;
        } else if (isOutgoing) {
          expenseSum += amount;
          expCount++;
          if (tx.status === "pending" || tx.status === "partial") {
            pendingSum += amount;
          }
        }
      } else {
        if (tx.type === "income") {
          incomeSum += amount;
          inCount++;
        } else if (tx.type === "expense" || tx.type === "credit_card_expense") {
          expenseSum += amount;
          expCount++;
          if (tx.status === "pending" || tx.status === "partial") {
            pendingSum += amount;
          }
        }
      }
    }

    return {
      totalIncome: incomeSum,
      incomeCount: inCount,
      totalExpense: expenseSum,
      expenseCount: expCount,
      netBalance: incomeSum - expenseSum,
      totalPending: pendingSum,
    };
  }, [transactions, accountId]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
      <Card variant="glass" size="sm" className="py-4 justify-between min-w-0">
        <CardContent className="px-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-field-label">Receitas</span>
            <div className="size-8 rounded-xl bg-income-soft border border-income-border flex items-center justify-center text-income shrink-0">
              <ArrowUp className="size-4" />
            </div>
          </div>
          <div className="space-y-1 min-w-0">
            <p className="text-metric-sm md:text-metric tabular-financial text-income truncate">
              {formatCurrency(totalIncome)}
            </p>
            <p className="text-xs text-text-secondary tabular-financial">
              {incomeCount} {incomeCount === 1 ? "recebimento" : "recebimentos"}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card variant="glass" size="sm" className="py-4 justify-between min-w-0">
        <CardContent className="px-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-field-label">Despesas</span>
            <div className="size-8 rounded-xl bg-expense-soft border border-expense-border flex items-center justify-center text-expense shrink-0">
              <ArrowDown className="size-4" />
            </div>
          </div>
          <div className="space-y-1 min-w-0">
            <p className="text-metric-sm md:text-metric tabular-financial text-expense truncate">
              {formatCurrency(totalExpense)}
            </p>
            <p className="text-xs text-text-secondary tabular-financial">
              {expenseCount} {expenseCount === 1 ? "despesa" : "despesas"}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card variant="glass" size="sm" className="py-4 justify-between min-w-0">
        <CardContent className="px-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-field-label">Saldo Líquido</span>
            <div className="size-8 rounded-xl bg-info-soft border border-info-border flex items-center justify-center text-info shrink-0">
              <Scale className="size-4" />
            </div>
          </div>
          <div className="space-y-1 min-w-0">
            <p
              className={cn(
                "text-metric-sm md:text-metric tabular-financial truncate",
                netBalance > 0 ? "text-income" : netBalance < 0 ? "text-expense" : "text-foreground",
              )}
            >
              {formatCurrency(netBalance)}
            </p>
            <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-text-secondary">
              <span>{netBalance >= 0 ? "Superávit no período" : "Déficit no período"}</span>
              {totalPending > 0 ? (
                <span className="text-warning font-medium tabular-financial">
                  {formatCurrency(totalPending)} pendente
                </span>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

