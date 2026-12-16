"use client";

import { AlertTriangle, CheckCircle2, History, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { deleteLoan, DeleteLoanPaidAction } from "@/app/actions/loans";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";

export type DeletableLoanInfo = {
  id: string;
  name: string;
  type: string;
  totalAmount: number;
  totalPaid: number;
  hasPaidTransactions: boolean;
  hasInitialDisbursementPaid: boolean;
  paidInstallmentsCount: number;
  pendingInstallmentsCount: number;
};

type LoanDeleteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loan: DeletableLoanInfo | null;
  onDeleted?: () => void;
};

export function LoanDeleteDialog({ open, onOpenChange, loan, onDeleted }: LoanDeleteDialogProps) {
  const [paidAction, setPaidAction] = useState<DeleteLoanPaidAction>("revert_and_delete");
  const [isDeleting, setIsDeleting] = useState(false);

  if (!loan) return null;

  const handleConfirmDelete = async () => {
    try {
      setIsDeleting(true);
      const actionToUse: DeleteLoanPaidAction = loan.hasPaidTransactions ? paidAction : "revert_and_delete";
      await deleteLoan(loan.id, actionToUse);

      toast.success(
        loan.hasPaidTransactions
          ? actionToUse === "revert_and_delete"
            ? "Empréstimo excluído e transações pagas estornadas!"
            : "Empréstimo e parcelas pendentes excluídos (transações pagas mantidas)!"
          : "Empréstimo excluído com sucesso!",
      );

      onOpenChange(false);
      onDeleted?.();
    } catch {
      toast.error("Erro ao excluir o empréstimo");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(nextOpen) => !isDeleting && onOpenChange(nextOpen)}>
      <AlertDialogContent className="sm:max-w-lg">
        <AlertDialogHeader>
          <div className="flex items-center gap-3 text-left">
            <div className="size-10 rounded-xl bg-expense-soft border border-expense-border text-expense flex items-center justify-center shrink-0">
              <AlertTriangle className="size-5" />
            </div>
            <div className="min-w-0">
              <AlertDialogTitle>Excluir empréstimo?</AlertDialogTitle>
              <AlertDialogDescription className="text-xs mt-0.5 truncate">
                Contrato: <strong className="text-foreground">{loan.name}</strong>
              </AlertDialogDescription>
            </div>
          </div>
        </AlertDialogHeader>

        <div className="space-y-4 py-1 text-sm">
          <GlassCard level="base" padding="sm" className="text-text-secondary text-xs leading-relaxed">
            {loan.pendingInstallmentsCount > 0 ? (
              <span>
                O contrato e{" "}
                <strong className="text-foreground tabular-financial">
                  {loan.pendingInstallmentsCount}{" "}
                  {loan.pendingInstallmentsCount === 1 ? "parcela não paga" : "parcelas não pagas"}
                </strong>{" "}
                serão excluídos permanentemente.
              </span>
            ) : (
              <span>O contrato deste empréstimo não possui parcelas pendentes e será removido.</span>
            )}
          </GlassCard>

          {loan.hasPaidTransactions && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  Transações já pagas encontradas
                </p>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {loan.hasInitialDisbursementPaid && (
                    <span className="px-2.5 py-1 rounded-lg bg-income-soft border border-income-border text-income font-medium tabular-financial">
                      Entrada/Liberação inicial ({formatCurrency(loan.totalAmount)})
                    </span>
                  )}
                  {loan.paidInstallmentsCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-income-soft border border-income-border text-income font-medium tabular-financial">
                      {loan.paidInstallmentsCount}{" "}
                      {loan.paidInstallmentsCount === 1 ? "parcela paga" : "parcelas pagas"} (
                      {formatCurrency(loan.totalPaid)})
                    </span>
                  )}
                </div>
              </div>

              <p className="text-xs text-text-secondary font-medium">
                O que você deseja fazer com os lançamentos já pagos?
              </p>

              <div role="radiogroup" aria-label="Ação para lançamentos já pagos" className="grid gap-2.5">
                <button
                  type="button"
                  role="radio"
                  aria-checked={paidAction === "revert_and_delete"}
                  onClick={() => setPaidAction("revert_and_delete")}
                  disabled={isDeleting}
                  className={cn(
                    "w-full text-left rounded-2xl p-3.5 border cursor-pointer transition-[background-color,border-color,box-shadow] duration-180 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 flex items-start gap-3",
                    paidAction === "revert_and_delete"
                      ? "bg-expense-soft border-expense-border ring-1 ring-expense/30"
                      : "surface-base hover:border-glass-border-interactive hover:bg-surface-elevated/60",
                  )}
                >
                  <div
                    className={cn(
                      "size-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border",
                      paidAction === "revert_and_delete"
                        ? "bg-expense/20 border-expense-border text-expense"
                        : "bg-surface-interactive border-glass-border text-text-secondary",
                    )}
                  >
                    <RotateCcw className="size-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-foreground">
                        Estornar e excluir transações pagas
                      </span>
                      {paidAction === "revert_and_delete" && (
                        <CheckCircle2 className="size-4 text-expense shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                      Reverte o impacto financeiro no saldo das contas e apaga todos os lançamentos do empréstimo.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={paidAction === "keep"}
                  onClick={() => setPaidAction("keep")}
                  disabled={isDeleting}
                  className={cn(
                    "w-full text-left rounded-2xl p-3.5 border cursor-pointer transition-[background-color,border-color,box-shadow] duration-180 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 flex items-start gap-3",
                    paidAction === "keep"
                      ? "bg-primary/12 border-glass-border-selected shadow-[var(--shadow-aurora-glow)]"
                      : "surface-base hover:border-glass-border-interactive hover:bg-surface-elevated/60",
                  )}
                >
                  <div
                    className={cn(
                      "size-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border",
                      paidAction === "keep"
                        ? "bg-primary/20 border-primary/35 text-primary"
                        : "bg-surface-interactive border-glass-border text-text-secondary",
                    )}
                  >
                    <History className="size-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-foreground">Manter transações já pagas</span>
                      {paidAction === "keep" && <CheckCircle2 className="size-4 text-primary shrink-0" />}
                    </div>
                    <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                      Preserva os lançamentos pagos no extrato e mantém o saldo atual das contas, excluindo apenas o
                      contrato e as parcelas pendentes.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={handleConfirmDelete}
            isLoading={isDeleting}
            disabled={isDeleting}
            className="gap-2"
          >
            {!isDeleting && <Trash2 className="size-4" />}
            {loan.hasPaidTransactions
              ? paidAction === "revert_and_delete"
                ? "Estornar e Excluir Tudo"
                : "Manter Pagas e Excluir Restante"
              : "Excluir Empréstimo"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

