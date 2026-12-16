"use client";

import { prepayInvoice } from "@/app/actions/credit-cards";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DatePicker } from "@/components/ui/date-picker";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency } from "@/lib/format-currency";
import { format } from "date-fns";
import { ArrowUpCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface Account {
  id: number;
  name: string;
  type: string;
  currentBalance: string | null;
}

interface PrepayInvoiceDialogProps {
  creditCardId: number;
  competencyMonth: string;
  pendingAmount: number;
  accounts: Account[];
}

export function PrepayInvoiceDialog({
  creditCardId,
  competencyMonth,
  pendingAmount,
  accounts,
}: PrepayInvoiceDialogProps) {
  const [open, setOpen] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const amountStr = formData.get("amount") as string;
    const dateStr = formData.get("date") as string;
    const amount = Number(amountStr);

    if (!selectedAccountId || Number.isNaN(amount) || amount <= 0) {
      toast.error("Preencha um valor válido maior que zero.");
      return;
    }

    if (amount > pendingAmount) {
      toast.error(`O valor máximo para adiantamento é de ${formatCurrency(pendingAmount)}.`);
      return;
    }

    setIsSubmitting(true);
    const result = await prepayInvoice(creditCardId, competencyMonth, selectedAccountId, amount, dateStr);
    setIsSubmitting(false);

    if (result.success) {
      toast.success("Adiantamento registrado com sucesso!");
      setOpen(false);
      setSelectedAccountId("");
    } else {
      toast.error(result.error || "Erro ao adiantar fatura.");
    }
  };

  if (pendingAmount <= 0) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full sm:w-auto gap-2">
          <ArrowUpCircle className="size-4" />
          Adiantar Valor
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Adiantar Fatura</DialogTitle>
          <DialogDescription>
            Pague um valor parcial antecipado para reduzir o saldo devedor da fatura de {competencyMonth}. O saldo
            pendente atual é de{" "}
            <strong className="text-foreground tabular-financial">{formatCurrency(pendingAmount)}</strong>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="prepay-amount" className="text-field-label">
                Valor a Adiantar (R$)
              </Label>
              <CurrencyInput id="prepay-amount" name="amount" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="prepay-date" className="text-field-label">
                Data do Adiantamento
              </Label>
              <DatePicker
                id="prepay-date"
                name="date"
                defaultValue={format(new Date(), "yyyy-MM-dd")}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="prepay-account" className="text-field-label">
                Conta Bancária de Origem
              </Label>
              <Select value={selectedAccountId} onValueChange={setSelectedAccountId}>
                <SelectTrigger id="prepay-account" className="w-full">
                  <SelectValue placeholder="Selecione uma conta" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id.toString()}>
                      <span className="truncate">{acc.name}</span>
                      <span className="text-text-secondary tabular-financial">
                        ({formatCurrency(Number(acc.currentBalance))})
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" isLoading={isSubmitting} disabled={!selectedAccountId || isSubmitting}>
              {isSubmitting ? "Processando..." : "Confirmar Adiantamento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
