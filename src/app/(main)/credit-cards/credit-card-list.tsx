"use client";

import { deleteCreditCard } from "@/app/actions/credit-cards";
import type { LinkedTargetSummary } from "@/app/actions/open-finance";
import { ScopedOpenFinanceTrigger } from "@/components/open-finance/scoped-open-finance-modal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Progress } from "@/components/ui/progress";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CreditCard, Edit, FileText, Trash } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { CreditCardFormDialog } from "./credit-card-form-dialog";

export type CreditCardType = {
  id: number;
  name: string;
  creditLimit: string;
  closingDay: number;
  dueDay: number;
  invoice_total?: number;
  invoice_paid?: number;
  invoice_pending?: number;
  targetInvoiceMonth?: string;
};

export function CreditCardList({
  cards,
  selectedMonth,
  openFinanceByCardId,
}: {
  cards: CreditCardType[];
  selectedMonth?: string;
  openFinanceByCardId?: Record<number, LinkedTargetSummary>;
}) {
  const [cardToDelete, setCardToDelete] = useState<CreditCardType | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const handleDelete = async () => {
    if (!cardToDelete) return;
    setIsDeleting(true);
    setDeleteError("");
    const result = await deleteCreditCard(cardToDelete.id);
    setIsDeleting(false);
    if (result.success) {
      toast.success(`Cartão "${cardToDelete.name}" excluído com sucesso!`);
      setCardToDelete(null);
    } else {
      const msg = result.error || "Erro ao excluir o cartão.";
      setDeleteError(msg);
      toast.error(msg);
    }
  };

  if (cards.length === 0) {
    return (
      <EmptyState
        icon={<CreditCard className="size-5 text-text-secondary" />}
        title="Nenhum cartão cadastrado ainda"
        description="Adicione um cartão de crédito para gerenciar limites, fechamentos e faturas."
        surface="glass"
        className="mt-2"
      />
    );
  }

  return (
    <div className="grid gap-5 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 mt-4">
      {cards.map((card) => {
        const linkedOpenFinance = openFinanceByCardId?.[card.id];
        const creditLimitNum = Number(card.creditLimit || 0);
        const invoiceTotal = card.invoice_total ?? 0;
        const rawUsagePercent =
          creditLimitNum > 0 && card.invoice_total !== undefined ? (invoiceTotal / creditLimitNum) * 100 : 0;
        const clampedUsagePercent = Math.max(0, Math.min(rawUsagePercent, 100));
        const progressVariant =
          rawUsagePercent >= 90 ? "expense" : rawUsagePercent >= 75 ? "warning" : "default";

        return (
          <Card key={card.id} variant="glass" className="p-5 sm:p-6 gap-0 min-w-0">
            <div className="flex flex-row items-center justify-between gap-2 pb-4">
              <h3 className="text-section-title text-foreground truncate">{card.name}</h3>
              <div className="flex items-center gap-1.5 shrink-0">
                <IconButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Excluir cartão ${card.name}`}
                  tooltip="Excluir cartão"
                  className="text-text-secondary hover:text-expense hover:bg-expense-soft rounded-full"
                  onClick={() => {
                    setCardToDelete(card);
                    setDeleteError("");
                  }}
                >
                  <Trash className="size-4" />
                </IconButton>
                <div className="bg-primary/15 border border-primary/30 text-primary p-2.5 rounded-xl shrink-0">
                  <CreditCard className="size-5" />
                </div>
              </div>
            </div>

            <div className="flex-1 min-w-0">
              {/* Fatura como destaque principal */}
              {card.invoice_total !== undefined ? (
                <>
                  <div className="text-display-kpi tabular-financial text-foreground truncate">
                    {formatCurrency(card.invoice_total)}
                  </div>
                  <p className="text-subtitle mt-1">
                    {card.targetInvoiceMonth
                      ? `Fatura de ${format(new Date(`${card.targetInvoiceMonth}-01T00:00:00`), "MMMM", { locale: ptBR }).replace(/^\w/, (c) => c.toUpperCase())}`
                      : "Fatura Atual"}
                  </p>
                </>
              ) : (
                <>
                  <div className="text-display-kpi tabular-financial text-foreground truncate">
                    {formatCurrency(creditLimitNum)}
                  </div>
                  <p className="text-subtitle mt-1">Limite Total</p>
                </>
              )}

              {card.invoice_total !== undefined && (
                <div className="mt-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-text-secondary tabular-financial">
                    <span>Uso do limite</span>
                    <span
                      className={cn(
                        "font-semibold",
                        rawUsagePercent >= 90
                          ? "text-expense"
                          : rawUsagePercent >= 75
                            ? "text-warning"
                            : "text-foreground",
                      )}
                    >
                      {creditLimitNum > 0 ? formatPercentage(rawUsagePercent, 1) : "Sem limite"}
                    </span>
                  </div>
                  <Progress value={clampedUsagePercent} variant={progressVariant} className="h-2" />

                  <div className="flex justify-between text-sm pt-1">
                    <span className="text-text-secondary">Valor Pago:</span>
                    <span className="text-income font-medium tabular-financial">
                      {formatCurrency(card.invoice_paid || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-text-secondary">Restante a Pagar:</span>
                    <span
                      className={cn(
                        "font-medium tabular-financial",
                        (card.invoice_pending || 0) > 0 ? "text-expense" : "text-text-secondary",
                      )}
                    >
                      {formatCurrency(card.invoice_pending || 0)}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-5 pt-4 border-t border-border/60 text-sm">
                <div className="text-text-secondary tabular-financial">
                  Limite: <span className="font-medium text-foreground">{formatCurrency(creditLimitNum)}</span>
                </div>
                <div className="text-text-secondary tabular-financial">
                  Fecha dia: <span className="font-medium text-foreground">{card.closingDay}</span>
                </div>
                <div className="text-text-secondary tabular-financial">
                  Vence dia: <span className="font-medium text-foreground">{card.dueDay}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-5">
              <div className="flex gap-2.5">
                <CreditCardFormDialog initialData={card}>
                  <Button variant="outline" className="w-full flex-1" size="sm">
                    <Edit className="size-4" />
                    Editar
                  </Button>
                </CreditCardFormDialog>
                <Button variant="default" className="w-full flex-1" size="sm" asChild>
                  <Link
                    href={`/credit-cards/${card.id}${card.targetInvoiceMonth ? `?month=${card.targetInvoiceMonth}` : selectedMonth ? `?month=${selectedMonth}` : ""}`}
                  >
                    <FileText className="size-4" />
                    Faturas
                  </Link>
                </Button>
              </div>

              {linkedOpenFinance && (
                <ScopedOpenFinanceTrigger
                  targetKind="credit_card"
                  targetId={card.id}
                  targetName={card.name}
                  pendingCount={linkedOpenFinance.pendingCount}
                  institutionNames={linkedOpenFinance.institutionNames}
                  triggerVariant="card-button"
                  buttonLabel={`Importar (${linkedOpenFinance.institutionNames[0] || "Open Finance"})`}
                />
              )}
            </div>
          </Card>
        );
      })}

      <AlertDialog open={!!cardToDelete} onOpenChange={(open) => !open && setCardToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Cartão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o cartão <strong>{cardToDelete?.name}</strong>?
            </AlertDialogDescription>
            {deleteError && <p className="text-sm font-medium text-expense mt-2">{deleteError}</p>}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={isDeleting}
            >
              {isDeleting ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
