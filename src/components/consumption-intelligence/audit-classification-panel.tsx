"use client";

import { updateTransactionConsumptionNature } from "@/app/actions/consumption-intelligence";
import { CategoryIcon } from "@/components/category-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  isConsumptionNature,
  isDefaultConsumptionNature,
  type ClassifiedTransaction,
  type ConsumptionNature,
} from "@/lib/consumption-intelligence";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  CreditCard,
  FileSearch,
  Landmark,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ALL_NATURE_OPTIONS, NATURE_META, SOURCE_LABELS, formatCurrencyBRL } from "./constants";

interface AuditClassificationPanelProps {
  transactions: ClassifiedTransaction[];
  showBalance?: boolean;
  filterWeek: number | null;
  onFilterWeekChange: (week: number | null) => void;
  filterNature: ConsumptionNature | "all";
  onFilterNatureChange: (nature: ConsumptionNature | "all") => void;
  filterCategoryId: number | null;
  onFilterCategoryIdChange: (catId: number | null) => void;
  onClassificationUpdated: () => Promise<void> | void;
}

export function AuditClassificationPanel({
  transactions,
  showBalance = true,
  filterWeek,
  onFilterWeekChange,
  filterNature,
  onFilterNatureChange,
  filterCategoryId,
  onFilterCategoryIdChange,
  onClassificationUpdated,
}: AuditClassificationPanelProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [applyToRule, setApplyToRule] = useState(false);

  const countsByNature = useMemo(() => {
    const counts: Record<ConsumptionNature, number> = {
      recurring: 0,
      installment: 0,
      fixed: 0,
      extraordinary: 0,
      financial_movement: 0,
      individual_withdrawal: 0,
      unclassified: 0,
    };
    for (const tx of transactions) {
      counts[tx.effectiveNature] += 1;
    }
    return counts;
  }, [transactions]);

  const categoryOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const tx of transactions) {
      if (!map.has(tx.categoryId)) {
        map.set(tx.categoryId, tx.categoryName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const normalizedQuery = searchTerm.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterNature !== "all" && tx.effectiveNature !== filterNature) return false;
      if (filterWeek !== null && tx.weekNumber !== filterWeek) return false;
      if (filterCategoryId !== null && tx.categoryId !== filterCategoryId) return false;
      if (normalizedQuery) {
        const hay = `${tx.description} ${tx.categoryName} ${tx.subcategoryName ?? ""}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [transactions, filterNature, filterWeek, filterCategoryId, searchTerm]);

  const handleChangeNature = async (tx: ClassifiedTransaction, nextValue: string) => {
    if (!isConsumptionNature(nextValue)) return;
    if (nextValue === tx.effectiveNature && tx.effectiveSource === "manual") return;

    const shouldApplyRule =
      applyToRule &&
      !(tx.installmentTotal && tx.installmentTotal > 1) &&
      isDefaultConsumptionNature(nextValue);

    setUpdatingId(tx.id);
    try {
      const res = await updateTransactionConsumptionNature({
        transactionId: tx.id,
        nature: nextValue,
        applyToRuleScope: shouldApplyRule ? "subcategory" : "none",
      });

      if (!res.success) {
        toast.error(res.error || "Falha ao atualizar classificação.");
        return;
      }

      const label = NATURE_META[nextValue].label;
      if (res.updatedCount && res.updatedCount > 1) {
        toast.success(`"${label}" aplicada ao lançamento e às ${res.updatedCount - 1} parcela(s) vinculada(s).`);
      } else if (res.appliedRuleScope === "subcategory") {
        toast.success(`"${label}" salva no lançamento e como regra da subcategoria.`);
      } else if (res.appliedRuleScope === "category") {
        toast.success(`"${label}" salva no lançamento e como regra da categoria.`);
      } else {
        toast.success(`Classificação atualizada para "${label}".`);
      }

      await onClassificationUpdated();
    } catch {
      toast.error("Erro inesperado ao salvar classificação.");
    } finally {
      setUpdatingId(null);
    }
  };

  const hasActiveFilters =
    filterNature !== "all" || filterWeek !== null || filterCategoryId !== null || searchTerm.trim().length > 0;

  return (
    <div className="space-y-3.5">
      {/* Barra de regra de subcategoria/categoria + atalho para /categories */}
      <div className="surface-base flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs">
        <label className="flex items-center gap-2.5 cursor-pointer select-none text-foreground">
          <Switch checked={applyToRule} onCheckedChange={setApplyToRule} />
          <span>Salvar também como regra padrão da subcategoria (ou categoria)</span>
        </label>
        <Button asChild variant="link" size="xs" className="h-auto p-0 text-xs font-semibold">
          <Link href="/categories" className="inline-flex items-center gap-1.5">
            <Settings2 className="size-3.5" />
            <span>Gerenciar em Categorias</span>
          </Link>
        </Button>
      </div>

      {/* Filtros rápidos por natureza */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onFilterNatureChange("all")}
          className={cn(
            "inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium transition-[background-color,border-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
            filterNature === "all"
              ? "border-primary/50 bg-primary/18 text-foreground"
              : "surface-base text-text-secondary hover:border-glass-border-interactive hover:text-foreground",
          )}
        >
          Todos ({transactions.length})
        </button>
        {(
          [
            "unclassified",
            "recurring",
            "installment",
            "extraordinary",
            "fixed",
            "financial_movement",
            "individual_withdrawal",
          ] as const
        ).map((nat) => {
          const meta = NATURE_META[nat];
          const count = countsByNature[nat];
          if (count === 0 && nat !== "unclassified") return null;
          const isSelected = filterNature === nat;
          return (
            <button
              key={nat}
              type="button"
              onClick={() => onFilterNatureChange(isSelected ? "all" : nat)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-[background-color,border-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                isSelected
                  ? "border-primary/50 bg-primary/18 text-foreground"
                  : "surface-base text-text-secondary hover:border-glass-border-interactive hover:text-foreground",
              )}
            >
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: meta.dotColor }} />
              <span>
                {meta.shortLabel} ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Barra de filtros adicionais */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-text-secondary" />
          <Input
            inputSize="sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar descrição ou categoria..."
            className="pl-8"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Select
            value={filterWeek === null ? "all" : String(filterWeek)}
            onValueChange={(val) => onFilterWeekChange(val === "all" ? null : Number(val))}
          >
            <SelectTrigger size="sm" className="w-[135px]">
              <SelectValue placeholder="Semana" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas semanas</SelectItem>
              <SelectItem value="1">Semana 1</SelectItem>
              <SelectItem value="2">Semana 2</SelectItem>
              <SelectItem value="3">Semana 3</SelectItem>
              <SelectItem value="4">Semana 4</SelectItem>
              <SelectItem value="5">Semana 5</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={filterCategoryId === null ? "all" : String(filterCategoryId)}
            onValueChange={(val) => onFilterCategoryIdChange(val === "all" ? null : Number(val))}
          >
            <SelectTrigger size="sm" className="w-[170px]">
              <SelectValue placeholder="Categoria" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas categorias</SelectItem>
              {categoryOptions.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onFilterNatureChange("all");
                onFilterWeekChange(null);
                onFilterCategoryIdChange(null);
                setSearchTerm("");
              }}
              title="Limpar filtros"
            >
              <RotateCcw className="size-3.5" />
              <span>Limpar</span>
            </Button>
          )}
        </div>
      </div>

      {/* Lista densa de lançamentos auditáveis (surface-base sem blur para 60fps no scroll) */}
      {filteredTransactions.length === 0 ? (
        <EmptyState
          surface="transparent"
          size="sm"
          icon={<FileSearch className="size-5 text-text-secondary" />}
          title="Nenhum lançamento encontrado"
          description="Nenhum lançamento encontrado com os filtros atuais nesta competência."
          className="min-h-[160px]"
        />
      ) : (
        <div className="max-h-[420px] overflow-y-auto space-y-2 pr-1">
          {filteredTransactions.map((tx) => {
            const natureMeta = NATURE_META[tx.effectiveNature];
            const isUpdating = updatingId === tx.id;
            const formattedDate = tx.launchDate.split("-").reverse().join("/");

            return (
              <div
                key={tx.id}
                className={cn(
                  "flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors duration-150",
                  tx.effectiveNature === "unclassified"
                    ? "border-expense-border bg-expense-soft/45"
                    : "surface-base hover:bg-surface-elevated/65",
                )}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated">
                    <CategoryIcon name={tx.categoryIcon} className="size-4 text-primary" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="max-w-[280px] truncate text-xs sm:text-sm font-semibold text-foreground">
                        {tx.description}
                      </span>
                      {tx.installmentTotal && tx.installmentTotal > 1 && (
                        <Badge variant="info" className="h-5 gap-1 px-2 text-xs">
                          <Layers className="size-3" />
                          {tx.installmentCurrent ?? "?"}/{tx.installmentTotal}
                        </Badge>
                      )}
                      {tx.isRefund && (
                        <Badge variant="success" className="h-5 px-2 text-xs">
                          Estorno
                        </Badge>
                      )}
                      {tx.isAnomalyWarning && (
                        <Badge variant="warning" className="h-5 gap-1 px-2 text-xs">
                          <AlertTriangle className="size-3" />
                          Valor atípico
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary">
                      <span>
                        Sem {tx.weekNumber} • {formattedDate}
                      </span>
                      <span>•</span>
                      <span>
                        {tx.categoryName}
                        {tx.subcategoryName ? ` / ${tx.subcategoryName}` : ""}
                      </span>
                      {(tx.creditCardName || tx.accountName) && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            {tx.creditCardName ? (
                              <CreditCard className="size-3 text-primary" />
                            ) : (
                              <Landmark className="size-3 text-text-secondary" />
                            )}
                            {tx.creditCardName ?? tx.accountName}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-secondary">
                      <Badge variant="outline" className="h-5 px-2 text-xs">
                        {SOURCE_LABELS[tx.effectiveSource]}
                      </Badge>
                      <span>{tx.classificationReason}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0">
                  <span
                    className={cn(
                      "tabular-financial text-sm font-bold",
                      tx.amount < 0 ? "text-income" : "text-foreground",
                    )}
                  >
                    {formatCurrencyBRL(tx.amount, showBalance)}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {isUpdating && <Loader2 className="size-3.5 animate-spin text-primary" />}
                    <Select
                      value={tx.effectiveNature}
                      onValueChange={(val) => handleChangeNature(tx, val)}
                      disabled={isUpdating}
                    >
                      <SelectTrigger
                        size="sm"
                        aria-label={`Classificar natureza de ${tx.description}`}
                        className={cn("w-[190px] font-medium", natureMeta.badgeClass)}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ALL_NATURE_OPTIONS.map((opt) => (
                          <SelectItem key={opt} value={opt} className="text-xs">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: NATURE_META[opt].dotColor }}
                              />
                              <span>{NATURE_META[opt].label}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
