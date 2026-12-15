"use client";

import { getMonthlyTotalsDetails, type MonthlyTotalsDetailItem, type MonthlyTotalsKind } from "@/app/actions/dashboard";
import { MonthlyTotalsDetailsDialog } from "@/components/monthly-totals-details-dialog";
import { Progress } from "@/components/ui/progress";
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
  // Garante que apenas a resposta da última abertura seja aplicada (evita race ao abrir/fechar rápido).
  const requestIdRef = useRef(0);

  const formatCurrency = (value: number) => {
    if (!showBalance) return "••••••";
    return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  };

  const totalMoved = totalIncome + totalExpense || 1; // avoid division by zero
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

  const cardClassName =
    "group text-left bg-card/90 rounded-2xl sm:rounded-[2rem] border border-white/[0.08] shadow-[inset_0_1px_1px_rgba(255,255,255,0.08),0_8px_24px_rgba(0,0,0,0.35)] flex flex-col pt-5 pb-0 overflow-hidden relative cursor-pointer transition-colors hover:border-white/[0.16] hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {/* Card Receitas */}
        <button
          type="button"
          onClick={() => openDetails("income")}
          className={cardClassName}
          aria-label="Ver receitas que compõem o total"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-emerald-500/30 to-transparent" />
          <div className="px-4 sm:px-6 mb-3 sm:mb-4 flex flex-col space-y-2 w-full">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowUpCircle className="h-5 w-5 text-emerald-500" />
                <span className="text-sm font-medium text-muted-foreground">Receitas</span>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-muted-foreground" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-foreground whitespace-nowrap tabular-nums">
              {showBalance && <span className="text-muted-foreground text-sm mr-1">R$</span>}
              {formatCurrency(totalIncome)}
            </div>
          </div>
          <Progress
            value={Math.min(100, Math.max(0, incomePercent))}
            className="h-1 mt-auto bg-muted/30 [&>div]:bg-emerald-500 rounded-none"
          />
        </button>

        {/* Card Despesas */}
        <button
          type="button"
          onClick={() => openDetails("expense")}
          className={cardClassName}
          aria-label="Ver despesas que compõem o total"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-rose-500/30 to-transparent" />
          <div className="px-4 sm:px-6 mb-3 sm:mb-4 flex flex-col space-y-2 w-full">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowDownCircle className="h-5 w-5 text-rose-500" />
                <span className="text-sm font-medium text-muted-foreground">Despesas</span>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-muted-foreground" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-foreground whitespace-nowrap tabular-nums">
              {showBalance && <span className="text-muted-foreground text-sm mr-1">R$</span>}
              {formatCurrency(totalExpense)}
            </div>
          </div>
          <Progress
            value={Math.min(100, Math.max(0, expensePercent))}
            className="h-1 mt-auto bg-muted/30 [&>div]:bg-rose-500 rounded-none"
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
