"use client";

import { getMonthlyTotalsDetails, type MonthlyTotalsDetailItem, type MonthlyTotalsKind } from "@/app/actions/dashboard";
import { MonthlyTotalsDetailsDialog } from "@/components/monthly-totals-details-dialog";
import { Progress } from "@/components/ui/progress";
import { MASKED_CURRENCY, formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { ArrowDownCircle, ArrowUpCircle, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";

interface MonthlyBalanceGridProps {
  totalIncome: number;
  totalExpense: number;
  selectedMonth: string;
  dateMode: "due_date" | "launch_date";
  showBalance?: boolean;
}

export function MonthlyBalanceGrid({
  totalIncome,
  totalExpense,
  selectedMonth,
  dateMode,
  showBalance = true,
}: MonthlyBalanceGridProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogKind, setDialogKind] = useState<MonthlyTotalsKind>("expense");
  const [items, setItems] = useState<MonthlyTotalsDetailItem[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const totalMoved = totalIncome + totalExpense || 1;
  const incomePercent = (totalIncome / totalMoved) * 100;
  const expensePercent = (totalExpense / totalMoved) * 100;

  const openDetails = async (kind: MonthlyTotalsKind) => {
    const requestId = ++requestIdRef.current;
    setDialogKind(kind);
    setItems(null);
    setError(null);
    setIsLoading(true);
    setDialogOpen(true);

    try {
      const result = await getMonthlyTotalsDetails(selectedMonth, kind, dateMode);
      if (requestId !== requestIdRef.current) return;
      setItems(result);
    } catch {
      if (requestId !== requestIdRef.current) return;
      setError("Não foi possível carregar os lançamentos. Tente novamente.");
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false);
    }
  };

  const handleOpenChange = (open: boolean) => {
    setDialogOpen(open);
    if (!open) requestIdRef.current++;
  };

  const buttonCardClass =
    "surface-glass-interactive group relative flex flex-col overflow-hidden rounded-[20px] pt-5 pb-0 text-left cursor-pointer";

  return (
    <>
      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3 sm:gap-4">
        {/* Card Receitas */}
        <button
          type="button"
          onClick={() => openDetails("income")}
          className={cn(buttonCardClass, "hover:border-income-border")}
          aria-label="Ver receitas que compõem o total"
        >
          <div className="glass-rim-top" aria-hidden="true" />
          <div className="mb-4 flex w-full flex-col gap-2 px-4 sm:px-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-xl bg-income-soft text-income border border-income-border">
                  <ArrowUpCircle className="size-4" />
                </span>
                <span className="text-field-label font-semibold text-text-secondary">Receitas</span>
              </div>
              <ChevronRight className="size-4 text-text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-income" />
            </div>
            <div className="text-display-kpi text-income whitespace-nowrap">
              {showBalance ? formatCurrency(totalIncome) : MASKED_CURRENCY}
            </div>
          </div>
          <Progress
            value={Math.min(100, Math.max(0, incomePercent))}
            variant="income"
            className="mt-auto h-1.5 rounded-none"
          />
        </button>

        {/* Card Despesas */}
        <button
          type="button"
          onClick={() => openDetails("expense")}
          className={cn(buttonCardClass, "hover:border-expense-border")}
          aria-label="Ver despesas que compõem o total"
        >
          <div className="glass-rim-top" aria-hidden="true" />
          <div className="mb-4 flex w-full flex-col gap-2 px-4 sm:px-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-xl bg-expense-soft text-expense border border-expense-border">
                  <ArrowDownCircle className="size-4" />
                </span>
                <span className="text-field-label font-semibold text-text-secondary">Despesas</span>
              </div>
              <ChevronRight className="size-4 text-text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-expense" />
            </div>
            <div className="text-display-kpi text-expense whitespace-nowrap">
              {showBalance ? formatCurrency(totalExpense) : MASKED_CURRENCY}
            </div>
          </div>
          <Progress
            value={Math.min(100, Math.max(0, expensePercent))}
            variant="expense"
            className="mt-auto h-1.5 rounded-none"
          />
        </button>
      </div>

      <MonthlyTotalsDetailsDialog
        open={dialogOpen}
        onOpenChange={handleOpenChange}
        kind={dialogKind}
        selectedMonth={selectedMonth}
        dateMode={dateMode}
        items={items}
        isLoading={isLoading}
        error={error}
        showBalance={showBalance}
      />
    </>
  );
}
