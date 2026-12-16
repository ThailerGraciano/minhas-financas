"use client";

import { payFullInvoice } from "@/app/actions/credit-cards";
import { Button } from "@/components/ui/button";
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
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface Account {
  id: number;
  name: string;
  type: string;
  currentBalance: string | null;
}

interface PayInvoiceDialogProps {
  creditCardId: number;
  competencyMonth: string;
  pendingAmount: number;
  accounts: Account[];
}

export function PayInvoiceDialog({ creditCardId, competencyMonth, pendingAmount, accounts }: PayInvoiceDialogProps) {
  const [open, setOpen] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handlePay = async () => {
    if (!selectedAccountId) return;
    setIsSubmitting(true);
    const result = await payFullInvoice(creditCardId, competencyMonth, selectedAccountId);
    setIsSubmitting(false);

    if (result.success) {
      toast.success("Fatura paga com sucesso!");
      setOpen(false);
      setSelectedAccountId("");
    } else {
      toast.error(result.error || "Erro ao pagar fatura.");
    }
  };

  if (pendingAmount <= 0) {
    return (
      <Button variant="success" disabled className="w-full sm:w-auto gap-2">
        <CheckCircle2 className="size-4" />
        Fatura Paga
      </Button>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="w-full sm:w-auto">Pagar Fatura Completa</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Pagar Fatura</DialogTitle>
          <DialogDescription>
            Confirme o pagamento da fatura de {competencyMonth}. O valor de{" "}
            <strong className="text-foreground tabular-financial">{formatCurrency(pendingAmount)}</strong> será debitado
            da conta selecionada.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="account" className="text-field-label">
              Conta Bancária de Origem
            </Label>
            <Select value={selectedAccountId} onValueChange={setSelectedAccountId}>
              <SelectTrigger id="account" className="w-full">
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
          <Button
            type="button"
            onClick={handlePay}
            isLoading={isSubmitting}
            disabled={!selectedAccountId || isSubmitting}
          >
            {isSubmitting ? "Processando..." : "Confirmar Pagamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
