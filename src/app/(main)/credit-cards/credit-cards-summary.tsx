"use client";

import { getCreditCardsCategorySummary } from "@/app/actions/credit-cards";
import { MarketCategoryChart } from "@/components/market-category-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { CreditCardType } from "./credit-card-list";

interface CreditCardsSummaryProps {
  cards: CreditCardType[];
  selectedMonth: string;
  initialCategoryData?: { category: string; value: number }[];
  initialMonth?: string;
}

export function CreditCardsSummary({
  cards,
  selectedMonth,
  initialCategoryData,
  initialMonth,
}: CreditCardsSummaryProps) {
  const canUseInitial = initialCategoryData !== undefined && (initialMonth === undefined || selectedMonth === initialMonth);
  const [fetched, setFetched] = useState<{
    month: string;
    data: { category: string; value: number }[];
  } | null>(null);
  const [failedMonth, setFailedMonth] = useState<string | null>(null);

  useEffect(() => {
    if (canUseInitial) {
      return;
    }

    let active = true;
    getCreditCardsCategorySummary(selectedMonth)
      .then((data) => {
        if (active) {
          setFetched({ month: selectedMonth, data });
        }
      })
      .catch(() => {
        if (active) {
          setFailedMonth(selectedMonth);
        }
      });

    return () => {
      active = false;
    };
  }, [selectedMonth, canUseInitial]);

  const categoryData = canUseInitial
    ? initialCategoryData
    : fetched?.month === selectedMonth
      ? fetched.data
      : [];
  const isLoading = !canUseInitial && fetched?.month !== selectedMonth && failedMonth !== selectedMonth;

  const totalInvoice = cards.reduce((acc, card) => acc + (card.invoice_total || 0), 0);
  const totalPaid = cards.reduce((acc, card) => acc + (card.invoice_paid || 0), 0);
  const totalPending = cards.reduce((acc, card) => acc + (card.invoice_pending || 0), 0);
  const totalLimit = cards.reduce((acc, card) => acc + Number(card.creditLimit || 0), 0);

  const percentageUsed = totalLimit > 0 ? (totalInvoice / totalLimit) * 100 : 0;
  const progressVariant = percentageUsed >= 90 ? "expense" : percentageUsed >= 75 ? "warning" : "default";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6 items-start">
      {/* Resumo das Faturas */}
      <Card variant="glass" className="h-full">
        <CardHeader className="pb-1">
          <CardTitle className="text-section-title">Resumo das Faturas</CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col justify-center gap-6 pt-2">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <div className="bg-primary/15 border border-primary/30 text-primary p-2 rounded-xl">
                <Wallet className="size-4" />
              </div>
              <p className="text-sm text-text-secondary font-medium">Total das Faturas</p>
            </div>
            <h3 className="text-display-kpi tabular-financial text-foreground">{formatCurrency(totalInvoice)}</h3>

            <div className="mt-4 space-y-2.5">
              <div className="flex justify-between gap-2 text-sm tabular-financial">
                <span className="text-text-secondary">Uso do Limite Global ({formatCurrency(totalLimit)})</span>
                <span className="font-semibold text-foreground">{formatPercentage(percentageUsed, 1)}</span>
              </div>
              <Progress value={Math.min(percentageUsed, 100)} variant={progressVariant} className="h-2" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-1">
            <div className="bg-income-soft rounded-2xl p-3.5 sm:p-4 border border-income-border min-w-0">
              <div className="flex items-center gap-1.5 mb-1">
                <TrendingDown className="size-4 shrink-0 text-income" />
                <p className="text-xs text-text-secondary truncate">Pago</p>
              </div>
              <p className="text-metric-sm tabular-financial text-income truncate">{formatCurrency(totalPaid)}</p>
            </div>
            <div className="bg-expense-soft rounded-2xl p-3.5 sm:p-4 border border-expense-border min-w-0">
              <div className="flex items-center gap-1.5 mb-1">
                <TrendingUp className="size-4 shrink-0 text-expense" />
                <p className="text-xs text-text-secondary truncate">Pendente</p>
              </div>
              <p className="text-metric-sm tabular-financial text-expense truncate">{formatCurrency(totalPending)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Gráfico de Categorias */}
      <div className="h-full">
        {isLoading ? (
          <Card variant="glass" className="h-full w-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-section-title">Gastos por Categoria</CardTitle>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col items-center justify-center gap-4 min-h-[250px]">
              <Skeleton variant="circle" className="size-40" />
              <Skeleton variant="text" className="w-28" />
            </CardContent>
          </Card>
        ) : (
          <MarketCategoryChart data={categoryData} />
        )}
      </div>
    </div>
  );
}
