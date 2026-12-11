"use client";

import {
  approveStagedTransactions,
  ignoreStagedBeforeDate,
  ignoreStagedTransactions,
  restoreStagedTransactions,
  updateStagedTransactionDraft,
  type StagedTransactionView,
  type UserCategoryItem,
  type UserSubcategoryItem,
} from "@/app/actions/open-finance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { generateInvoiceOptions } from "@/lib/competency-utils";
import {
  filterAndSortStagedTransactions,
  REVIEW_DATE_PRESETS,
  REVIEW_SORT_OPTIONS,
  type ReviewDatePreset,
  type ReviewSortOption,
  type ReviewStatusFilter,
} from "@/lib/open-finance/review-utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowRight,
  ArrowUpDown,
  Ban,
  CalendarX,
  Check,
  CheckCircle2,
  KeyRound,
  Loader2,
  PlugZap,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

type StagedTxType = "income" | "expense" | "credit_card_expense";

interface StagedDraftOverride {
  editedDescription?: string;
  suggestedCategoryId?: number | null;
  suggestedSubcategoryId?: number | null;
  type?: StagedTxType;
  invoiceMonth?: string | null;
  txStatus?: "paid" | "pending";
}

interface ResolvedStagedDraft {
  description: string;
  categoryId: number | null;
  subcategoryId: number | null;
  type: StagedTxType;
  invoiceMonth: string | null;
  txStatus: "paid" | "pending";
}

export interface OpenFinanceReviewQueueProps {
  stagedTransactions: StagedTransactionView[];
  stagedCounts: {
    pending: number;
    approved: number;
    ignored: number;
  };
  userCategories: UserCategoryItem[];
  userSubcategories: UserSubcategoryItem[];
  connections?: Array<{ id: string; institutionName: string }>;
  isConfigured: boolean;
  tablesReady: boolean;
  hasSyncableLinks: boolean;
  defaultFetchDays?: number;
  gridMode?: "hub" | "sheet";
  scopedTarget?: {
    kind: "account" | "credit_card";
    id: number;
    name: string;
  };
  externalBusy?: boolean;
  onSync: (daysBack: number) => Promise<void>;
  onAfterMutation: () => Promise<void> | void;
  onNavigateToMapping?: () => void;
  onConnectBank?: () => void;
  onManualConnect?: () => void;
}

function getDefaultCutoffDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

function formatCurrency(value: string | number | null | undefined, currencyCode: string = "BRL"): string {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: currencyCode || "BRL",
    }).format(num);
  } catch {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(num);
  }
}

function formatDateBr(dateOnly: string | null | undefined): string {
  if (!dateOnly) return "—";
  const match = dateOnly.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const parsed = new Date(dateOnly);
  if (Number.isNaN(parsed.getTime())) return dateOnly;
  return format(parsed, "dd/MM/yyyy", { locale: ptBR });
}

function formatShortDateBr(dateOnly: string | null | undefined): string {
  if (!dateOnly) return "—";
  const match = dateOnly.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}`;
  }
  const parsed = parseISO(dateOnly);
  if (Number.isNaN(parsed.getTime())) return dateOnly;
  return format(parsed, "dd/MM", { locale: ptBR });
}

function resolveStagedDraft(
  tx: StagedTransactionView,
  overrides: Record<string, StagedDraftOverride>,
): ResolvedStagedDraft {
  const patch = overrides[tx.id];
  return {
    description: patch?.editedDescription ?? tx.editedDescription,
    categoryId: patch?.suggestedCategoryId !== undefined ? patch.suggestedCategoryId : tx.suggestedCategoryId,
    subcategoryId:
      patch?.suggestedSubcategoryId !== undefined ? patch.suggestedSubcategoryId : tx.suggestedSubcategoryId,
    type: patch?.type ?? tx.type,
    invoiceMonth: patch?.invoiceMonth !== undefined ? patch.invoiceMonth : tx.invoiceMonth,
    txStatus: patch?.txStatus ?? tx.txStatus,
  };
}

export function OpenFinanceReviewQueue({
  stagedTransactions,
  stagedCounts,
  userCategories,
  userSubcategories,
  connections = [],
  isConfigured,
  tablesReady,
  hasSyncableLinks,
  defaultFetchDays = 30,
  gridMode = "hub",
  scopedTarget,
  externalBusy = false,
  onSync,
  onAfterMutation,
  onNavigateToMapping,
  onConnectBank,
  onManualConnect,
}: OpenFinanceReviewQueueProps) {
  const [fetchDaysBack, setFetchDaysBack] = useState<number>(defaultFetchDays);
  const [isSyncing, setIsSyncing] = useState(false);

  const [reviewStatusFilter, setReviewStatusFilter] = useState<ReviewStatusFilter>("pending");
  const [datePreset, setDatePreset] = useState<ReviewDatePreset>("all");
  const [sortBy, setSortBy] = useState<ReviewSortOption>("date_desc");
  const [reviewSearch, setReviewSearch] = useState("");
  const [reviewConnectionFilter, setReviewConnectionFilter] = useState<string>("all");
  const [reviewDuplicatesOnly, setReviewDuplicatesOnly] = useState(false);

  const [selectedStagedIds, setSelectedStagedIds] = useState<string[]>([]);
  const [draftOverrides, setDraftOverrides] = useState<Record<string, StagedDraftOverride>>({});
  const [savingDraftId, setSavingDraftId] = useState<string | null>(null);
  const [isApprovingBatch, setIsApprovingBatch] = useState(false);
  const [approvingSingleId, setApprovingSingleId] = useState<string | null>(null);
  const [isIgnoringBatch, setIsIgnoringBatch] = useState(false);
  const [bulkCategoryValue, setBulkCategoryValue] = useState<string>("none");

  // Cutoff ignore dialog state
  const [cutoffDialogOpen, setCutoffDialogOpen] = useState(false);
  const [cutoffDate, setCutoffDate] = useState<string>(getDefaultCutoffDate);
  const [cutoffConnectionId, setCutoffConnectionId] = useState<string>("all");
  const [isIgnoringBeforeDate, setIsIgnoringBeforeDate] = useState(false);

  const isBusy =
    externalBusy ||
    isSyncing ||
    isApprovingBatch ||
    approvingSingleId !== null ||
    isIgnoringBatch ||
    isIgnoringBeforeDate;

  const categoriesByType = useMemo(() => {
    const expense: UserCategoryItem[] = [];
    const income: UserCategoryItem[] = [];
    for (const cat of userCategories) {
      if (cat.type === "income") income.push(cat);
      else expense.push(cat);
    }
    return { expense, income };
  }, [userCategories]);

  const subcategoriesByCategoryId = useMemo(() => {
    const map = new Map<number, UserSubcategoryItem[]>();
    for (const sub of userSubcategories) {
      const list = map.get(sub.categoryId);
      if (list) list.push(sub);
      else map.set(sub.categoryId, [sub]);
    }
    return map;
  }, [userSubcategories]);

  const editedDescriptionMap = useMemo(() => {
    const map: Record<string, string | undefined> = {};
    for (const [id, patch] of Object.entries(draftOverrides)) {
      if (patch.editedDescription !== undefined) {
        map[id] = patch.editedDescription;
      }
    }
    return map;
  }, [draftOverrides]);

  const filteredStaged = useMemo(() => {
    return filterAndSortStagedTransactions(stagedTransactions, {
      reviewStatus: reviewStatusFilter,
      datePreset,
      sortBy,
      search: reviewSearch,
      connectionId: scopedTarget ? "all" : reviewConnectionFilter,
      duplicatesOnly: reviewDuplicatesOnly,
      editedDescriptionMap,
    });
  }, [
    stagedTransactions,
    reviewStatusFilter,
    datePreset,
    sortBy,
    reviewSearch,
    scopedTarget,
    reviewConnectionFilter,
    reviewDuplicatesOnly,
    editedDescriptionMap,
  ]);

  const selectableFilteredIds = useMemo(
    () => filteredStaged.filter((tx) => tx.reviewStatus !== "approved").map((tx) => tx.id),
    [filteredStaged],
  );

  const validSelectedIds = useMemo(() => {
    const visibleSet = new Set(selectableFilteredIds);
    return selectedStagedIds.filter((id) => visibleSet.has(id));
  }, [selectableFilteredIds, selectedStagedIds]);

  const allVisibleSelected =
    selectableFilteredIds.length > 0 && validSelectedIds.length === selectableFilteredIds.length;

  const selectedStagedRows = useMemo(() => {
    const selectedSet = new Set(validSelectedIds);
    return filteredStaged.filter((tx) => selectedSet.has(tx.id));
  }, [filteredStaged, validSelectedIds]);

  const cutoffMatchingItems = useMemo(() => {
    if (!cutoffDate) return [];
    return stagedTransactions.filter((tx) => {
      if (tx.reviewStatus !== "pending") return false;
      if (!scopedTarget && cutoffConnectionId !== "all" && tx.connectionId !== cutoffConnectionId) return false;
      return tx.launchDate < cutoffDate;
    });
  }, [stagedTransactions, cutoffDate, scopedTarget, cutoffConnectionId]);

  const handleSyncClick = async () => {
    setIsSyncing(true);
    try {
      await onSync(fetchDaysBack);
    } finally {
      setIsSyncing(false);
    }
  };

  const patchStagedDraft = (id: string, patch: StagedDraftOverride) => {
    setDraftOverrides((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        ...patch,
      },
    }));
  };

  const persistStagedDraft = async (
    id: string,
    payload: {
      editedDescription?: string;
      suggestedCategoryId?: number | null;
      suggestedSubcategoryId?: number | null;
      type?: StagedTxType;
      invoiceMonth?: string | null;
      txStatus?: "paid" | "pending";
    },
  ) => {
    setSavingDraftId(id);
    try {
      const res = await updateStagedTransactionDraft({ id, ...payload });
      if (!res.success) {
        toast.error(res.error);
      }
    } finally {
      setSavingDraftId((curr) => (curr === id ? null : curr));
    }
  };

  const handleDescriptionBlur = (tx: StagedTransactionView) => {
    const draft = resolveStagedDraft(tx, draftOverrides);
    const trimmed = draft.description.trim();
    if (!trimmed) {
      patchStagedDraft(tx.id, { editedDescription: tx.editedDescription });
      toast.error("A descrição não pode ficar vazia.");
      return;
    }
    if (trimmed !== draft.description) {
      patchStagedDraft(tx.id, { editedDescription: trimmed });
    }
    if (trimmed !== tx.editedDescription) {
      void persistStagedDraft(tx.id, { editedDescription: trimmed });
    }
  };

  const handleCategoryChange = (tx: StagedTransactionView, value: string) => {
    const newCategoryId = value === "none" ? null : Number.parseInt(value, 10);
    patchStagedDraft(tx.id, {
      suggestedCategoryId: newCategoryId,
      suggestedSubcategoryId: null,
    });
    void persistStagedDraft(tx.id, {
      suggestedCategoryId: newCategoryId,
      suggestedSubcategoryId: null,
    });
  };

  const handleSubcategoryChange = (tx: StagedTransactionView, value: string) => {
    const newSubId = value === "none" ? null : Number.parseInt(value, 10);
    patchStagedDraft(tx.id, { suggestedSubcategoryId: newSubId });
    void persistStagedDraft(tx.id, { suggestedSubcategoryId: newSubId });
  };

  const handleTypeChange = (tx: StagedTransactionView, nextType: StagedTxType) => {
    const draft = resolveStagedDraft(tx, draftOverrides);
    const expectedPolarity = nextType === "income" ? "income" : "expense";
    const currentCat = draft.categoryId !== null ? userCategories.find((c) => c.id === draft.categoryId) : undefined;
    const categoryStillValid = currentCat && currentCat.type === expectedPolarity;
    const nextCatId = categoryStillValid ? draft.categoryId : null;
    const nextSubId = categoryStillValid ? draft.subcategoryId : null;

    patchStagedDraft(tx.id, {
      type: nextType,
      suggestedCategoryId: nextCatId,
      suggestedSubcategoryId: nextSubId,
    });
    void persistStagedDraft(tx.id, {
      type: nextType,
      suggestedCategoryId: nextCatId,
      suggestedSubcategoryId: nextSubId,
    });
  };

  const handleInvoiceMonthChange = (tx: StagedTransactionView, nextInvoiceMonth: string) => {
    patchStagedDraft(tx.id, { invoiceMonth: nextInvoiceMonth });
    void persistStagedDraft(tx.id, { invoiceMonth: nextInvoiceMonth });
  };

  const handleTxStatusToggle = (tx: StagedTransactionView, nextStatus: "paid" | "pending") => {
    patchStagedDraft(tx.id, { txStatus: nextStatus });
    void persistStagedDraft(tx.id, { txStatus: nextStatus });
  };

  const validateAndBuildApprovalItem = (
    tx: StagedTransactionView,
  ):
    | {
        ok: true;
        item: {
          id: string;
          description: string;
          categoryId: number;
          subcategoryId: number | null;
          type: StagedTxType;
          invoiceMonth: string | null;
          txStatus: "paid" | "pending";
        };
      }
    | { ok: false; message: string } => {
    const draft = resolveStagedDraft(tx, draftOverrides);
    const trimmedDesc = draft.description.trim();
    if (!trimmedDesc) {
      return { ok: false, message: "Preencha a descrição antes de aprovar." };
    }

    if (draft.type === "credit_card_expense" && tx.localCreditCardId === null) {
      return {
        ok: false,
        message: `Aponte "${tx.externalAccountName}" para um cartão local seu antes de aprovar "${trimmedDesc}".`,
      };
    }

    if (draft.type !== "credit_card_expense" && tx.localAccountId === null) {
      return {
        ok: false,
        message: `Aponte "${tx.externalAccountName}" para uma conta bancária sua antes de aprovar "${trimmedDesc}".`,
      };
    }

    if (draft.categoryId === null) {
      return {
        ok: false,
        message: `Escolha uma categoria para "${trimmedDesc}" antes de aprovar.`,
      };
    }

    return {
      ok: true,
      item: {
        id: tx.id,
        description: trimmedDesc,
        categoryId: draft.categoryId,
        subcategoryId: draft.subcategoryId,
        type: draft.type,
        invoiceMonth: draft.type === "credit_card_expense" ? draft.invoiceMonth : null,
        txStatus: draft.txStatus,
      },
    };
  };

  const handleApproveSingle = async (tx: StagedTransactionView) => {
    const built = validateAndBuildApprovalItem(tx);
    if (!built.ok) {
      toast.error(built.message);
      return;
    }

    setApprovingSingleId(tx.id);
    try {
      const res = await approveStagedTransactions([built.item]);
      if (!res.success) {
        toast.error(res.error);
        return;
      }

      toast.success(`"${built.item.description}" importado como lançamento!`);
      setSelectedStagedIds((prev) => prev.filter((id) => id !== tx.id));
      setDraftOverrides((prev) => {
        const next = { ...prev };
        delete next[tx.id];
        return next;
      });
      await onAfterMutation();
    } finally {
      setApprovingSingleId(null);
    }
  };

  const handleApproveSelected = async () => {
    const pendingSelected = selectedStagedRows.filter((tx) => tx.reviewStatus === "pending");
    if (pendingSelected.length === 0) {
      toast.error("Selecione lançamentos pendentes para aprovar.");
      return;
    }

    const payload: Array<{
      id: string;
      description: string;
      categoryId: number;
      subcategoryId: number | null;
      type: StagedTxType;
      invoiceMonth: string | null;
      txStatus: "paid" | "pending";
    }> = [];

    for (const tx of pendingSelected) {
      const built = validateAndBuildApprovalItem(tx);
      if (!built.ok) {
        toast.error(built.message);
        return;
      }
      payload.push(built.item);
    }

    setIsApprovingBatch(true);
    try {
      const res = await approveStagedTransactions(payload);
      if (!res.success) {
        toast.error(res.error);
        return;
      }

      toast.success(
        `${res.approvedCount} ${res.approvedCount === 1 ? "lançamento importado" : "lançamentos importados"} com sucesso!${
          res.skippedAlreadyExistsCount > 0
            ? ` (${res.skippedAlreadyExistsCount} já existiam no histórico)`
            : ""
        }`,
      );
      const processedSet = new Set(payload.map((i) => i.id));
      setSelectedStagedIds((prev) => prev.filter((id) => !processedSet.has(id)));
      setDraftOverrides((prev) => {
        const next = { ...prev };
        for (const id of processedSet) {
          delete next[id];
        }
        return next;
      });
      await onAfterMutation();
    } finally {
      setIsApprovingBatch(false);
    }
  };

  const handleIgnoreIds = async (ids: string[]) => {
    if (ids.length === 0) return;
    setIsIgnoringBatch(true);
    try {
      const res = await ignoreStagedTransactions(ids);
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.count === 1 ? "Lançamento marcado como ignorado." : `${res.count} lançamentos marcados como ignorados.`,
      );
      const ignoredSet = new Set(ids);
      setSelectedStagedIds((prev) => prev.filter((id) => !ignoredSet.has(id)));
      await onAfterMutation();
    } finally {
      setIsIgnoringBatch(false);
    }
  };

  const handleRestoreIds = async (ids: string[]) => {
    if (ids.length === 0) return;
    setIsIgnoringBatch(true);
    try {
      const res = await restoreStagedTransactions(ids);
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success(
        res.count === 1 ? "Lançamento restaurado para Pendentes." : `${res.count} lançamentos restaurados para Pendentes.`,
      );
      const restoredSet = new Set(ids);
      setSelectedStagedIds((prev) => prev.filter((id) => !restoredSet.has(id)));
      await onAfterMutation();
    } finally {
      setIsIgnoringBatch(false);
    }
  };

  const handleConfirmIgnoreBeforeDate = async () => {
    if (!cutoffDate) {
      toast.error("Escolha uma data de corte.");
      return;
    }

    setIsIgnoringBeforeDate(true);
    try {
      const res = scopedTarget
        ? await ignoreStagedTransactions(cutoffMatchingItems.map((i) => i.id))
        : await ignoreStagedBeforeDate({
            cutoffDate,
            connectionId: cutoffConnectionId === "all" ? undefined : cutoffConnectionId,
          });

      if (!res.success) {
        toast.error(res.error);
        return;
      }

      toast.success(
        res.count === 0
          ? "Nenhum lançamento pendente encontrado antes dessa data."
          : `${res.count} lançamentos anteriores a ${formatDateBr(cutoffDate)} foram ignorados!`,
      );
      setCutoffDialogOpen(false);
      setSelectedStagedIds([]);
      await onAfterMutation();
    } finally {
      setIsIgnoringBeforeDate(false);
    }
  };

  const handleApplyBulkCategory = async () => {
    if (bulkCategoryValue === "none") return;
    const catId = Number.parseInt(bulkCategoryValue, 10);
    const targetCategory = userCategories.find((c) => c.id === catId);
    if (!targetCategory) return;

    const pendingSelected = selectedStagedRows.filter((tx) => tx.reviewStatus === "pending");
    let appliedCount = 0;

    for (const tx of pendingSelected) {
      const draft = resolveStagedDraft(tx, draftOverrides);
      const polarity = draft.type === "income" ? "income" : "expense";
      if (targetCategory.type !== polarity) continue;

      patchStagedDraft(tx.id, {
        suggestedCategoryId: catId,
        suggestedSubcategoryId: null,
      });
      appliedCount += 1;
    }

    if (appliedCount === 0) {
      toast.warning("Nenhum dos itens selecionados corresponde ao tipo (Despesa/Receita) dessa categoria.");
      return;
    }

    await Promise.all(
      pendingSelected
        .filter((tx) => {
          const draft = resolveStagedDraft(tx, draftOverrides);
          const polarity = draft.type === "income" ? "income" : "expense";
          return targetCategory.type === polarity;
        })
        .map((tx) =>
          updateStagedTransactionDraft({
            id: tx.id,
            suggestedCategoryId: catId,
            suggestedSubcategoryId: null,
          }),
        ),
    );

    toast.success(`Categoria "${targetCategory.name}" aplicada em ${appliedCount} lançamento(s).`);
    setBulkCategoryValue("none");
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(selectableFilteredIds);
      setSelectedStagedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const next = new Set(selectedStagedIds);
      for (const id of selectableFilteredIds) {
        next.add(id);
      }
      setSelectedStagedIds(Array.from(next));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedStagedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const gridClass =
    gridMode === "sheet" ? "grid grid-cols-1 md:grid-cols-2 gap-3" : "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3";

  return (
    <div className="space-y-4">
      {/* Toolbar: Fetch + Date Cut + Status Sub-tabs + Quick Date Presets + Sort */}
      <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-28">
              <Select
                value={String(fetchDaysBack)}
                onValueChange={(v) => setFetchDaysBack(Number.parseInt(v, 10))}
                disabled={isBusy}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 dia</SelectItem>
                  <SelectItem value="3">3 dias</SelectItem>
                  <SelectItem value="7">7 dias</SelectItem>
                  <SelectItem value="15">15 dias</SelectItem>
                  <SelectItem value="30">30 dias</SelectItem>
                  <SelectItem value="60">60 dias</SelectItem>
                  <SelectItem value="90">90 dias</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              onClick={() => void handleSyncClick()}
              disabled={!isConfigured || !tablesReady || !hasSyncableLinks || isBusy}
              className="bg-primary hover:bg-primary/90 text-white rounded-xl h-9 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {isSyncing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
              Buscar da Pluggy
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => setCutoffDialogOpen(true)}
              disabled={!tablesReady || stagedCounts.pending === 0 || isBusy}
              className="rounded-xl h-9 text-xs sm:text-sm border-white/10 bg-white/[0.03] hover:bg-white/[0.08]"
            >
              <CalendarX className="w-4 h-4 mr-1.5 text-amber-400" />
              Ignorar anteriores...
            </Button>
          </div>

          {/* Status sub-tabs */}
          <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-black/30 p-1 border border-white/[0.06] w-full xl:w-auto">
            {(
              [
                { key: "pending", label: "Pendentes", count: stagedCounts.pending },
                { key: "ignored", label: "Ignorados", count: stagedCounts.ignored },
                { key: "approved", label: "Aprovados", count: stagedCounts.approved },
              ] as const
            ).map((item) => {
              const active = reviewStatusFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setReviewStatusFilter(item.key);
                    setSelectedStagedIds([]);
                  }}
                  className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-xl text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    active
                      ? "bg-primary text-white shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`text-[10px] px-1.5 rounded-full ${
                      active ? "bg-white/20 text-white" : "bg-white/10 text-muted-foreground"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Date Quick Filter Pills + Sort + Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-1 border-t border-white/[0.06]">
          <div className="flex overflow-x-auto gap-1.5 pb-1 lg:pb-0 no-scrollbar [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            {REVIEW_DATE_PRESETS.map((preset) => {
              const active = datePreset === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setDatePreset(preset.value);
                    setSelectedStagedIds([]);
                  }}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? "bg-primary/20 text-primary border-primary/50"
                      : "bg-black/30 text-muted-foreground border-white/10 hover:text-foreground hover:bg-white/5"
                  }`}
                >
                  <span className="sm:hidden">{preset.shortLabel}</span>
                  <span className="hidden sm:inline">{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 lg:max-w-2xl lg:justify-end">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                placeholder="Buscar descrição, banco, categoria..."
                value={reviewSearch}
                onChange={(e) => setReviewSearch(e.target.value)}
                className="pl-8 h-9 text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 sm:w-44">
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as ReviewSortOption)}>
                  <SelectTrigger className="h-9 text-xs gap-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REVIEW_SORT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {!scopedTarget && connections.length > 1 && (
                <div className="w-40">
                  <Select value={reviewConnectionFilter} onValueChange={setReviewConnectionFilter}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Instituição" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas instituições</SelectItem>
                      {connections.map((conn) => (
                        <SelectItem key={conn.id} value={conn.id}>
                          {conn.institutionName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <label className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/25 px-2.5 h-9 text-xs text-muted-foreground cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={reviewDuplicatesOnly}
                  onChange={(e) => setReviewDuplicatesOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/30 bg-black/50 accent-amber-500 cursor-pointer"
                />
                <span>Duplicatas</span>
              </label>
            </div>
          </div>
        </div>
      </Card>

      {/* Bulk Selection & Actions Bar */}
      {filteredStaged.length > 0 && reviewStatusFilter !== "approved" && (
        <Card className="bg-card/80 backdrop-blur-xl border border-white/[0.08] rounded-2xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                className="h-4 w-4 rounded border-white/30 bg-black/50 accent-primary cursor-pointer"
              />
              <span>Selecionar todos ({selectableFilteredIds.length})</span>
            </label>

            {validSelectedIds.length > 0 && (
              <Badge className="bg-primary/20 text-primary border-primary/30 text-xs">
                {validSelectedIds.length} selecionado{validSelectedIds.length === 1 ? "" : "s"}
              </Badge>
            )}
          </div>

          {validSelectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {reviewStatusFilter === "pending" && (
                <>
                  <div className="flex items-center gap-1.5">
                    <Select value={bulkCategoryValue} onValueChange={setBulkCategoryValue}>
                      <SelectTrigger className="h-8 w-44 text-xs">
                        <SelectValue placeholder="Categorizar lote..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Aplicar categoria...</SelectItem>
                        {userCategories.map((cat) => (
                          <SelectItem key={cat.id} value={String(cat.id)}>
                            {cat.name} ({cat.type === "income" ? "Rec." : "Desp."})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {bulkCategoryValue !== "none" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleApplyBulkCategory()}
                        className="h-8 text-xs border-white/15"
                      >
                        Aplicar
                      </Button>
                    )}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleApproveSelected()}
                    disabled={isBusy}
                    className="h-8 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    {isApprovingBatch ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    Aprovar ({validSelectedIds.length})
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleIgnoreIds(validSelectedIds)}
                    disabled={isBusy}
                    className="h-8 rounded-xl text-xs border-white/15 hover:bg-white/10 cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5 mr-1.5 text-amber-400" />
                    Ignorar
                  </Button>
                </>
              )}

              {reviewStatusFilter === "ignored" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleRestoreIds(validSelectedIds)}
                  disabled={isBusy}
                  className="h-8 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                  Restaurar para Pendentes ({validSelectedIds.length})
                </Button>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Empty / Setup States */}
      {!tablesReady ? (
        <Card className="bg-card/60 border border-dashed border-white/10 rounded-3xl p-8 text-center text-xs text-muted-foreground">
          Atualize as tabelas do Open Finance em <strong>/import</strong> para habilitar a fila de revisão.
        </Card>
      ) : !hasSyncableLinks && !scopedTarget ? (
        <Card className="bg-card/60 backdrop-blur-xl border border-dashed border-white/15 rounded-3xl p-8 sm:p-12 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 border border-primary/30 text-primary">
            <PlugZap className="h-7 w-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="text-lg font-semibold text-foreground">Nenhuma instituição conectada</h2>
            <p className="text-sm text-muted-foreground">
              Conecte sua conta bancária ou cartão via <strong>Conectar Banco</strong> (ou{" "}
              <strong>Vincular Item ID</strong>). As transações virão para esta grade para você aprovar antes de entrar no
              orçamento.
            </p>
          </div>
          {(onConnectBank || onManualConnect) && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {onConnectBank && (
                <Button
                  type="button"
                  onClick={onConnectBank}
                  disabled={!isConfigured || isBusy}
                  className="bg-primary hover:bg-primary/90 text-white rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Conectar Primeiro Banco
                </Button>
              )}
              {onManualConnect && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onManualConnect}
                  disabled={!isConfigured || isBusy}
                  className="rounded-xl border-white/10"
                >
                  <KeyRound className="w-4 h-4 mr-2" />
                  Vincular Item ID
                </Button>
              )}
            </div>
          )}
        </Card>
      ) : filteredStaged.length === 0 ? (
        <Card className="bg-card/60 border border-dashed border-white/10 rounded-3xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-foreground">
            {reviewStatusFilter === "pending"
              ? datePreset === "all"
                ? "Nenhum lançamento pendente na fila"
                : "Nenhum lançamento pendente neste período"
              : reviewStatusFilter === "ignored"
                ? "Nenhum lançamento ignorado"
                : "Nenhum lançamento aprovado nesta visualização"}
          </p>
          <p className="text-xs text-muted-foreground">
            {datePreset !== "all"
              ? 'Tente mudar o filtro de data para "Todas" ou clique em "Buscar da Pluggy" acima.'
              : reviewStatusFilter === "pending"
                ? 'Clique em "Buscar da Pluggy" acima para verificar novos lançamentos do banco.'
                : "Ajuste os filtros ou alterne entre Pendentes / Ignorados / Aprovados."}
          </p>
        </Card>
      ) : (
        /* Mobile-First Responsive Grid */
        <div className={gridClass}>
          {filteredStaged.map((tx) => {
            const draft = resolveStagedDraft(tx, draftOverrides);
            const isSelected = validSelectedIds.includes(tx.id);
            const isCredit = draft.type === "credit_card_expense";
            const isIncome = draft.type === "income";
            const targetMapped = isCredit ? tx.localCreditCardId !== null : tx.localAccountId !== null;
            const availableCategories = isIncome ? categoriesByType.income : categoriesByType.expense;
            const availableSubcategories =
              draft.categoryId !== null ? (subcategoriesByCategoryId.get(draft.categoryId) ?? []) : [];
            const baseInvoiceOptions = generateInvoiceOptions(tx.launchDate);
            const invoiceOptions =
              draft.invoiceMonth && !baseInvoiceOptions.some((opt) => opt.value === draft.invoiceMonth)
                ? [{ value: draft.invoiceMonth, label: `Fatura ${draft.invoiceMonth}` }, ...baseInvoiceOptions]
                : baseInvoiceOptions;

            const isEditable = tx.reviewStatus !== "approved";
            const isApprovingThis = approvingSingleId === tx.id;
            const isSavingThis = savingDraftId === tx.id;
            const isModifiedDesc = draft.description.trim() !== tx.rawDescription.trim();

            return (
              <Card
                key={tx.id}
                className={`bg-card/80 backdrop-blur-xl border rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                  tx.possibleDuplicate && tx.reviewStatus === "pending"
                    ? "border-amber-500/45 bg-amber-500/[0.03]"
                    : isSelected
                      ? "border-primary/50 bg-primary/[0.05]"
                      : "border-white/[0.08]"
                }`}
              >
                <div className="space-y-2.5">
                  {/* Card Row 1: Checkbox + Date + Installment + Bold Amount */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      {isEditable ? (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(tx.id)}
                          aria-label={`Selecionar ${draft.description}`}
                          className="h-4 w-4 rounded border-white/30 bg-black/50 accent-primary cursor-pointer shrink-0"
                        />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}

                      <Badge variant="outline" className="font-mono text-[11px] px-2 py-0 border-white/15 bg-black/30">
                        {formatDateBr(tx.launchDate)}
                      </Badge>

                      {tx.installmentCurrent && tx.installmentTotal && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/30 text-primary">
                          {tx.installmentCurrent}/{tx.installmentTotal}
                        </Badge>
                      )}

                      {isSavingThis && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}
                    </div>

                    <span
                      className={`text-base font-bold tabular-nums whitespace-nowrap shrink-0 ${
                        isIncome ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {isIncome ? "+ " : "- "}
                      {formatCurrency(tx.amount)}
                    </span>
                  </div>

                  {/* Card Row 2: Compact Source / Target */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="truncate font-medium text-foreground/85">{tx.institutionName}</span>
                    <span>·</span>
                    <span className="truncate">{tx.externalAccountName}</span>

                    {!scopedTarget && (
                      <>
                        <ArrowRight className="w-3 h-3 shrink-0 opacity-60" />
                        {targetMapped && tx.localTargetName ? (
                          <span className="text-emerald-400 font-semibold truncate">{tx.localTargetName}</span>
                        ) : onNavigateToMapping ? (
                          <button
                            type="button"
                            onClick={onNavigateToMapping}
                            className="text-rose-400 hover:underline font-semibold cursor-pointer"
                          >
                            Vincular local
                          </button>
                        ) : (
                          <span className="text-rose-400 font-semibold">Sem vínculo</span>
                        )}
                      </>
                    )}

                    {tx.pluggyCategory && (
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-white/10 text-muted-foreground">
                        {tx.pluggyCategory}
                      </Badge>
                    )}
                  </div>

                  {/* Duplicate Warning Banner */}
                  {tx.possibleDuplicate && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="truncate">
                          Duplicata ({tx.possibleDuplicate.confidence === "high" ? "Alta" : "Média"}): &ldquo;
                          {tx.possibleDuplicate.description}&rdquo; ({formatShortDateBr(tx.possibleDuplicate.date)})
                        </span>
                      </div>
                      {tx.reviewStatus === "pending" && (
                        <button
                          type="button"
                          onClick={() => void handleIgnoreIds([tx.id])}
                          disabled={isBusy}
                          className="text-amber-300 hover:text-amber-100 font-semibold shrink-0 cursor-pointer"
                        >
                          Ignorar
                        </button>
                      )}
                    </div>
                  )}

                  {/* Card Row 3: Editable Description */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">Descrição</Label>
                      {isEditable && isModifiedDesc && (
                        <button
                          type="button"
                          onClick={() => {
                            patchStagedDraft(tx.id, { editedDescription: tx.rawDescription });
                            void persistStagedDraft(tx.id, { editedDescription: tx.rawDescription });
                          }}
                          className="text-[10px] text-primary hover:underline cursor-pointer"
                        >
                          Restaurar original
                        </button>
                      )}
                    </div>
                    <Input
                      value={draft.description}
                      disabled={!isEditable}
                      onChange={(e) => patchStagedDraft(tx.id, { editedDescription: e.target.value })}
                      onBlur={() => handleDescriptionBlur(tx)}
                      className="h-8 text-xs"
                      placeholder="Descrição do lançamento"
                    />
                    {isModifiedDesc && (
                      <p className="text-[10px] text-muted-foreground truncate">Orig: {tx.rawDescription}</p>
                    )}
                  </div>

                  {/* Card Row 4: 2x2 Mini Grid (Category / Subcategory / Type / Invoice or Status) */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1 min-w-0">
                      <Label className="text-[10px] text-muted-foreground">
                        Categoria {draft.categoryId === null && isEditable && <span className="text-amber-400">*</span>}
                      </Label>
                      <Select
                        value={draft.categoryId !== null ? String(draft.categoryId) : "none"}
                        disabled={!isEditable}
                        onValueChange={(v) => handleCategoryChange(tx, v)}
                      >
                        <SelectTrigger
                          className={`w-full h-8 text-xs ${
                            draft.categoryId === null && isEditable ? "border-amber-500/50" : ""
                          }`}
                        >
                          <SelectValue placeholder="Categorizar..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Escolher...</SelectItem>
                          {availableCategories.map((cat) => (
                            <SelectItem key={cat.id} value={String(cat.id)}>
                              {cat.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1 min-w-0">
                      <Label className="text-[10px] text-muted-foreground">Subcategoria</Label>
                      <Select
                        value={draft.subcategoryId !== null ? String(draft.subcategoryId) : "none"}
                        disabled={!isEditable || availableSubcategories.length === 0}
                        onValueChange={(v) => handleSubcategoryChange(tx, v)}
                      >
                        <SelectTrigger className="w-full h-8 text-xs">
                          <SelectValue placeholder={availableSubcategories.length === 0 ? "—" : "Opcional"} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Nenhuma</SelectItem>
                          {availableSubcategories.map((sub) => (
                            <SelectItem key={sub.id} value={String(sub.id)}>
                              {sub.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1 min-w-0">
                      <Label className="text-[10px] text-muted-foreground">Tipo</Label>
                      <Select
                        value={draft.type}
                        disabled={!isEditable}
                        onValueChange={(v) => handleTypeChange(tx, v as StagedTxType)}
                      >
                        <SelectTrigger className="w-full h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {tx.externalAccountType === "CREDIT" ? (
                            <>
                              <SelectItem value="credit_card_expense">Cartão</SelectItem>
                              <SelectItem value="expense">Despesa (Conta)</SelectItem>
                            </>
                          ) : (
                            <>
                              <SelectItem value="expense">Despesa</SelectItem>
                              <SelectItem value="income">Receita</SelectItem>
                              {tx.localCreditCardId !== null && (
                                <SelectItem value="credit_card_expense">Cartão</SelectItem>
                              )}
                            </>
                          )}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1 min-w-0">
                      {isCredit ? (
                        <>
                          <Label className="text-[10px] text-muted-foreground">Fatura</Label>
                          <Select
                            value={draft.invoiceMonth ?? invoiceOptions[0]?.value ?? ""}
                            disabled={!isEditable}
                            onValueChange={(v) => handleInvoiceMonthChange(tx, v)}
                          >
                            <SelectTrigger className="w-full h-8 text-xs">
                              <SelectValue placeholder="Fatura..." />
                            </SelectTrigger>
                            <SelectContent>
                              {invoiceOptions.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </>
                      ) : (
                        <>
                          <Label className="text-[10px] text-muted-foreground">Situação</Label>
                          <Select
                            value={draft.txStatus}
                            disabled={!isEditable}
                            onValueChange={(v) => handleTxStatusToggle(tx, v as "paid" | "pending")}
                          >
                            <SelectTrigger className="w-full h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="paid">{isIncome ? "Recebido" : "Pago"}</SelectItem>
                              <SelectItem value="pending">Pendente</SelectItem>
                            </SelectContent>
                          </Select>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Row 5: Footer meta + Thumb-friendly Action Buttons */}
                <div className="space-y-2 pt-1.5 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                    <span className="font-mono">
                      Comp: {tx.competencyMonth} · Venc: {formatShortDateBr(tx.dueDate)}
                    </span>
                    {isCredit && (
                      <button
                        type="button"
                        disabled={!isEditable}
                        onClick={() => handleTxStatusToggle(tx, draft.txStatus === "paid" ? "pending" : "paid")}
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] transition-colors cursor-pointer ${
                          draft.txStatus === "paid"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                            : "border-white/15 bg-white/[0.03] text-muted-foreground"
                        }`}
                      >
                        {draft.txStatus === "paid" ? "Pago" : "Pendente"}
                      </button>
                    )}
                  </div>

                  {tx.reviewStatus === "pending" && (
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleIgnoreIds([tx.id])}
                        disabled={isBusy}
                        className="h-8 rounded-xl text-xs border-white/10 hover:bg-white/10 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5 mr-1 text-amber-400" />
                        Ignorar
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleApproveSingle(tx)}
                        disabled={isBusy}
                        className="h-8 rounded-xl text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                      >
                        {isApprovingThis ? (
                          <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5 mr-1" />
                        )}
                        Aprovar
                      </Button>
                    </div>
                  )}

                  {tx.reviewStatus === "ignored" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleRestoreIds([tx.id])}
                      disabled={isBusy}
                      className="w-full h-8 rounded-xl text-xs border-white/15 hover:bg-white/10 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                      Restaurar para Pendentes
                    </Button>
                  )}

                  {tx.reviewStatus === "approved" && (
                    <div className="flex justify-end">
                      <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                        Importado {tx.approvedTransactionId ? `(#${tx.approvedTransactionId})` : ""}
                      </Badge>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Ignore Before Cutoff Date Dialog */}
      <Dialog open={cutoffDialogOpen} onOpenChange={setCutoffDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl border-white/[0.12] bg-card/95 backdrop-blur-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarX className="w-5 h-5 text-amber-400" />
              Ignorar lançamentos antigos
            </DialogTitle>
            <DialogDescription>
              Todos os lançamentos <strong>pendentes</strong>
              {scopedTarget ? ` de "${scopedTarget.name}"` : ""} com data anterior à escolhida serão movidos para{" "}
              <strong>Ignorados</strong> (você pode restaurá-los depois se quiser).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="queue-cutoff-date">Ignorar lançamentos anteriores a:</Label>
              <Input
                id="queue-cutoff-date"
                type="date"
                value={cutoffDate}
                onChange={(e) => setCutoffDate(e.target.value)}
                disabled={isIgnoringBeforeDate}
              />
            </div>

            {!scopedTarget && connections.length > 0 && (
              <div className="space-y-1.5">
                <Label>Instituição</Label>
                <Select
                  value={cutoffConnectionId}
                  onValueChange={setCutoffConnectionId}
                  disabled={isIgnoringBeforeDate}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as instituições</SelectItem>
                    {connections.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.institutionName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="rounded-2xl border border-white/10 bg-black/30 p-3 text-xs text-muted-foreground">
              Serão ignorados <strong className="text-foreground">{cutoffMatchingItems.length}</strong>{" "}
              {cutoffMatchingItems.length === 1 ? "lançamento pendente" : "lançamentos pendentes"} com data {"<"}{" "}
              <span className="font-mono text-foreground">{formatDateBr(cutoffDate)}</span>.
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCutoffDialogOpen(false)}
              disabled={isIgnoringBeforeDate}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirmIgnoreBeforeDate()}
              disabled={isIgnoringBeforeDate || !cutoffDate || cutoffMatchingItems.length === 0}
              className="bg-amber-600 hover:bg-amber-500 text-white font-semibold"
            >
              {isIgnoringBeforeDate ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Ignorando...
                </>
              ) : (
                `Ignorar (${cutoffMatchingItems.length})`
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
