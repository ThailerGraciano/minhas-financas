"use client";

import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarRange, Loader2, Percent, PiggyBank, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { updateInstallmentDate } from "@/app/actions/loans";
import { LoanReplanPanel } from "@/components/loan-replan-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GlassCard } from "@/components/ui/glass-card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { calculateInstallmentCompetency } from "@/lib/loan-replan";

const formatCompetency = (monthStr: string) => {
  if (!monthStr) return "";
  const [year, month] = monthStr.split("-");
  const date = new Date(Number(year), Number(month) - 1, 1);
  const formatted = format(date, "MMM/yyyy", { locale: ptBR });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

type LoanInstallment = {
  id: number;
  amount: number;
  date: string;
  competencyMonth: string;
  status: string;
  installmentCurrent: number | null;
  installmentTotal: number | null;
};

export type LoanDetails = {
  id: string;
  name: string;
  type: string;
  isCreditCard?: boolean;
  totalAmount: number;
  interestRate: number;
  installments: number;
  createdAt: Date;
  totalToPay: number;
  totalPaid: number;
  remaining: number;
  progressPercent: number;
  installmentList: LoanInstallment[];
  hasPaidTransactions: boolean;
  hasInitialDisbursementPaid: boolean;
  paidInstallmentsCount: number;
  pendingInstallmentsCount: number;
  originAccount?: {
    id: number;
    name: string;
    type: string;
    currentBalance: number;
    totalOwed: number;
    finalProjectedBalance: number;
  } | null;
};

type LoanDetailsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loan: LoanDetails | null;
  closingDay: number;
  onRequestDelete?: (loan: LoanDetails) => void;
};

export function LoanDetailsDialog({
  open,
  onOpenChange,
  loan,
  closingDay,
  onRequestDelete,
}: LoanDetailsDialogProps) {
  const [isUpdating, setIsUpdating] = useState<number | null>(null);
  const [isReplanning, setIsReplanning] = useState(false);

  if (!loan) return null;

  const isCreditCard = Boolean(loan.isCreditCard);
  const canReplan = loan.pendingInstallmentsCount > 0 && loan.remaining > 0;
  const rateDecimals = Number.isInteger(loan.interestRate) ? 0 : 2;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setIsReplanning(false);
    }
    onOpenChange(nextOpen);
  };

  const handleDateChange = async (installment: LoanInstallment, newDateStr: string) => {
    if (!newDateStr) return;

    const newCompetency = calculateInstallmentCompetency(newDateStr, closingDay, isCreditCard);
    if (!newCompetency) return;

    try {
      setIsUpdating(installment.id);
      await updateInstallmentDate(installment.id, newDateStr, newCompetency);
      toast.success("Data da parcela atualizada!");
    } catch {
      toast.error("Erro ao atualizar a data");
    } finally {
      setIsUpdating(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-4xl w-[95vw] max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <DialogTitle className="truncate">{loan.name}</DialogTitle>
              <Badge variant={loan.type === "bank" ? "expense" : "warning"}>
                {loan.type === "bank" ? "Financeira" : "Pessoal"}
              </Badge>
              {isReplanning && <Badge variant="lavender">Replanejando</Badge>}
            </div>

            {!isReplanning && (
              <div className="flex items-center gap-1.5 shrink-0">
                {canReplan && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsReplanning(true)}
                    className="gap-1.5 shrink-0"
                  >
                    <CalendarRange className="size-3.5" />
                    <span>Replanejar</span>
                  </Button>
                )}
                {onRequestDelete && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => onRequestDelete(loan)}
                    className="gap-1.5 shrink-0"
                  >
                    <Trash2 className="size-3.5" />
                    <span className="hidden sm:inline">Excluir</span>
                  </Button>
                )}
              </div>
            )}
          </div>
          <DialogDescription className="text-xs">
            {isReplanning
              ? "Redistribua 100% do saldo devedor pendente em quantas parcelas, valores e datas desejar. Parcelas já pagas permanecem intactas."
              : "Detalhes do contrato, progresso de quitação e datas de vencimento das parcelas."}
          </DialogDescription>
        </DialogHeader>

        {isReplanning ? (
          <LoanReplanPanel
            key={loan.id}
            loan={loan}
            closingDay={closingDay}
            onCancel={() => setIsReplanning(false)}
            onSaved={() => setIsReplanning(false)}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 py-3.5 shrink-0 border-b border-border/60">
              <div>
                <span className="text-xs text-text-secondary block">Principal</span>
                <p className="text-sm sm:text-base font-semibold text-foreground tabular-financial">
                  {formatCurrency(loan.totalAmount)}
                </p>
              </div>
              <div>
                <span className="text-xs text-text-secondary flex items-center gap-1">
                  <Percent className="size-3" /> Juros
                </span>
                <p className="text-sm sm:text-base font-semibold text-foreground tabular-financial">
                  {formatPercentage(loan.interestRate, rateDecimals)} a.m.
                </p>
              </div>
              <div>
                <span className="text-xs text-text-secondary block">Total a Pagar</span>
                <p className="text-sm sm:text-base font-semibold text-foreground tabular-financial">
                  {formatCurrency(loan.totalToPay)}
                </p>
              </div>
              <div>
                <span className="text-xs text-text-secondary block">Já Pago</span>
                <p className="text-sm sm:text-base font-semibold text-income tabular-financial">
                  {formatCurrency(loan.totalPaid)}
                </p>
              </div>
            </div>

            {loan.type === "personal" && loan.originAccount && (
              <GlassCard
                level="base"
                padding="sm"
                className="bg-warning-soft border-warning-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm shrink-0"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="size-9 rounded-xl bg-warning/15 border border-warning-border text-warning flex items-center justify-center shrink-0">
                    <PiggyBank className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-text-secondary">Conta Credora (Origem do Dinheiro)</p>
                    <p className="font-semibold text-foreground truncate">{loan.originAccount.name}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                  <div>
                    <span className="text-text-secondary block">Saldo Atual</span>
                    <span className="font-semibold text-foreground tabular-financial">
                      {formatCurrency(loan.originAccount.currentBalance)}
                    </span>
                  </div>
                  <div className="hidden sm:block h-6 w-px bg-warning-border" />
                  <div>
                    <span className="text-text-secondary block">Devendo neste Emp.</span>
                    <span className="font-semibold text-warning tabular-financial">
                      {formatCurrency(loan.remaining)}
                    </span>
                  </div>
                  <div className="hidden sm:block h-6 w-px bg-warning-border" />
                  <div>
                    <span className="text-text-secondary block">Saldo Final da Conta</span>
                    <span className="font-semibold text-income tabular-financial">
                      {formatCurrency(loan.originAccount.finalProjectedBalance)}
                    </span>
                  </div>
                </div>
              </GlassCard>
            )}

            <div className="space-y-1.5 shrink-0 pb-3.5 border-b border-border/60">
              <div className="flex justify-between text-xs text-text-secondary">
                <span>Progresso</span>
                <span className="font-semibold text-foreground tabular-financial">
                  {formatPercentage(loan.progressPercent, 0)}
                </span>
              </div>
              <Progress
                value={Math.min(100, Math.max(0, loan.progressPercent))}
                variant={loan.progressPercent >= 100 ? "income" : "default"}
                className="h-2"
              />
              <div className="flex flex-wrap justify-between gap-2 text-xs text-text-secondary tabular-financial">
                <span>Restante: {formatCurrency(loan.remaining)}</span>
                <span>
                  {loan.installments} {loan.installments === 1 ? "parcela" : "parcelas"}
                </span>
              </div>
            </div>

            <div className="surface-base overflow-y-auto flex-1 mt-1 rounded-2xl">
              <Table>
                <TableHeader className="sticky top-0 bg-surface-elevated/95 z-10">
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Parcela</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>{isCreditCard ? "Fatura" : "Competência"}</TableHead>
                    <TableHead className="w-[180px]">Data de Pgto.</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loan.installmentList?.map((inst: LoanInstallment) => {
                    const normalizedDate = inst.date ? inst.date.slice(0, 10) : "";
                    const calculatedCompetency = isCreditCard
                      ? inst.competencyMonth
                      : calculateInstallmentCompetency(normalizedDate, closingDay, false);
                    const isPaid = inst.status === "paid";

                    return (
                      <TableRow key={inst.id} className={isPaid ? "opacity-75" : undefined}>
                        <TableCell className="font-medium tabular-financial text-foreground">
                          {inst.installmentCurrent}/{inst.installmentTotal}
                        </TableCell>
                        <TableCell className="font-semibold tabular-financial text-foreground">
                          {formatCurrency(inst.amount)}
                        </TableCell>
                        <TableCell>
                          <span className="capitalize text-text-secondary">
                            {formatCompetency(calculatedCompetency)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <DatePicker
                              value={normalizedDate}
                              onChange={(nextDate) => {
                                if (nextDate && nextDate !== normalizedDate) {
                                  handleDateChange(inst, nextDate);
                                }
                              }}
                              disabled={isUpdating === inst.id || isPaid}
                              className="h-8 w-36 rounded-lg px-2.5 text-xs"
                              popoverContentClassName="z-[120] p-2.5"
                            />
                            {isUpdating === inst.id && (
                              <Loader2 className="size-4 animate-spin text-text-secondary shrink-0" />
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          {isPaid ? <Badge variant="success">Pago</Badge> : <Badge variant="warning">Pendente</Badge>}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

