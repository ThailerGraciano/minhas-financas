"use client";

import { adjustInvoice } from "@/app/actions/credit-cards";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { Check, Settings2, TrendingDown, TrendingUp } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

interface AdjustInvoiceDialogProps {
  creditCardId: number;
  competencyMonth: string;
  totalAmount: number;
}

export function AdjustInvoiceDialog({ creditCardId, competencyMonth, totalAmount }: AdjustInvoiceDialogProps) {
  const [open, setOpen] = useState(false);
  const [realAmount, setRealAmount] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const difference = realAmount - totalAmount;
  const absDifference = Math.abs(difference);
  const hasNoDifference = Math.abs(difference) < 0.01;
  const isIncrease = difference > 0;

  const handleRealAmountChange = useCallback((value: number) => {
    setRealAmount(value);
  }, []);

  const handleSubmit = async () => {
    if (realAmount <= 0) {
      toast.error("Informe um valor válido maior que zero.");
      return;
    }

    if (hasNoDifference) {
      setOpen(false);
      return;
    }

    setIsSubmitting(true);
    const result = await adjustInvoice(creditCardId, competencyMonth, realAmount);
    setIsSubmitting(false);

    if (result.success) {
      toast.success("Fatura ajustada com sucesso!");
      setOpen(false);
      setRealAmount(0);
    } else {
      toast.error(result.error || "Erro ao ajustar fatura.");
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    if (!newOpen) {
      setRealAmount(0);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full sm:w-auto gap-2">
          <Settings2 className="size-4" />
          Ajustar Fatura
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Ajustar Valor da Fatura</DialogTitle>
          <DialogDescription>
            Informe o valor real da fatura (conforme o app do seu banco/cartão). Se houver diferença, uma transação de
            ajuste será criada automaticamente.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="surface-base flex items-center justify-between rounded-xl px-4 py-3">
            <span className="text-sm text-text-secondary">Valor calculado atual:</span>
            <span className="font-semibold text-foreground tabular-financial">{formatCurrency(totalAmount)}</span>
          </div>

          <div className="space-y-2">
            <Label htmlFor="real-amount" className="text-field-label">
              Valor Real da Fatura (R$)
            </Label>
            <CurrencyInput
              id="real-amount"
              name="realAmount"
              value={realAmount}
              onValueChange={handleRealAmountChange}
              required
            />
          </div>

          {realAmount > 0 && (
            <div
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border px-4 py-3",
                hasNoDifference
                  ? "bg-income-soft border-income-border"
                  : isIncrease
                    ? "bg-expense-soft border-expense-border"
                    : "bg-info-soft border-info-border",
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                {hasNoDifference ? (
                  <Check className="size-4 shrink-0 text-income" />
                ) : isIncrease ? (
                  <TrendingUp className="size-4 shrink-0 text-expense" />
                ) : (
                  <TrendingDown className="size-4 shrink-0 text-info" />
                )}
                <span className="text-sm font-medium text-foreground">
                  {hasNoDifference
                    ? "Valores iguais — sem ajuste necessário"
                    : isIncrease
                      ? "Será criado um ajuste de fatura"
                      : "Será criado um adiantamento de fatura"}
                </span>
              </div>
              {!hasNoDifference && (
                <span
                  className={cn(
                    "font-bold tabular-financial shrink-0",
                    isIncrease ? "text-expense" : "text-info",
                  )}
                >
                  {isIncrease ? "+" : "-"}
                  {formatCurrency(absDifference)}
                </span>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            isLoading={isSubmitting}
            disabled={realAmount <= 0 || hasNoDifference || isSubmitting}
          >
            {isSubmitting ? "Confirmando..." : "Confirmar Ajuste"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
