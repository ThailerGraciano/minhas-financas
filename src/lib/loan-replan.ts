import { formatCurrency } from "@/lib/format-currency";
import { addDays, addMonths, format, isValid, parseISO } from "date-fns";
import { z } from "zod";

export type ReplanFrequency = "monthly" | "biweekly" | "weekly";

export type ReplanDraftRow = {
  key: string;
  amountCents: number;
  date: string;
};

export type ReplanInstallmentInput = {
  amount: number;
  date: string;
};

export type ReplanLoanInput = {
  loanId: string;
  installments: ReplanInstallmentInput[];
};

export type ReplanValidationResult = {
  valid: boolean;
  targetCents: number;
  allocatedCents: number;
  remainingCents: number;
  hasEmptyAmount: boolean;
  hasInvalidDate: boolean;
  errorMessage: string | null;
};

export const MAX_REPLAN_INSTALLMENTS = 360;

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function formatCentsForDb(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function hasExactCentPrecision(amount: number): boolean {
  return Number.isFinite(amount) && Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6;
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) return false;
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return false;
  return format(parsed, "yyyy-MM-dd") === dateStr;
}

export const replanLoanSchema = z.object({
  loanId: z.string().min(1, "Contrato inválido."),
  installments: z
    .array(
      z.object({
        amount: z.number().finite("Valor inválido.").positive("Cada parcela deve ter valor maior que zero."),
        date: z.string().refine(isValidIsoDate, "Informe uma data válida."),
      }),
    )
    .min(1, "Adicione ao menos uma parcela.")
    .max(MAX_REPLAN_INSTALLMENTS, `O limite máximo é de ${MAX_REPLAN_INSTALLMENTS} parcelas.`),
});

export function calculateInstallmentCompetency(
  dateStr: string,
  closingDay: number,
  isCreditCard = false,
): string {
  if (!isValidIsoDate(dateStr)) return "";
  if (isCreditCard) return dateStr.slice(0, 7);

  const [year, month, day] = dateStr.split("-").map(Number);
  if (day > closingDay) {
    // month is 1-based; Date's month argument is 0-based, so `month` already points to next month.
    const nextMonth = new Date(year, month, 1);
    return `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}`;
  }

  return `${year}-${String(month).padStart(2, "0")}`;
}

export function getNextSuggestedDate(
  previousDateStr: string | undefined,
  frequency: ReplanFrequency = "monthly",
): string {
  if (!previousDateStr || !isValidIsoDate(previousDateStr)) {
    return format(new Date(), "yyyy-MM-dd");
  }

  const base = parseISO(previousDateStr);
  if (frequency === "biweekly") {
    return format(addDays(base, 14), "yyyy-MM-dd");
  }
  if (frequency === "weekly") {
    return format(addDays(base, 7), "yyyy-MM-dd");
  }
  return format(addMonths(base, 1), "yyyy-MM-dd");
}

export function splitCentsEqually(totalCents: number, count: number): number[] {
  const safeTotal = Math.trunc(totalCents);
  const safeCount = Math.trunc(count);
  if (safeTotal <= 0 || safeCount <= 0) {
    return [];
  }

  const base = Math.floor(safeTotal / safeCount);
  const remainder = safeTotal - base * safeCount;

  return Array.from({ length: safeCount }, (_, index) => (index < remainder ? base + 1 : base));
}

export function generateEqualSchedule(
  totalCents: number,
  count: number,
  firstDateStr: string,
  frequency: ReplanFrequency = "monthly",
): Array<{ amountCents: number; date: string }> {
  const safeTotal = Math.trunc(totalCents);
  const requestedCount = Math.trunc(count);
  if (safeTotal <= 0 || requestedCount <= 0) {
    return [];
  }

  const safeCount = Math.min(Math.max(1, requestedCount), MAX_REPLAN_INSTALLMENTS, safeTotal);
  const amounts = splitCentsEqually(safeTotal, safeCount);
  const normalizedFirstDate = isValidIsoDate(firstDateStr) ? firstDateStr : format(new Date(), "yyyy-MM-dd");
  const startDate = parseISO(normalizedFirstDate);

  return amounts.map((amountCents, index) => {
    let date: Date;
    if (frequency === "biweekly") {
      date = addDays(startDate, index * 14);
    } else if (frequency === "weekly") {
      date = addDays(startDate, index * 7);
    } else {
      date = addMonths(startDate, index);
    }

    return {
      amountCents,
      date: format(date, "yyyy-MM-dd"),
    };
  });
}

export function distributeRemainingAcrossRows(
  rows: readonly ReplanDraftRow[],
  targetCents: number,
): ReplanDraftRow[] {
  if (rows.length === 0) return [];

  const allocatedCents = rows.reduce((sum, row) => sum + row.amountCents, 0);
  const remainingCents = targetCents - allocatedCents;
  const emptyIndices = rows
    .map((row, index) => (row.amountCents === 0 ? index : -1))
    .filter((index) => index !== -1);

  if (emptyIndices.length > 0 && remainingCents >= emptyIndices.length) {
    const shares = splitCentsEqually(remainingCents, emptyIndices.length);
    const shareByIndex = new Map<number, number>();
    emptyIndices.forEach((rowIndex, idx) => {
      shareByIndex.set(rowIndex, shares[idx]);
    });

    return rows.map((row, index) => {
      const share = shareByIndex.get(index);
      return share !== undefined ? { ...row, amountCents: share } : { ...row };
    });
  }

  if (targetCents >= rows.length) {
    const shares = splitCentsEqually(targetCents, rows.length);
    return rows.map((row, index) => ({
      ...row,
      amountCents: shares[index],
    }));
  }

  return rows.map((row) => ({ ...row }));
}

export function sortReplanRowsChronologically<T extends { date: string }>(rows: readonly T[]): T[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const cmp = a.row.date.localeCompare(b.row.date);
      return cmp !== 0 ? cmp : a.index - b.index;
    })
    .map((entry) => entry.row);
}

export function areRowsChronological<T extends { date: string }>(rows: readonly T[]): boolean {
  for (let i = 1; i < rows.length; i++) {
    if (rows[i - 1].date.localeCompare(rows[i].date) > 0) {
      return false;
    }
  }
  return true;
}

export function validateReplanRows(
  rows: ReadonlyArray<{ amountCents: number; date: string }>,
  targetCents: number,
): ReplanValidationResult {
  const allocatedCents = rows.reduce((sum, row) => sum + row.amountCents, 0);
  const remainingCents = targetCents - allocatedCents;
  const hasEmptyAmount = rows.some((row) => !Number.isFinite(row.amountCents) || row.amountCents <= 0);
  const hasInvalidDate = rows.some((row) => !isValidIsoDate(row.date));

  let errorMessage: string | null = null;

  if (rows.length === 0) {
    errorMessage = "Adicione ao menos uma parcela.";
  } else if (targetCents <= 0) {
    errorMessage = "Não há valor devido pendente para replanejar.";
  } else if (hasEmptyAmount) {
    errorMessage = "Preencha um valor maior que zero em todas as linhas.";
  } else if (hasInvalidDate) {
    errorMessage = "Informe uma data válida em todas as linhas.";
  } else if (remainingCents > 0) {
    errorMessage = `Faltam ${formatCurrency(fromCents(remainingCents))} para completar o valor devido.`;
  } else if (remainingCents < 0) {
    errorMessage = `O total excede o valor devido em ${formatCurrency(fromCents(Math.abs(remainingCents)))}.`;
  }

  return {
    valid: errorMessage === null,
    targetCents,
    allocatedCents,
    remainingCents,
    hasEmptyAmount,
    hasInvalidDate,
    errorMessage,
  };
}

export function formatLoanInstallmentDescription(
  loanName: string,
  loanType: string,
  current: number,
  total: number,
  leg?: "out" | "in",
): string {
  if (loanType === "personal") {
    const legLabel = leg === "in" ? "Entrada" : "Saída";
    return `Devolução ${current}/${total} - ${loanName} (${legLabel})`;
  }
  return `Parcela ${current}/${total} - ${loanName}`;
}
