import { GlassCard } from "./glass-card";
import { type AccentColorConfig, type TransactionTab } from "@/components/transaction-theme";
import { CurrencyInput } from "@/components/ui/currency-input";
import { cn } from "@/lib/utils";
import { CheckCircle2, Clock } from "lucide-react";
import React from "react";

export interface AmountCardProps {
  amount: number | undefined;
  onAmountChange: (value: number | undefined) => void;
  tab: TransactionTab;
  accent: AccentColorConfig;
  canShowStatus: boolean;
  isPaid: boolean;
  onToggleStatus: () => void;
  error?: string;
}

export const AmountCard = React.memo(function AmountCard({
  amount,
  onAmountChange,
  tab,
  accent,
  canShowStatus,
  isPaid,
  onToggleStatus,
  error,
}: AmountCardProps) {
  return (
    <GlassCard
      elevated
      data-field="amount"
      className={cn(error && "border-expense/80 ring-1 ring-expense/35")}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span
          className={cn(
            "text-xs font-semibold uppercase tracking-wider",
            error ? "text-expense" : "text-text-secondary",
          )}
        >
          Valor da transação
          <span className="text-expense ml-0.5" aria-hidden="true">
            *
          </span>
        </span>
        {canShowStatus && (
          <button
            type="button"
            aria-pressed={isPaid}
            onClick={onToggleStatus}
            className={cn(
              "shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-[color,background-color,border-color,filter] duration-180 flex items-center gap-1.5 cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/35 hover:brightness-110",
              isPaid
                ? "bg-income-soft text-income border-income-border"
                : "bg-warning-soft text-warning border-warning-border",
            )}
          >
            {isPaid ? <CheckCircle2 className="size-3.5" /> : <Clock className="size-3.5" />}
            <span>{isPaid ? (tab === "income" ? "Recebido" : "Pago") : "Pendente"}</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className="text-3xl sm:text-4xl font-bold tabular-financial transition-colors duration-300 shrink-0"
          style={{ color: accent.primary }}
        >
          R$
        </span>
        <CurrencyInput
          name="amount"
          value={amount}
          onValueChange={onAmountChange}
          hidePrefix
          aria-invalid={Boolean(error) || undefined}
          className="h-12 min-w-0 rounded-none border-0 bg-transparent p-0 text-3xl sm:text-4xl md:text-4xl font-bold tabular-financial text-foreground placeholder:text-text-muted/45 hover:bg-transparent hover:border-transparent focus-visible:ring-0 focus-visible:border-transparent aria-invalid:border-transparent aria-invalid:ring-0"
          placeholder="0,00"
          autoFocus
        />
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-expense">
          {error}
        </p>
      ) : null}
    </GlassCard>
  );
});

