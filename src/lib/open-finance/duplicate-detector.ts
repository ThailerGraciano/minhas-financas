import { differenceInCalendarDays, isValid, parseISO } from "date-fns";

export interface ExistingManualTransactionCandidate {
  id: number;
  type: string;
  amount: string;
  description: string;
  launchDate: string;
  dueDate: string;
  accountId: number | null;
  creditCardId: number | null;
}

export interface StagedDuplicateCheckInput {
  type: string;
  amount: string;
  launchDate: string;
  dueDate: string;
  localAccountId: number | null;
  localCreditCardId: number | null;
}

export interface PossibleDuplicateMatch {
  transactionId: number;
  description: string;
  date: string;
  amount: string;
  confidence: "high" | "medium";
}

function toCents(amount: string | number): number | null {
  const num = Number(amount);
  if (!Number.isFinite(num)) return null;
  return Math.round(Math.abs(num) * 100);
}

function isPolarityCompatible(stagedType: string, existingType: string): boolean {
  if (stagedType === "income") {
    return existingType === "income";
  }
  if (stagedType === "expense" || stagedType === "credit_card_expense") {
    return existingType === "expense" || existingType === "credit_card_expense";
  }
  return false;
}

function parseDateSafe(dateStr: string): Date | null {
  if (!dateStr) return null;
  const parsed = parseISO(dateStr);
  return isValid(parsed) ? parsed : null;
}

function getMinDateDistanceDays(
  stagedLaunch: Date,
  stagedDue: Date | null,
  existingLaunch: Date,
  existingDue: Date | null,
): number {
  let minDiff = Math.abs(differenceInCalendarDays(stagedLaunch, existingLaunch));

  if (stagedDue && existingDue) {
    const dueDiff = Math.abs(differenceInCalendarDays(stagedDue, existingDue));
    if (dueDiff < minDiff) {
      minDiff = dueDiff;
    }
  }

  return minDiff;
}

export function findPossibleDuplicate(
  staged: StagedDuplicateCheckInput,
  existingManualTxs: readonly ExistingManualTransactionCandidate[],
): PossibleDuplicateMatch | null {
  const stagedCents = toCents(staged.amount);
  if (stagedCents === null || stagedCents <= 0) {
    return null;
  }

  const stagedLaunch = parseDateSafe(staged.launchDate);
  if (!stagedLaunch) {
    return null;
  }
  const stagedDue = parseDateSafe(staged.dueDate);

  let bestMatch: {
    match: PossibleDuplicateMatch;
    minDiff: number;
    score: number;
  } | null = null;

  for (const existing of existingManualTxs) {
    if (!isPolarityCompatible(staged.type, existing.type)) {
      continue;
    }

    const existingCents = toCents(existing.amount);
    if (existingCents === null || existingCents !== stagedCents) {
      continue;
    }

    const existingLaunch = parseDateSafe(existing.launchDate);
    if (!existingLaunch) {
      continue;
    }
    const existingDue = parseDateSafe(existing.dueDate);

    const minDiff = getMinDateDistanceDays(stagedLaunch, stagedDue, existingLaunch, existingDue);

    const sameCard =
      staged.localCreditCardId !== null &&
      existing.creditCardId !== null &&
      staged.localCreditCardId === existing.creditCardId;
    const sameAccount =
      staged.localAccountId !== null &&
      existing.accountId !== null &&
      staged.localAccountId === existing.accountId;

    let confidence: "high" | "medium" | null = null;
    if ((sameCard || sameAccount) && minDiff <= 3) {
      confidence = "high";
    } else if (minDiff <= 2) {
      confidence = "medium";
    }

    if (!confidence) {
      continue;
    }

    const score = confidence === "high" ? 2 : 1;
    if (!bestMatch || score > bestMatch.score || (score === bestMatch.score && minDiff < bestMatch.minDiff)) {
      bestMatch = {
        match: {
          transactionId: existing.id,
          description: existing.description,
          date: existing.launchDate,
          amount: existing.amount,
          confidence,
        },
        minDiff,
        score,
      };
    }
  }

  return bestMatch ? bestMatch.match : null;
}
