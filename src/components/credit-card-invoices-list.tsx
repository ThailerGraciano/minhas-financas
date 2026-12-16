"use client";

import { ChartEmptyState } from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { MASKED_CURRENCY, formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { CreditCard } from "lucide-react";

export type InvoiceCard = {
  id: number;
  name: string;
  creditLimit: string | number;
  dueDay: number;
  closingDay: number;
  [key: string]: unknown;
};

export type Invoice = {
  card: InvoiceCard;
  invoiceTotal: number;
};

interface CreditCardInvoicesListProps {
  invoices: Invoice[];
  showBalance?: boolean;
}

export function CreditCardInvoicesList({ invoices, showBalance = true }: CreditCardInvoicesListProps) {
  const displayAmount = (value: number) => (showBalance ? formatCurrency(value) : MASKED_CURRENCY);
  const totalInvoices = invoices.reduce((acc, curr) => acc + curr.invoiceTotal, 0);

  if (invoices.length === 0) {
    return (
      <ChartEmptyState
        icon={<CreditCard className="size-5 text-text-secondary" />}
        title="Nenhuma fatura aberta"
        description="Nenhuma fatura com gastos registrados neste mês."
        className="min-h-[170px]"
      />
    );
  }

  const getInstitutionStyle = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.includes("nubank")) return "border-primary/35 bg-primary/15 text-primary";
    if (lower.includes("mercado") || lower.includes("mp")) return "border-info-border bg-info-soft text-info";
    if (lower.includes("itau") || lower.includes("itaú") || lower.includes("inter") || lower.includes("bb") || lower.includes("brasil") || lower.includes("xp")) {
      return "border-warning-border bg-warning-soft text-warning";
    }
    if (lower.includes("santander") || lower.includes("bradesco")) {
      return "border-expense-border bg-expense-soft text-expense";
    }
    if (lower.includes("c6")) return "border-border bg-surface-interactive text-foreground";
    return "border-primary/35 bg-primary/15 text-primary";
  };

  const getRemainingDaysText = (closingDay: number, dueDay: number) => {
    const today = new Date();
    const currentDay = today.getDate();

    let daysUntilClosing = closingDay - currentDay;
    if (daysUntilClosing < 0) {
      const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
      daysUntilClosing = daysInMonth - currentDay + closingDay;
    }

    let daysUntilDue = dueDay - currentDay;
    if (daysUntilDue < 0) {
      const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
      daysUntilDue = daysInMonth - currentDay + dueDay;
    }

    if (daysUntilClosing === 0) {
      return `Fecha hoje • Vence em ${daysUntilDue} dias`;
    }
    if (daysUntilClosing === 1) {
      return `Fecha amanhã • Vence em ${daysUntilDue} dias`;
    }
    return `Fecha em ${daysUntilClosing} dias • Vence em ${daysUntilDue} dias`;
  };

  return (
    <div className="space-y-4">
      <div className="surface-base flex flex-wrap items-center justify-between gap-2 rounded-xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-xs sm:text-sm font-medium text-text-secondary">Total das faturas abertas:</span>
          <span className="text-metric-sm tabular-financial text-foreground">
            {displayAmount(totalInvoices)}
          </span>
        </div>
        <Badge variant="lavender">
          {invoices.length} {invoices.length === 1 ? "cartão" : "cartões"}
        </Badge>
      </div>

      <div className="space-y-3">
        {invoices.map(({ card, invoiceTotal }) => {
          const limit = Number(card.creditLimit);
          const percentUsed = limit > 0 ? (invoiceTotal / limit) * 100 : 0;

          const progressVariant = percentUsed >= 90 ? "expense" : percentUsed >= 75 ? "warning" : "default";
          const alertText = percentUsed >= 90 ? "text-expense" : percentUsed >= 75 ? "text-warning" : "text-text-secondary";

          const logoStyle = getInstitutionStyle(card.name);
          const daysText = getRemainingDaysText(card.closingDay, card.dueDay);

          return (
            <div
              key={card.id}
              className="surface-base flex flex-col gap-3 rounded-2xl p-4 transition-[border-color,background-color] duration-150 hover:border-glass-border-interactive hover:bg-surface-elevated/75 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-xl border text-base font-bold",
                      logoStyle,
                    )}
                  >
                    {card.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold text-foreground">{card.name}</span>
                    <span className="text-xs text-text-secondary">{daysText}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end">
                  <span className="text-metric-sm tabular-financial text-foreground">
                    {displayAmount(invoiceTotal)}
                  </span>
                  <span className={cn("tabular-financial text-xs font-semibold", alertText)}>
                    {formatPercentage(percentUsed)} utilizado
                  </span>
                </div>
              </div>

              <div className="mt-1 flex flex-col gap-1.5">
                <div className="flex justify-between gap-2 px-0.5 text-xs font-medium text-text-secondary">
                  <span className="tabular-financial">
                    Disponível: {displayAmount(Math.max(0, limit - invoiceTotal))}
                  </span>
                  <span className="tabular-financial">Limite: {displayAmount(limit)}</span>
                </div>
                <Progress
                  value={Math.min(100, Math.max(0, percentUsed))}
                  variant={progressVariant}
                  className="h-1.5"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
