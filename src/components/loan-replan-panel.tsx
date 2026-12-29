"use client";

import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertCircle,
  ArrowUpDown,
  Calculator,
  Check,
  CheckCircle2,
  Eraser,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { replanLoanInstallments } from "@/app/actions/loans";
import type { LoanDetails } from "@/components/loan-details-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DatePicker } from "@/components/ui/date-picker";
import { DialogFooter } from "@/components/ui/dialog";
import { GlassCard } from "@/components/ui/glass-card";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/format-currency";
import {
  MAX_REPLAN_INSTALLMENTS,
  areRowsChronological,
  calculateInstallmentCompetency,
  distributeRemainingAcrossRows,
  fromCents,
  generateEqualSchedule,
  getNextSuggestedDate,
  isValidIsoDate,
  sortReplanRowsChronologically,
  toCents,
  validateReplanRows,
  type ReplanDraftRow,
  type ReplanFrequency,
} from "@/lib/loan-replan";
import { cn } from "@/lib/utils";

type LoanReplanPanelProps = {
  loan: LoanDetails;
  closingDay: number;
  onCancel: () => void;
  onSaved: () => void;
};

function formatCompetency(monthStr: string): string {
  if (!monthStr) return "—";
  const parts = monthStr.split("-");
  if (parts.length !== 2) return monthStr;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
  if (Number.isNaN(date.getTime())) return monthStr;
  const formatted = format(date, "MMM/yyyy", { locale: ptBR });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatDisplayDate(dateStr: string): string {
  if (!isValidIsoDate(dateStr)) return dateStr || "—";
  return format(parseISO(dateStr), "dd/MM/yyyy");
}

function isFrequency(value: string): value is ReplanFrequency {
  return value === "monthly" || value === "biweekly" || value === "weekly";
}

export function LoanReplanPanel({ loan, closingDay, onCancel, onSaved }: LoanReplanPanelProps) {
  const isCreditCard = Boolean(loan.isCreditCard);

  const { paidInstallments, pendingInstallments, targetCents } = useMemo(() => {
    const sorted = [...(loan.installmentList ?? [])].sort(
      (a, b) => (a.installmentCurrent ?? 0) - (b.installmentCurrent ?? 0) || a.date.localeCompare(b.date) || a.id - b.id,
    );
    const paid = sorted.filter((inst) => inst.status === "paid");
    const pending = sorted.filter((inst) => inst.status !== "paid");
    const totalPendingCents = pending.reduce((sum, inst) => sum + toCents(inst.amount), 0);

    return {
      paidInstallments: paid,
      pendingInstallments: pending,
      targetCents: totalPendingCents,
    };
  }, [loan.installmentList]);

  const initialFirstDate = useMemo(() => {
    const candidate = pendingInstallments[0]?.date?.slice(0, 10);
    return candidate && isValidIsoDate(candidate) ? candidate : format(new Date(), "yyyy-MM-dd");
  }, [pendingInstallments]);

  const nextKeyRef = useRef(0);
  const createRowKey = () => {
    nextKeyRef.current += 1;
    return `replan-row-${nextKeyRef.current}`;
  };

  const [rows, setRows] = useState<ReplanDraftRow[]>(() =>
    pendingInstallments.map((inst) => ({
      key: `replan-init-${inst.id}`,
      amountCents: Math.max(0, toCents(inst.amount)),
      date: inst.date ? inst.date.slice(0, 10) : initialFirstDate,
    })),
  );
  const [quickCountInput, setQuickCountInput] = useState<string>(() =>
    String(Math.max(1, pendingInstallments.length)),
  );
  const [quickFrequency, setQuickFrequency] = useState<ReplanFrequency>("monthly");
  const [quickFirstDate, setQuickFirstDate] = useState<string>(initialFirstDate);
  const [isSaving, setIsSaving] = useState(false);

  const validation = useMemo(() => validateReplanRows(rows, targetCents), [rows, targetCents]);
  const isChronological = useMemo(() => areRowsChronological(rows), [rows]);
  const totalPlannedCount = paidInstallments.length + rows.length;
  const maxQuickCount = Math.max(1, Math.min(MAX_REPLAN_INSTALLMENTS, targetCents));
  const allocationPercent =
    targetCents > 0 ? Math.min(100, Math.max(0, Math.round((validation.allocatedCents / targetCents) * 100))) : 0;

  const progressVariant =
    validation.remainingCents < 0
      ? "expense"
      : validation.remainingCents === 0 && validation.valid
        ? "income"
        : "warning";

  const hasEmptyRows = rows.some((row) => row.amountCents === 0);
  const canQuickDistribute =
    rows.length > 0 &&
    targetCents >= rows.length &&
    (validation.remainingCents !== 0 || hasEmptyRows);

  const updateRowAmount = (key: string, amountCents: number) => {
    const safeCents = Math.max(0, Math.trunc(amountCents));
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, amountCents: safeCents } : row)));
  };

  const updateRowDate = (key: string, date: string) => {
    if (!date) return;
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, date } : row)));
  };

  const handleGenerateSchedule = () => {
    const parsedCount = Math.trunc(Number(quickCountInput));
    if (!Number.isFinite(parsedCount) || parsedCount < 1) {
      toast.error("Informe uma quantidade válida de parcelas.");
      return;
    }

    const clampedCount = Math.min(parsedCount, maxQuickCount);
    if (clampedCount !== parsedCount) {
      setQuickCountInput(String(clampedCount));
      toast.info(`Quantidade ajustada para ${clampedCount} parcela(s) conforme o valor devido.`);
    }

    const schedule = generateEqualSchedule(targetCents, clampedCount, quickFirstDate, quickFrequency);
    if (schedule.length === 0) {
      toast.error("Não foi possível gerar as parcelas.");
      return;
    }

    setRows(
      schedule.map((item) => ({
        key: createRowKey(),
        amountCents: item.amountCents,
        date: item.date,
      })),
    );
  };

  const handleStartFromScratch = () => {
    const startDate = isValidIsoDate(quickFirstDate) ? quickFirstDate : format(new Date(), "yyyy-MM-dd");
    setRows([{ key: createRowKey(), amountCents: 0, date: startDate }]);
  };

  const handleDistributeRemaining = () => {
    setRows((prev) => distributeRemainingAcrossRows(prev, targetCents));
  };

  const handleSortByDate = () => {
    setRows((prev) => sortReplanRowsChronologically(prev));
  };

  const handleRestoreOriginal = () => {
    setRows(
      pendingInstallments.map((inst) => ({
        key: createRowKey(),
        amountCents: Math.max(0, toCents(inst.amount)),
        date: inst.date ? inst.date.slice(0, 10) : initialFirstDate,
      })),
    );
    setQuickCountInput(String(Math.max(1, pendingInstallments.length)));
    setQuickFirstDate(initialFirstDate);
  };

  const handleAddEmptyRow = () => {
    if (rows.length >= MAX_REPLAN_INSTALLMENTS) {
      toast.error(`O limite máximo é de ${MAX_REPLAN_INSTALLMENTS} parcelas.`);
      return;
    }
    const lastDate = rows[rows.length - 1]?.date ?? quickFirstDate;
    setRows((prev) => [
      ...prev,
      {
        key: createRowKey(),
        amountCents: 0,
        date: getNextSuggestedDate(lastDate, quickFrequency),
      },
    ]);
  };

  const handleAddRowWithRemaining = () => {
    if (validation.remainingCents <= 0) return;
    if (rows.length >= MAX_REPLAN_INSTALLMENTS) {
      toast.error(`O limite máximo é de ${MAX_REPLAN_INSTALLMENTS} parcelas.`);
      return;
    }
    const lastDate = rows[rows.length - 1]?.date ?? quickFirstDate;
    setRows((prev) => [
      ...prev,
      {
        key: createRowKey(),
        amountCents: validation.remainingCents,
        date: getNextSuggestedDate(lastDate, quickFrequency),
      },
    ]);
  };

  const handleAddRemainingToRow = (key: string) => {
    if (validation.remainingCents <= 0) return;
    setRows((prev) =>
      prev.map((row) =>
        row.key === key ? { ...row, amountCents: row.amountCents + validation.remainingCents } : row,
      ),
    );
  };

  const handleRemoveRow = (key: string) => {
    setRows((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((row) => row.key !== key);
    });
  };

  const handleSave = async () => {
    if (!validation.valid || isSaving) return;

    try {
      setIsSaving(true);
      const response = await replanLoanInstallments({
        loanId: loan.id,
        installments: rows.map((row) => ({
          amount: fromCents(row.amountCents),
          date: row.date,
        })),
      });

      if (!response.success) {
        toast.error(response.error);
        return;
      }

      toast.success(
        `Contrato replanejado com ${response.installmentsCount} ${
          response.installmentsCount === 1 ? "parcela" : "parcelas"
        }!`,
      );
      onSaved();
    } catch {
      toast.error("Erro ao salvar o replanejamento");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      {/* 1. Progresso de Alocação */}
      <GlassCard level="base" padding="sm" className="shrink-0 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-2 flex-1 min-w-[240px]">
            <div>
              <span className="text-xs text-text-secondary block">Valor devido a distribuir</span>
              <p className="text-sm sm:text-base font-semibold text-foreground tabular-financial">
                {formatCurrency(fromCents(targetCents))}
              </p>
            </div>
            <div>
              <span className="text-xs text-text-secondary block">Total distribuído</span>
              <p className="text-sm sm:text-base font-semibold text-foreground tabular-financial">
                {formatCurrency(fromCents(validation.allocatedCents))}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="text-xs text-text-secondary block">Status</span>
              {validation.remainingCents === 0 && targetCents > 0 ? (
                <p className="text-sm sm:text-base font-semibold text-income tabular-financial flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 shrink-0" />
                  100% distribuído
                </p>
              ) : validation.remainingCents > 0 ? (
                <p className="text-sm sm:text-base font-semibold text-warning tabular-financial">
                  Faltam {formatCurrency(fromCents(validation.remainingCents))}
                </p>
              ) : (
                <p className="text-sm sm:text-base font-semibold text-expense tabular-financial">
                  Excede {formatCurrency(fromCents(Math.abs(validation.remainingCents)))}
                </p>
              )}
            </div>
          </div>

          {paidInstallments.length > 0 && (
            <Badge variant="success" className="tabular-financial shrink-0">
              {paidInstallments.length} {paidInstallments.length === 1 ? "paga mantida" : "pagas mantidas"} (
              {formatCurrency(loan.totalPaid)})
            </Badge>
          )}
        </div>

        <Progress value={allocationPercent} variant={progressVariant} className="h-2" />
      </GlassCard>

      {/* 2. Barra de Opções Rápidas */}
      <GlassCard level="base" padding="sm" className="shrink-0 space-y-2.5">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="space-y-1">
            <Label htmlFor="replan-quick-count" className="text-xs text-text-secondary">
              Parcelas
            </Label>
            <Input
              id="replan-quick-count"
              type="number"
              inputSize="sm"
              min={1}
              max={maxQuickCount}
              value={quickCountInput}
              onChange={(e) => setQuickCountInput(e.target.value)}
              disabled={isSaving}
              className="w-20 tabular-financial"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="replan-quick-frequency" className="text-xs text-text-secondary">
              Frequência
            </Label>
            <Select
              value={quickFrequency}
              onValueChange={(value) => {
                if (isFrequency(value)) {
                  setQuickFrequency(value);
                }
              }}
              disabled={isSaving}
            >
              <SelectTrigger id="replan-quick-frequency" size="sm" className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="z-[120]">
                <SelectItem value="monthly">Mensal</SelectItem>
                <SelectItem value="biweekly">Quinzenal</SelectItem>
                <SelectItem value="weekly">Semanal</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="replan-quick-first-date" className="text-xs text-text-secondary">
              1ª data
            </Label>
            <DatePicker
              id="replan-quick-first-date"
              value={quickFirstDate}
              onChange={(nextDate) => {
                if (nextDate) {
                  setQuickFirstDate(nextDate);
                }
              }}
              disabled={isSaving}
              className="h-8 w-36 rounded-lg px-2.5 text-xs"
              popoverContentClassName="z-[120] p-2.5"
            />
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleGenerateSchedule}
            disabled={isSaving || targetCents <= 0}
            className="gap-1.5"
          >
            <Calculator className="size-3.5" />
            Gerar parcelas
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/50">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={handleStartFromScratch}
            disabled={isSaving}
            className="gap-1.5"
          >
            <Eraser className="size-3.5" />
            Começar do zero
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={handleDistributeRemaining}
            disabled={isSaving || !canQuickDistribute}
            className="gap-1.5"
          >
            <Sparkles className="size-3.5" />
            {hasEmptyRows && validation.remainingCents > 0 ? "Distribuir restante" : "Dividir igualmente"}
          </Button>

          {!isChronological && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleSortByDate}
              disabled={isSaving}
              className="gap-1.5"
            >
              <ArrowUpDown className="size-3.5" />
              Ordenar por data
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={handleRestoreOriginal}
            disabled={isSaving}
            className="gap-1.5"
          >
            <RotateCcw className="size-3.5" />
            Restaurar atual
          </Button>
        </div>
      </GlassCard>

      {/* 3. Tabela Interativa Inline */}
      <div className="surface-base overflow-y-auto flex-1 min-h-[200px] rounded-2xl">
        <Table>
          <TableHeader className="sticky top-0 bg-surface-elevated/95 z-10">
            <TableRow className="hover:bg-transparent">
              <TableHead>Parcela</TableHead>
              <TableHead className="w-[170px]">Valor</TableHead>
              <TableHead>{isCreditCard ? "Fatura" : "Competência"}</TableHead>
              <TableHead className="w-[170px]">Data de Pgto.</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paidInstallments.map((inst, idx) => {
              const normalizedDate = inst.date ? inst.date.slice(0, 10) : "";
              const competency = isCreditCard
                ? inst.competencyMonth
                : calculateInstallmentCompetency(normalizedDate, closingDay, false);

              return (
                <TableRow key={`paid-${inst.id}`} className="opacity-65">
                  <TableCell className="font-medium tabular-financial text-foreground">
                    {idx + 1}/{totalPlannedCount}
                  </TableCell>
                  <TableCell className="font-semibold tabular-financial text-foreground">
                    {formatCurrency(inst.amount)}
                  </TableCell>
                  <TableCell>
                    <span className="capitalize text-text-secondary">{formatCompetency(competency)}</span>
                  </TableCell>
                  <TableCell className="tabular-financial text-text-secondary">
                    {formatDisplayDate(normalizedDate)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge variant="success">Pago</Badge>
                  </TableCell>
                </TableRow>
              );
            })}

            {rows.map((row, idx) => {
              const competency = calculateInstallmentCompetency(row.date, closingDay, isCreditCard);
              const dateIsValid = isValidIsoDate(row.date);
              const amountState =
                row.amountCents <= 0 ? "error" : validation.remainingCents === 0 ? "success" : "default";

              return (
                <TableRow key={row.key}>
                  <TableCell className="font-medium tabular-financial text-foreground">
                    {paidInstallments.length + idx + 1}/{totalPlannedCount}
                  </TableCell>
                  <TableCell>
                    <CurrencyInput
                      name={`replan-amount-${row.key}`}
                      aria-label={`Valor da parcela ${paidInstallments.length + idx + 1}`}
                      value={fromCents(row.amountCents)}
                      onValueChange={(val) => updateRowAmount(row.key, Math.max(0, toCents(val)))}
                      inputSize="sm"
                      state={amountState}
                      className="w-36"
                      disabled={isSaving}
                    />
                  </TableCell>
                  <TableCell>
                    <span className="capitalize text-text-secondary">{formatCompetency(competency)}</span>
                  </TableCell>
                  <TableCell>
                    <DatePicker
                      value={row.date}
                      onChange={(nextDate) => updateRowDate(row.key, nextDate)}
                      state={dateIsValid ? "default" : "error"}
                      disabled={isSaving}
                      className="h-8 w-36 rounded-lg px-2.5 text-xs"
                      popoverContentClassName="z-[120] p-2.5"
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {validation.remainingCents > 0 && (
                        <IconButton
                          type="button"
                          aria-label="Completar esta linha com o saldo restante"
                          tooltip={`Adicionar restante (+${formatCurrency(fromCents(validation.remainingCents))})`}
                          size="xs"
                          variant="ghost"
                          className="text-income hover:bg-income-soft hover:text-income"
                          disabled={isSaving}
                          onClick={() => handleAddRemainingToRow(row.key)}
                        >
                          <Check className="size-3.5" />
                        </IconButton>
                      )}
                      <IconButton
                        type="button"
                        aria-label="Remover linha"
                        tooltip="Remover parcela"
                        size="xs"
                        variant="ghost"
                        className="text-text-secondary hover:text-expense hover:bg-expense-soft"
                        disabled={rows.length <= 1 || isSaving}
                        onClick={() => handleRemoveRow(row.key)}
                      >
                        <Trash2 className="size-3.5" />
                      </IconButton>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}

            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleAddEmptyRow}
                    disabled={isSaving || rows.length >= MAX_REPLAN_INSTALLMENTS}
                    className="gap-1.5"
                  >
                    <Plus className="size-3.5" />
                    Adicionar linha
                  </Button>

                  {validation.remainingCents > 0 && (
                    <Button
                      type="button"
                      variant="success"
                      size="sm"
                      onClick={handleAddRowWithRemaining}
                      disabled={isSaving || rows.length >= MAX_REPLAN_INSTALLMENTS}
                      className="gap-1.5 tabular-financial"
                    >
                      <Plus className="size-3.5" />
                      Adicionar linha com restante ({formatCurrency(fromCents(validation.remainingCents))})
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      {/* 4. Rodapé de Ações */}
      <DialogFooter className="shrink-0 sm:items-center sm:justify-between gap-3">
        <div className="text-xs min-w-0">
          {validation.valid ? (
            <p className="text-income flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="size-3.5 shrink-0" />
              <span>
                Pronto para salvar ({rows.length} {rows.length === 1 ? "parcela pendente" : "parcelas pendentes"}).
                {!isChronological ? " As linhas serão ordenadas por data ao salvar." : ""}
              </span>
            </p>
          ) : (
            <p
              className={cn(
                "flex items-center gap-1.5 font-medium",
                validation.remainingCents < 0 || validation.hasInvalidDate ? "text-expense" : "text-warning",
              )}
            >
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{validation.errorMessage}</span>
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="default"
            onClick={handleSave}
            isLoading={isSaving}
            disabled={!validation.valid || isSaving}
          >
            {isSaving ? "Salvando..." : "Salvar Replanejamento"}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
