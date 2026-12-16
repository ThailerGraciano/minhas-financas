"use client";

import { createAccount, updateAccount } from "@/app/actions/accounts";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type Account = {
  id: number;
  name: string;
  type: string;
  currentBalance: string;
  targetAmount?: string | null;
};

export function AccountFormDialog({
  accountToEdit,
  trigger,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  hideTrigger,
}: {
  accountToEdit?: Account;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState("");
  const [balance, setBalance] = useState<number>(accountToEdit ? Number(accountToEdit.currentBalance) : 0);
  const [targetAmount, setTargetAmount] = useState<number>(
    accountToEdit?.targetAmount ? Number(accountToEdit.targetAmount) : 0,
  );

  const handleOpenChange = (value: boolean) => {
    if (isControlled && controlledOnOpenChange) {
      controlledOnOpenChange(value);
    } else {
      setUncontrolledOpen(value);
    }

    if (value) {
      if (accountToEdit) {
        setBalance(Number(accountToEdit.currentBalance || 0));
        setTargetAmount(accountToEdit.targetAmount ? Number(accountToEdit.targetAmount) : 0);
      } else {
        setBalance(0);
        setTargetAmount(0);
      }
      setError("");
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsPending(true);
    setError("");

    const formData = new FormData(e.currentTarget);
    const name = formData.get("name") as string;
    const type = formData.get("type") as string;
    const rawBalance = formData.get("currentBalance");
    const currentBalance =
      typeof rawBalance === "string" && rawBalance.trim() !== "" ? rawBalance : "0.00";
    const targetAmountValue = targetAmount > 0 ? targetAmount.toString() : null;

    const result = accountToEdit
      ? await updateAccount(accountToEdit.id, {
          name,
          type,
          currentBalance,
          targetAmount: targetAmountValue,
        })
      : await createAccount({
          name,
          type,
          currentBalance,
          targetAmount: targetAmountValue,
        });

    setIsPending(false);

    if (result.success) {
      toast.success(accountToEdit ? "Conta atualizada com sucesso!" : "Conta criada com sucesso!");
      handleOpenChange(false);
    } else {
      const msg = result.error || `Erro ao ${accountToEdit ? "atualizar" : "criar"} conta`;
      setError(msg);
      toast.error(msg);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {!hideTrigger && (
        <DialogTrigger asChild>
          {trigger || (
            <Button>
              <Plus className="size-4" />
              <span className="hidden md:inline">Nova Conta</span>
              <span className="md:hidden">Conta</span>
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-[425px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{accountToEdit ? "Editar Conta" : "Nova Conta"}</DialogTitle>
            <DialogDescription>
              {accountToEdit
                ? "Altere as informações da sua conta bancária."
                : "Adicione uma nova conta bancária ou carteira."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="name" className="text-field-label">
                Nome da Conta
              </Label>
              <Input
                id="name"
                name="name"
                required
                placeholder="Ex: Nubank, Itaú..."
                defaultValue={accountToEdit?.name}
                state={error ? "error" : "default"}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="type" className="text-field-label">
                Tipo
              </Label>
              <Select name="type" defaultValue={accountToEdit?.type || "checking"} required>
                <SelectTrigger id="type" className="w-full">
                  <SelectValue placeholder="Selecione o tipo..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="checking">Conta Corrente</SelectItem>
                  <SelectItem value="savings">Poupança</SelectItem>
                  <SelectItem value="wallet">Carteira (Dinheiro)</SelectItem>
                  <SelectItem value="stash">Caixinha</SelectItem>
                  <SelectItem value="food">Alimentação</SelectItem>
                  <SelectItem value="meal">Refeição</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="currentBalance" className="text-field-label">
                {accountToEdit ? "Saldo Atual" : "Saldo Atual Inicial"}
              </Label>
              <CurrencyInput
                id="currentBalance"
                name="currentBalance"
                value={balance}
                onValueChange={setBalance}
              />
            </div>
            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="targetAmount" className="text-field-label">
                  Objetivo da Conta
                </Label>
                <span className="text-helper">Opcional</span>
              </div>
              <CurrencyInput
                id="targetAmount"
                name="targetAmount"
                value={targetAmount}
                onValueChange={setTargetAmount}
              />
              <p className="text-helper">
                Defina um valor alvo para acompanhar o progresso na lista de contas.
              </p>
            </div>
            {error && <p className="text-sm text-expense">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="submit" isLoading={isPending} disabled={isPending}>
              {isPending ? "Salvando..." : "Salvar Conta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
