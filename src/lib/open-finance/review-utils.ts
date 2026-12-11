import { getTodayInBrazil } from "@/lib/date-utils";
import { format, subDays } from "date-fns";

export type ReviewDatePreset = "all" | "1d" | "3d" | "7d";
export type ReviewSortOption = "date_desc" | "date_asc" | "amount_desc" | "amount_asc" | "description_asc";
export type ReviewStatusFilter = "pending" | "ignored" | "approved";

export interface ReviewFilterableItem {
  id: string;
  reviewStatus: ReviewStatusFilter;
  launchDate: string;
  amount: string;
  rawDescription: string;
  editedDescription: string;
  connectionId: string;
  institutionName: string;
  externalAccountName: string;
  localTargetName: string | null;
  pluggyCategory: string | null;
  possibleDuplicate: unknown | null;
}

export const REVIEW_DATE_PRESETS: ReadonlyArray<{
  value: ReviewDatePreset;
  label: string;
  shortLabel: string;
}> = [
  { value: "all", label: "Todas as datas", shortLabel: "Todas" },
  { value: "1d", label: "Último dia", shortLabel: "Último dia" },
  { value: "3d", label: "Últimos 3 dias", shortLabel: "3 dias" },
  { value: "7d", label: "Últimos 7 dias", shortLabel: "7 dias" },
];

export const REVIEW_SORT_OPTIONS: ReadonlyArray<{
  value: ReviewSortOption;
  label: string;
}> = [
  { value: "date_desc", label: "Mais recentes" },
  { value: "date_asc", label: "Mais antigas" },
  { value: "amount_desc", label: "Maior valor" },
  { value: "amount_asc", label: "Menor valor" },
  { value: "description_asc", label: "Descrição (A-Z)" },
];

export function getDatePresetCutoff(preset: ReviewDatePreset, referenceDate?: Date): string | null {
  if (preset === "all") {
    return null;
  }

  const today = getTodayInBrazil(referenceDate);
  const days = preset === "1d" ? 1 : preset === "3d" ? 3 : 7;
  return format(subDays(today, days), "yyyy-MM-dd");
}

function getEffectiveDescription(
  item: ReviewFilterableItem,
  editedDescriptionMap?: Readonly<Record<string, string | undefined>>,
): string {
  return editedDescriptionMap?.[item.id] ?? item.editedDescription;
}

function compareStringsAsc(a: string, b: string): number {
  return a.localeCompare(b, "pt-BR", { sensitivity: "base" });
}

export function filterAndSortStagedTransactions<T extends ReviewFilterableItem>(
  items: readonly T[],
  options: {
    reviewStatus: ReviewStatusFilter;
    datePreset: ReviewDatePreset;
    sortBy: ReviewSortOption;
    search: string;
    connectionId?: string;
    duplicatesOnly?: boolean;
    editedDescriptionMap?: Readonly<Record<string, string | undefined>>;
    referenceDate?: Date;
  },
): T[] {
  const cutoffDate = getDatePresetCutoff(options.datePreset, options.referenceDate);
  const q = options.search.trim().toLowerCase();
  const connectionFilter = options.connectionId && options.connectionId !== "all" ? options.connectionId : null;

  const filtered = items.filter((item) => {
    if (item.reviewStatus !== options.reviewStatus) return false;
    if (connectionFilter && item.connectionId !== connectionFilter) return false;
    if (options.duplicatesOnly && item.possibleDuplicate === null) return false;
    if (cutoffDate !== null && item.launchDate < cutoffDate) return false;

    if (!q) return true;
    const effectiveDesc = getEffectiveDescription(item, options.editedDescriptionMap).toLowerCase();
    return (
      effectiveDesc.includes(q) ||
      item.rawDescription.toLowerCase().includes(q) ||
      item.institutionName.toLowerCase().includes(q) ||
      item.externalAccountName.toLowerCase().includes(q) ||
      (item.localTargetName ?? "").toLowerCase().includes(q) ||
      (item.pluggyCategory ?? "").toLowerCase().includes(q)
    );
  });

  return [...filtered].sort((a, b) => {
    const amountA = Number(a.amount);
    const amountB = Number(b.amount);
    const safeAmountA = Number.isFinite(amountA) ? amountA : 0;
    const safeAmountB = Number.isFinite(amountB) ? amountB : 0;

    switch (options.sortBy) {
      case "date_asc": {
        const dateCmp = a.launchDate.localeCompare(b.launchDate);
        if (dateCmp !== 0) return dateCmp;
        return safeAmountB - safeAmountA;
      }
      case "amount_desc": {
        if (safeAmountB !== safeAmountA) return safeAmountB - safeAmountA;
        return b.launchDate.localeCompare(a.launchDate);
      }
      case "amount_asc": {
        if (safeAmountA !== safeAmountB) return safeAmountA - safeAmountB;
        return b.launchDate.localeCompare(a.launchDate);
      }
      case "description_asc": {
        const descA = getEffectiveDescription(a, options.editedDescriptionMap);
        const descB = getEffectiveDescription(b, options.editedDescriptionMap);
        const descCmp = compareStringsAsc(descA, descB);
        if (descCmp !== 0) return descCmp;
        return b.launchDate.localeCompare(a.launchDate);
      }
      case "date_desc":
      default: {
        const dateCmp = b.launchDate.localeCompare(a.launchDate);
        if (dateCmp !== 0) return dateCmp;
        return safeAmountB - safeAmountA;
      }
    }
  });
}
