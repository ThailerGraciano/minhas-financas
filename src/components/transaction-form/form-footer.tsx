import { type RecurrenceKind } from "./types";
import { type AccentColorConfig } from "@/components/transaction-theme";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format-currency";
import { Check, Loader2, Plus } from "lucide-react";
import React from "react";

export interface FormFooterProps {
  accent: AccentColorConfig;
  kind: RecurrenceKind;
  installment: string;
  totalInstallments: string;
  amount: number | undefined;
  monthlyAmount: number;
  pending: boolean;
  onSave: (close: boolean) => void;
}

export const FormFooter = React.memo(function FormFooter({
  accent,
  kind,
  installment,
  totalInstallments,
  amount,
  monthlyAmount,
  pending,
  onSave,
}: FormFooterProps) {
  return (
    <div className="shrink-0 px-4 sm:px-6 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-border/60 bg-surface-elevated/55">
      {/* Operation summary pill */}
      <div className="surface-base mb-3.5 flex items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2 truncate text-text-secondary">
          <span
            className="size-2 rounded-full shrink-0"
            style={{
              backgroundColor: accent.primary,
              boxShadow: `0 0 6px ${accent.primary}`,
            }}
          />
          <span className="font-semibold text-foreground">{accent.name}</span>
          <span className="text-text-muted" aria-hidden="true">
            •
          </span>
          <span className="tabular-financial">
            {kind === "installment"
              ? `Parcelada (${installment}/${totalInstallments})`
              : kind === "fixed"
                ? "Fixa (Mensal)"
                : "Única"}
          </span>
        </div>
        <div
          className="shrink-0 font-semibold tabular-financial"
          style={{ color: accent.primary }}
        >
          {formatCurrency(kind === "installment" ? monthlyAmount : amount || 0)}
          {kind === "installment" ? (
            <span className="text-xs font-normal text-text-secondary">/mês</span>
          ) : null}
        </div>
      </div>

      {/* Action buttons */}
      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="glass"
          size="lg"
          disabled={pending}
          onClick={() => onSave(false)}
        >
          <Plus className="size-4" />
          Adicionar outra
        </Button>
        <Button
          type="button"
          size="lg"
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={() => onSave(true)}
          className="font-semibold hover:brightness-110"
          style={{
            backgroundColor: accent.primary,
            color: accent.foreground,
            boxShadow: `0 6px 20px -6px ${accent.glow}, inset 0 1px 0 rgba(241, 242, 247, 0.22)`,
          }}
        >
          {pending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Salvando...
            </>
          ) : (
            <>
              <Check className="size-4" />
              Finalizar
            </>
          )}
        </Button>
      </div>
    </div>
  );
});

