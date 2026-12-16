"use client";

import { adjustAccountBalance } from "@/app/actions/accounts";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import { AlertTriangle, Info, SlidersHorizontal } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

type Account = {
  id: number;
  name: string;
  currentBalance: string;
};

interface AdjustBalanceDialogProps {
  account: Account;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}

export function AdjustBalanceDialog({
  account,
  trigger,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  hideTrigger,
}: AdjustBalanceDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const [realBalance, setRealBalance] = useState<number>(Number(account.currentBalance));
  const [adjustmentMode, setAdjustmentMode] = useState<"transaction" | "initial_balance">("transaction");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const handleOpenChange = (value: boolean) => {
    if (isControlled && controlledOnOpenChange) {
      controlledOnOpenChange(value);
    } else {
      setUncontrolledOpen(value);
    }

    if (value) {
      setRealBalance(Number(account.currentBalance));
      setError("");
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    startTransition(async () => {
      const createTransaction = adjustmentMode === "transaction";
      const result = await adjustAccountBalance(account.id, realBalance, createTransaction);
      if (result.success) {
        toast.success("Saldo reajustado com sucesso!");
        handleOpenChange(false);
      } else {
        const msg = result.error ?? "Erro ao ajustar saldo.";
        setError(msg);
        toast.error(msg);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {!hideTrigger && (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button variant="outline" size="sm">
              <SlidersHorizontal className="size-4" />
              Reajustar Saldo
            </Button>
          )}
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-[440px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <SlidersHorizontal className="size-5 text-primary" />
              Reajustar Saldo
            </DialogTitle>
            <DialogDescription>{account.name}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-5 py-5">
            <div className="grid gap-2">
              <Label htmlFor="realBalance" className="text-field-label">
                Saldo Real no Banco
              </Label>
              <CurrencyInput
                id="realBalance"
                name="realBalance"
                value={realBalance}
                onValueChange={setRealBalance}
                required
              />
            </div>

            <div className="grid gap-2.5">
              <Label className="text-field-label">Opção de Ajuste</Label>
              <RadioGroup
                value={adjustmentMode}
                onValueChange={(value) => {
                  if (value === "transaction" || value === "initial_balance") {
                    setAdjustmentMode(value);
                  }
                }}
                className="gap-2.5"
              >
                <label
                  htmlFor="adjust-mode-transaction"
                  className={cn(
                    "surface-base flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium cursor-pointer transition-colors",
                    adjustmentMode === "transaction"
                      ? "border-primary bg-primary/10 text-foreground"
                      : "text-text-secondary hover:text-foreground hover:border-glass-border-elevated",
                  )}
                >
                  <RadioGroupItem id="adjust-mode-transaction" value="transaction" />
                  <span>Criar transação de ajuste</span>
                </label>

                <label
                  htmlFor="adjust-mode-initial"
                  className={cn(
                    "surface-base flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium cursor-pointer transition-colors",
                    adjustmentMode === "initial_balance"
                      ? "border-primary bg-primary/10 text-foreground"
                      : "text-text-secondary hover:text-foreground hover:border-glass-border-elevated",
                  )}
                >
                  <RadioGroupItem id="adjust-mode-initial" value="initial_balance" />
                  <span>Apenas corrigir valor inicial</span>
                </label>
              </RadioGroup>
            </div>

            {adjustmentMode === "transaction" ? (
              <div className="flex items-start gap-3 rounded-xl border border-warning-border bg-warning-soft px-4 py-3 text-sm text-warning">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <p>Isso criará uma transação de ajuste automático no seu histórico para sincronizar seu saldo.</p>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-xl border border-info-border bg-info-soft px-4 py-3 text-sm text-info">
                <Info className="mt-0.5 size-4 shrink-0" />
                <p>O saldo será corrigido diretamente, sem criar nenhuma transação no histórico.</p>
              </div>
            )}

            {error && <p className="text-sm text-expense">{error}</p>}
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="submit" isLoading={isPending} disabled={isPending}>
              {isPending ? "Ajustando..." : "Confirmar Ajuste"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
