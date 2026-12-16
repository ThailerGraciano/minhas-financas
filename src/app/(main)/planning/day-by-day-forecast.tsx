"use client";

import { DaySelectorCarousel } from "@/components/day-selector-carousel";
import { TransactionDetailsDialog } from "@/components/transaction-details-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { formatCurrency } from "@/lib/format-currency";
import {
  getCashFlowDelta,
  type OverdueSummary,
  type PlanningDayProjection,
  type PlanningPeriodKind,
  type PlanningTransactionItem,
} from "@/lib/planning-balance";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  CreditCard,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";

export type ForecastTransaction = PlanningTransactionItem;
export type DayProjection = PlanningDayProjection;

interface DayByDayForecastProps {
  projection: PlanningDayProjection[];
  todayDate: string;
  periodKind: PlanningPeriodKind;
  overdueSummary: OverdueSummary;
  includeOverdue: boolean;
  onOpenOverdueDialog?: () => void;
}

export function DayByDayForecast({
  projection,
  todayDate,
  periodKind,
  overdueSummary,
  includeOverdue,
  onOpenOverdueDialog,
}: DayByDayForecastProps) {
  const initialDate = useMemo(() => {
    if (periodKind === "current" && projection.some((p) => p.date === todayDate)) {
      return todayDate;
    }
    if (periodKind === "past" && projection.length > 0) {
      return projection[projection.length - 1].date;
    }
    return projection[0]?.date || todayDate;
  }, [periodKind, projection, todayDate]);

  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [viewingTransaction, setViewingTransaction] = useState<PlanningTransactionItem | null>(null);

  const effectiveSelectedDate = useMemo(() => {
    if (projection.some((p) => p.date === selectedDate)) {
      return selectedDate;
    }
    return initialDate;
  }, [projection, selectedDate, initialDate]);

  const activeDay: PlanningDayProjection = useMemo(() => {
    return (
      projection.find((p) => p.date === effectiveSelectedDate) ||
      projection[0] || {
        date: effectiveSelectedDate,
        income: 0,
        expense: 0,
        total_incomes: 0,
        total_expenses: 0,
        projected_balance: 0,
        projected_balance_with_overdue: 0,
        projected_balance_without_overdue: 0,
        transactions: [],
        transactions_of_the_day: [],
        overdue_transactions_of_the_day: [],
      }
    );
  }, [projection, effectiveSelectedDate]);

  const carouselDays = useMemo(
    () =>
      projection.map((p) => ({
        date: p.date,
        total_expenses: p.total_expenses,
        total_incomes: p.total_incomes,
        projected_balance: includeOverdue
          ? p.projected_balance_with_overdue
          : p.projected_balance_without_overdue,
        hasOverdue: p.overdue_transactions_of_the_day.length > 0,
      })),
    [projection, includeOverdue],
  );

  const activeDateFormatted = useMemo(() => {
    try {
      const parsed = parseISO(activeDay.date);
      const dayFormatted = format(parsed, "dd 'de' MMMM", { locale: ptBR });
      const weekDayFormatted = format(parsed, "EEEE", { locale: ptBR });
      const capitalizedDay = dayFormatted.charAt(0).toUpperCase() + dayFormatted.slice(1);
      const capitalizedWeek = weekDayFormatted.charAt(0).toUpperCase() + weekDayFormatted.slice(1);
      return `${capitalizedWeek}, ${capitalizedDay}`;
    } catch {
      return activeDay.date;
    }
  }, [activeDay.date]);

  const isTodayActive = activeDay.date === todayDate;
  const hasTodayInProjection = projection.some((p) => p.date === todayDate);
  const displayedBalance = includeOverdue
    ? activeDay.projected_balance_with_overdue
    : activeDay.projected_balance_without_overdue;
  const dayNetVariation = (activeDay.total_incomes || 0) - (activeDay.total_expenses || 0);
  const overdueDayNet = activeDay.overdue_transactions_of_the_day.reduce((sum, tx) => sum + getCashFlowDelta(tx), 0);
  const dayMovementsCount =
    periodKind === "past" ? activeDay.overdue_transactions_of_the_day.length : activeDay.transactions_of_the_day.length;
  const hasOverdue = overdueSummary.count > 0;

  return (
    <Card variant="glass" className="flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between pb-2 pt-1 px-5 sm:px-6">
        <CardTitle className="text-section-title flex items-center gap-2 text-foreground">
          <CalendarDays className="size-5 text-primary shrink-0" />
          Previsão Dia a Dia
        </CardTitle>

        {hasTodayInProjection && !isTodayActive && (
          <Button
            type="button"
            variant="glass"
            size="xs"
            onClick={() => setSelectedDate(todayDate)}
            className="text-primary border-primary/30 bg-primary/10 hover:bg-primary/20 gap-1 rounded-full"
          >
            <RotateCcw className="size-3" />
            Hoje
          </Button>
        )}
      </CardHeader>

      <CardContent className="px-4 sm:px-6 pb-2 pt-0 space-y-4 flex-1 flex flex-col">
        {carouselDays.length === 0 ? (
          <EmptyState
            surface="transparent"
            size="sm"
            icon={<CalendarDays className="size-5 text-text-secondary" />}
            title="Sem previsão diária"
            description="Nenhuma conta selecionada para gerar previsão diária."
          />
        ) : (
          <>
            <DaySelectorCarousel
              days={carouselDays}
              selectedDate={effectiveSelectedDate}
              onSelectDate={setSelectedDate}
            />

            <GlassCard level="base" padding="default" className="space-y-4">
              {/* Cabeçalho do dia */}
              <div className="flex items-center justify-between border-b border-border/60 pb-3 gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm text-foreground font-semibold">{activeDateFormatted}</span>
                  {isTodayActive && <Badge variant="lavender">Hoje</Badge>}
                </div>

                <Badge variant="outline" className="tabular-financial shrink-0">
                  {dayMovementsCount} {dayMovementsCount === 1 ? "movimentação" : "movimentações"}
                </Badge>
              </div>

              {/* Destaque Principal: Saldo Projetado do Dia */}
              <GlassCard
                level="glass"
                padding="default"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div
                  aria-hidden="true"
                  className="absolute -right-8 -bottom-8 w-28 h-28 rounded-full pointer-events-none"
                  style={{
                    background:
                      displayedBalance >= 0
                        ? "radial-gradient(circle, color-mix(in srgb, var(--aurora-lavender) 18%, transparent) 0%, transparent 70%)"
                        : "radial-gradient(circle, color-mix(in srgb, var(--expense) 18%, transparent) 0%, transparent 70%)",
                  }}
                />

                <div className="space-y-1.5 relative z-10 min-w-0">
                  <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                    <Wallet className="size-3.5 text-primary shrink-0" />
                    {periodKind === "past"
                      ? includeOverdue && hasOverdue
                        ? "Saldo com Atrasados"
                        : "Saldo Real no Fim do Dia"
                      : "Saldo Final Previsto"}
                  </span>
                  <div
                    className={cn(
                      "text-display-kpi tabular-financial",
                      displayedBalance >= 0 ? "text-primary" : "text-expense",
                    )}
                  >
                    {formatCurrency(displayedBalance)}
                  </div>

                  {hasOverdue && (
                    <button
                      type="button"
                      onClick={onOpenOverdueDialog}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors duration-150 cursor-pointer",
                        includeOverdue
                          ? overdueSummary.netImpact < 0
                            ? "bg-expense-soft text-expense border-expense-border hover:bg-expense/20"
                            : overdueSummary.netImpact > 0
                              ? "bg-income-soft text-income border-income-border hover:bg-income/20"
                              : "bg-warning-soft text-warning border-warning-border hover:bg-warning/20"
                          : "surface-base text-text-secondary border-border hover:text-foreground",
                      )}
                    >
                      <AlertTriangle className="size-3 shrink-0" />
                      {includeOverdue ? (
                        <span className="tabular-financial">
                          Inclui {overdueSummary.count} {overdueSummary.count === 1 ? "atrasado" : "atrasados"}:{" "}
                          {formatCurrency(overdueSummary.netImpact, { showSign: true })}
                        </span>
                      ) : (
                        <span>
                          {overdueSummary.count}{" "}
                          {overdueSummary.count === 1 ? "atrasado desconsiderado" : "atrasados desconsiderados"}
                        </span>
                      )}
                    </button>
                  )}
                </div>

                {/* Variação do Dia */}
                <div className="relative z-10 flex items-center gap-2 pt-2 sm:pt-0 border-t border-border/60 sm:border-t-0 shrink-0">
                  {periodKind === "past" ? (
                    <div
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 tabular-financial border",
                        activeDay.overdue_transactions_of_the_day.length > 0
                          ? overdueDayNet >= 0
                            ? "bg-income-soft text-income border-income-border"
                            : "bg-expense-soft text-expense border-expense-border"
                          : "surface-base text-text-secondary border-border",
                      )}
                    >
                      <span>
                        {activeDay.overdue_transactions_of_the_day.length > 0
                          ? `Vencidos: ${formatCurrency(overdueDayNet, { showSign: true })}`
                          : "Sem vencidos nesta data"}
                      </span>
                    </div>
                  ) : (
                    <div
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 tabular-financial border",
                        dayNetVariation > 0
                          ? "bg-income-soft text-income border-income-border"
                          : dayNetVariation < 0
                            ? "bg-expense-soft text-expense border-expense-border"
                            : "surface-base text-text-secondary border-border",
                      )}
                    >
                      {dayNetVariation > 0 && <ArrowUpRight className="size-3.5 shrink-0" />}
                      {dayNetVariation < 0 && <ArrowDownRight className="size-3.5 shrink-0" />}
                      <span>
                        {dayNetVariation === 0
                          ? "Saldo estável no dia"
                          : formatCurrency(dayNetVariation, { showSign: true })}
                      </span>
                    </div>
                  )}
                </div>
              </GlassCard>

              {/* Fluxo Diário (atual/futuro) ou Comparativo de Saldo (passado com atrasados) */}
              {periodKind === "past" ? (
                hasOverdue && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="surface-base p-3.5 rounded-xl flex flex-col justify-between gap-1.5">
                      <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                        Saldo Real (s/ atrasados)
                      </span>
                      <span
                        className={cn(
                          "text-metric-sm tabular-financial break-words",
                          activeDay.projected_balance_without_overdue >= 0 ? "text-foreground" : "text-expense",
                        )}
                      >
                        {formatCurrency(activeDay.projected_balance_without_overdue)}
                      </span>
                    </div>

                    <div
                      className={cn(
                        "surface-base p-3.5 rounded-xl flex flex-col justify-between gap-1.5",
                        activeDay.projected_balance_with_overdue < activeDay.projected_balance_without_overdue
                          ? "border-expense-border"
                          : activeDay.projected_balance_with_overdue > activeDay.projected_balance_without_overdue
                            ? "border-income-border"
                            : "border-border",
                      )}
                    >
                      <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                        Saldo c/ Atrasados
                      </span>
                      <span
                        className={cn(
                          "text-metric-sm tabular-financial break-words",
                          activeDay.projected_balance_with_overdue >= 0 ? "text-primary" : "text-expense",
                        )}
                      >
                        {formatCurrency(activeDay.projected_balance_with_overdue)}
                      </span>
                    </div>
                  </div>
                )
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Entradas */}
                  <div className="surface-base p-3.5 rounded-xl border-income-border flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                        Entradas
                      </span>
                      <div className="size-7 rounded-lg bg-income-soft border border-income-border flex items-center justify-center text-income shrink-0">
                        <TrendingUp className="size-3.5" />
                      </div>
                    </div>
                    <span className="text-metric-sm text-income tabular-financial break-words">
                      {activeDay.total_incomes > 0
                        ? formatCurrency(activeDay.total_incomes, { showSign: true })
                        : formatCurrency(0)}
                    </span>
                  </div>

                  {/* Saídas */}
                  <div className="surface-base p-3.5 rounded-xl border-expense-border flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                        Saídas
                      </span>
                      <div className="size-7 rounded-lg bg-expense-soft border border-expense-border flex items-center justify-center text-expense shrink-0">
                        <TrendingDown className="size-3.5" />
                      </div>
                    </div>
                    <span className="text-metric-sm text-expense tabular-financial break-words">
                      {activeDay.total_expenses > 0
                        ? formatCurrency(-activeDay.total_expenses)
                        : formatCurrency(0)}
                    </span>
                  </div>
                </div>
              )}

              {/* Lançamentos do Dia Selecionado */}
              {periodKind === "past" ? (
                <div className="space-y-2 pt-1">
                  <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider block">
                    Vencidos neste dia (não pagos)
                  </span>

                  {activeDay.overdue_transactions_of_the_day.length === 0 ? (
                    <EmptyState
                      surface="transparent"
                      size="sm"
                      icon={<CalendarCheck className="size-4 text-text-secondary" />}
                      title="Nenhuma conta vencida não paga nesta data"
                      description="Todos os lançamentos previstos para este dia já foram quitados ou não existem pendências."
                    />
                  ) : (
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1 scrollbar-hide">
                      {activeDay.overdue_transactions_of_the_day.map((tx) => {
                        const isIncome =
                          getCashFlowDelta(tx) > 0 ||
                          tx.type === "income" ||
                          (tx.type === "transfer" && !!tx.parentTransactionId);
                        const isInvoice = tx.description.toLowerCase().includes("fatura") || Boolean(tx.creditCard);

                        return (
                          <button
                            key={tx.id}
                            type="button"
                            onClick={() => setViewingTransaction(tx)}
                            className="w-full text-left p-3 rounded-xl bg-expense-soft/60 border border-expense-border hover:bg-expense-soft transition-colors duration-150 flex items-center justify-between gap-3 text-xs cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={cn(
                                  "size-8 rounded-lg flex items-center justify-center shrink-0 border",
                                  isIncome
                                    ? "bg-income-soft text-income border-income-border"
                                    : isInvoice
                                      ? "bg-primary/15 text-primary border-primary/30"
                                      : "bg-expense-soft text-expense border-expense-border",
                                )}
                              >
                                {isIncome ? (
                                  <ArrowUpRight className="size-4" />
                                ) : isInvoice ? (
                                  <CreditCard className="size-4" />
                                ) : (
                                  <ArrowDownRight className="size-4" />
                                )}
                              </div>
                              <div className="flex flex-col min-w-0">
                                <span className="font-semibold text-foreground truncate">{tx.description}</span>
                                <span className="text-xs text-text-secondary truncate">
                                  {tx.account?.name || tx.creditCard?.name || "Conta"} • {tx.category?.name || "Geral"}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-col items-end shrink-0">
                              <span
                                className={cn(
                                  "font-bold tabular-financial text-sm",
                                  isIncome ? "text-income" : "text-expense",
                                )}
                              >
                                {formatCurrency(isIncome ? Number(tx.amount) : -Number(tx.amount), {
                                  showSign: isIncome,
                                })}
                              </span>
                              <span className="text-xs text-expense font-medium">Atrasado</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider block">
                    Movimentações deste dia
                  </span>

                  {activeDay.transactions_of_the_day.length === 0 ? (
                    <EmptyState
                      surface="transparent"
                      size="sm"
                      icon={<CalendarCheck className="size-4 text-text-secondary" />}
                      title="Nenhuma movimentação prevista para este dia"
                      description="Não há receitas nem despesas programadas nesta data."
                    />
                  ) : (
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1 scrollbar-hide">
                      {activeDay.transactions_of_the_day.map((tx) => {
                        const isIncome =
                          getCashFlowDelta(tx) > 0 ||
                          tx.type === "income" ||
                          (tx.type === "transfer" && !!tx.parentTransactionId);
                        const isInvoice = tx.description.toLowerCase().includes("fatura") || Boolean(tx.creditCard);

                        return (
                          <button
                            key={tx.id}
                            type="button"
                            onClick={() => setViewingTransaction(tx)}
                            className="w-full text-left p-3 rounded-xl surface-base hover:bg-surface-elevated/60 hover:border-glass-border-interactive transition-[background-color,border-color] duration-150 flex items-center justify-between gap-3 text-xs cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={cn(
                                  "size-8 rounded-lg flex items-center justify-center shrink-0 border",
                                  isIncome
                                    ? "bg-income-soft text-income border-income-border"
                                    : isInvoice
                                      ? "bg-primary/15 text-primary border-primary/30"
                                      : "bg-expense-soft text-expense border-expense-border",
                                )}
                              >
                                {isIncome ? (
                                  <ArrowUpRight className="size-4" />
                                ) : isInvoice ? (
                                  <CreditCard className="size-4" />
                                ) : (
                                  <ArrowDownRight className="size-4" />
                                )}
                              </div>
                              <div className="flex flex-col min-w-0">
                                <span className="font-semibold text-foreground truncate">{tx.description}</span>
                                <span className="text-xs text-text-secondary truncate">
                                  {tx.account?.name || tx.creditCard?.name || "Conta"} • {tx.category?.name || "Geral"}
                                </span>
                              </div>
                            </div>

                            <span
                              className={cn(
                                "font-bold tabular-financial shrink-0 text-sm",
                                isIncome ? "text-income" : "text-expense",
                              )}
                            >
                              {formatCurrency(isIncome ? Number(tx.amount) : -Number(tx.amount), {
                                showSign: isIncome,
                              })}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </GlassCard>
          </>
        )}
      </CardContent>

      <TransactionDetailsDialog
        transaction={viewingTransaction}
        open={!!viewingTransaction}
        onOpenChange={(open) => !open && setViewingTransaction(null)}
      />
    </Card>
  );
}
