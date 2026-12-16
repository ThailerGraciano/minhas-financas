import { Field, GlassCard } from "./glass-card";
import { type RecurrenceKind, type TransactionFormErrors } from "./types";
import { type AccentColorConfig } from "@/components/transaction-theme";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectableCard } from "@/components/ui/selectable-card";
import { Switch } from "@/components/ui/switch";
import { formatCurrency } from "@/lib/format-currency";
import { Calendar, RefreshCw, Zap } from "lucide-react";
import React from "react";

export interface RecurrenceCardProps {
  accent: AccentColorConfig;
  kind: RecurrenceKind;
  onKindChange: (value: RecurrenceKind) => void;
  installment: string;
  onInstallmentChange: (value: string) => void;
  totalInstallments: string;
  onTotalInstallmentsChange: (value: string) => void;
  isTotalAmount: boolean;
  onIsTotalAmountChange: (value: boolean) => void;
  monthlyAmount: number;
  errors?: TransactionFormErrors;
}

export const RecurrenceCard = React.memo(function RecurrenceCard({
  accent,
  kind,
  onKindChange,
  installment,
  onInstallmentChange,
  totalInstallments,
  onTotalInstallmentsChange,
  isTotalAmount,
  onIsTotalAmountChange,
  monthlyAmount,
  errors,
}: RecurrenceCardProps) {
  return (
    <GlassCard className="space-y-4">
      <div>
        <Label className="text-xs font-medium text-text-secondary">
          Modalidade / Recorrência
        </Label>
        <div role="radiogroup" aria-label="Modalidade e recorrência" className="mt-2 grid grid-cols-3 gap-2">
          <SelectableCard
            icon={<Zap />}
            title="Única"
            subtitle="Sem repetição"
            selected={kind === "single"}
            onClick={() => onKindChange("single")}
            activeAccent={accent}
          />
          <SelectableCard
            icon={<RefreshCw />}
            title="Fixa"
            subtitle="Mensal · 12x"
            selected={kind === "fixed"}
            onClick={() => onKindChange("fixed")}
            activeAccent={accent}
          />
          <SelectableCard
            icon={<Calendar />}
            title="Parcelada"
            subtitle="Dividir valor"
            selected={kind === "installment"}
            onClick={() => onKindChange("installment")}
            activeAccent={accent}
          />
        </div>
      </div>

      {kind === "installment" && (
        <div className="surface-base rounded-xl p-3.5 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Parcela inicial" fieldName="installment" error={errors?.installment}>
              <Input
                type="number"
                min={1}
                value={installment}
                onChange={(e) => onInstallmentChange(e.target.value)}
                state={errors?.installment ? "error" : "default"}
                aria-invalid={Boolean(errors?.installment) || undefined}
                className="tabular-financial"
              />
            </Field>
            <Field label="Total de parcelas" fieldName="totalInstallments" error={errors?.totalInstallments}>
              <Input
                type="number"
                min={2}
                value={totalInstallments}
                onChange={(e) => onTotalInstallmentsChange(e.target.value)}
                state={errors?.totalInstallments ? "error" : "default"}
                aria-invalid={Boolean(errors?.totalInstallments) || undefined}
                className="tabular-financial"
              />
            </Field>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <Label htmlFor="installment-total-switch" className="text-xs text-text-secondary cursor-pointer">
              O valor digitado é o total da compra?
            </Label>
            <Switch
              id="installment-total-switch"
              checked={isTotalAmount}
              onCheckedChange={onIsTotalAmountChange}
              style={
                isTotalAmount
                  ? {
                      backgroundColor: accent.primary,
                      borderColor: accent.primary,
                    }
                  : undefined
              }
            />
          </div>

          <p className="text-xs text-text-secondary tabular-financial">
            Serão geradas {totalInstallments} parcelas de{" "}
            <span className="font-semibold text-foreground">{formatCurrency(monthlyAmount)}</span>{" "}
            (residual ajustado na última).
          </p>
        </div>
      )}
    </GlassCard>
  );
});

