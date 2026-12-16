"use client";

import {
  deleteTransaction,
  getRecentRegisteredTransactions,
  toggleTransactionStatus,
} from "@/app/actions/transactions";
import { CategoryIcon } from "@/components/category-icon";
import { EditTransactionDialog } from "@/components/edit-transaction-dialog";
import { TransactionDetailsDialog } from "@/components/transaction-details-dialog";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { LoadingState } from "@/components/ui/loading-spinner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Calendar,
  Check,
  Clock,
  CreditCard,
  History,
  Landmark,
  Layers,
  Pencil,
  RefreshCw,
  Repeat,
  Search,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type RecentTransactionItem = Awaited<ReturnType<typeof getRecentRegisteredTransactions>>[number];

type FilterType = "all" | "expense" | "credit_card_expense" | "income" | "transfer";

const FILTER_OPTIONS: { value: FilterType; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "expense", label: "Conta (Despesa)" },
  { value: "credit_card_expense", label: "Cartão" },
  { value: "income", label: "Receita" },
  { value: "transfer", label: "Transferência" },
];

const formatDateBr = (dateStr?: string | null) => {
  if (!dateStr) return "-";
  try {
    return format(parseISO(dateStr.slice(0, 10)), "dd/MM/yyyy", { locale: ptBR });
  } catch {
    return dateStr;
  }
};

const formatMonthBr = (monthStr?: string | null) => {
  if (!monthStr) return "-";
  try {
    const formatted = format(parseISO(`${monthStr}-01`), "MMM/yyyy", { locale: ptBR });
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return monthStr;
  }
};

export interface RecentTransactionsSheetProps {
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  currentSelectedMonth?: string;
}

export function RecentTransactionsSheet({
  trigger,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  currentSelectedMonth,
}: RecentTransactionsSheetProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  const [items, setItems] = useState<RecentTransactionItem[]>([]);
  const [hasFetched, setHasFetched] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<FilterType>("all");

  const [selectedForDetails, setSelectedForDetails] = useState<RecentTransactionItem | null>(null);
  const [transactionToEdit, setTransactionToEdit] = useState<RecentTransactionItem | null>(null);
  const [transactionToDelete, setTransactionToDelete] = useState<RecentTransactionItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const router = useRouter();

  const setOpen = useCallback(
    (next: boolean) => {
      if (next) {
        setIsRefreshing(true);
      }
      if (!isControlled) {
        setInternalOpen(next);
      }
      controlledOnOpenChange?.(next);
    },
    [isControlled, controlledOnOpenChange],
  );

  const loadRecent = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const data = await getRecentRegisteredTransactions(50);
      setItems(data);
      setHasFetched(true);
    } catch (error: unknown) {
      console.error("Failed to fetch recent transactions:", error);
      toast.error("Não foi possível carregar os últimos cadastros.");
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    getRecentRegisteredTransactions(50)
      .then((data) => {
        if (!cancelled) {
          setItems(data);
          setHasFetched(true);
          setIsRefreshing(false);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          console.error("Failed to fetch recent transactions:", error);
          toast.error("Não foi possível carregar os últimos cadastros.");
          setHasFetched(true);
          setIsRefreshing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const loading = isRefreshing || (open && !hasFetched && items.length === 0);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchDesc = item.description.toLowerCase().includes(q);
        const matchCat = item.category?.name.toLowerCase().includes(q);
        const matchSub = item.subcategory?.name.toLowerCase().includes(q);
        const matchAcc =
          item.account?.name.toLowerCase().includes(q) ||
          item.originAccount?.name.toLowerCase().includes(q) ||
          item.destinationAccount?.name.toLowerCase().includes(q);
        const matchCard = item.creditCard?.name.toLowerCase().includes(q);
        const matchAmount =
          String(item.amount).includes(q) || formatCurrency(Number(item.amount)).toLowerCase().includes(q);
        const matchMonth =
          item.competencyMonth?.toLowerCase().includes(q) ||
          formatMonthBr(item.invoiceMonth || item.competencyMonth)
            .toLowerCase()
            .includes(q);
        return matchDesc || matchCat || matchSub || matchAcc || matchCard || matchAmount || matchMonth;
      }
      return true;
    });
  }, [items, typeFilter, search]);

  const handleToggleStatus = async (item: RecentTransactionItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (item.type === "credit_card_expense") return;
    setTogglingId(item.id);
    try {
      const res = await toggleTransactionStatus(item.id, item.status);
      if (res.success) {
        toast.success(res.newStatus === "paid" ? "Marcada como paga/recebida!" : "Marcada como pendente!");
        await loadRecent();
        router.refresh();
      } else {
        toast.error(res.error || "Erro ao alterar status.");
      }
    } catch {
      toast.error("Erro inesperado ao alterar status.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (mode: "single" | "future" | "all") => {
    if (!transactionToDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteTransaction(
        transactionToDelete.id,
        mode,
        false,
        transactionToDelete.fixedTransactionId || undefined,
        transactionToDelete.dueDate,
        transactionToDelete.invoiceMonth || transactionToDelete.competencyMonth,
      );
      if (res.success) {
        toast.success("Transação excluída com sucesso!");
        setTransactionToDelete(null);
        await loadRecent();
        router.refresh();
      } else {
        toast.error(res.error || "Erro ao excluir transação.");
      }
    } catch {
      toast.error("Erro inesperado ao excluir transação.");
    } finally {
      setIsDeleting(false);
    }
  };

  const referenceMonth = currentSelectedMonth || format(new Date(), "yyyy-MM");

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        {trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}

        <SheetContent
          side="right"
          className="w-full max-w-full data-[side=right]:sm:max-w-xl data-[side=right]:md:max-w-2xl sm:max-w-xl md:max-w-2xl p-0 flex flex-col gap-0"
        >
          {/* Header */}
          <SheetHeader className="px-4 sm:px-6 pt-5 pb-4 bg-surface-elevated/45 shrink-0 space-y-3">
            <div className="flex items-center justify-between gap-3 pr-8">
              <div className="flex items-center gap-3 min-w-0">
                <div className="size-9 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
                  <History className="size-5" />
                </div>
                <div className="min-w-0">
                  <SheetTitle className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2 flex-wrap">
                    <span>Últimos Cadastros</span>
                    <Badge variant="lavender" className="tabular-financial">
                      {items.length} recentes
                    </Badge>
                  </SheetTitle>
                  <SheetDescription className="text-xs text-text-secondary">
                    Ordem real de criação no banco — encontre qualquer lançamento independente da data ou mês salvo.
                  </SheetDescription>
                </div>
              </div>

              <IconButton
                type="button"
                variant="glass"
                size="sm"
                onClick={loadRecent}
                disabled={loading}
                aria-label="Atualizar lista"
                tooltip="Atualizar lista"
                className="rounded-xl"
              >
                <RefreshCw className={cn("size-4", loading && "animate-spin")} />
              </IconButton>
            </div>

            {/* Search and Type Filter Pills */}
            <div className="space-y-2.5 pt-1">
              <div className="relative">
                <Search className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por descrição, valor, categoria, conta, cartão ou mês..."
                  inputSize="sm"
                  aria-label="Buscar lançamentos recentes"
                  className="pl-9 h-9 rounded-xl text-xs sm:text-sm"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
                {FILTER_OPTIONS.map((opt) => {
                  const active = typeFilter === opt.value;
                  return (
                    <Button
                      key={opt.value}
                      type="button"
                      variant={active ? "secondary" : "ghost"}
                      size="xs"
                      selected={active}
                      onClick={() => setTypeFilter(opt.value)}
                      className="rounded-full shrink-0"
                    >
                      {opt.label}
                    </Button>
                  );
                })}
              </div>
            </div>
          </SheetHeader>

          {/* List Body (High-density rows in surface-base, zero backdrop-blur) */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-2.5 scrollbar-thin">
            {loading && items.length === 0 ? (
              <LoadingState variant="spinner" label="Buscando últimos cadastros..." className="py-16" />
            ) : filteredItems.length === 0 ? (
              <EmptyState
                surface="transparent"
                size="default"
                icon={<History className="size-5 text-text-secondary" />}
                title="Nenhuma transação encontrada"
                description="Tente limpar o filtro de busca ou cadastre uma nova transação."
              />
            ) : (
              filteredItems.map((item) => {
                const isIncome = item.type === "income";
                const isTransfer = item.type === "transfer";
                const isCreditCard = item.type === "credit_card_expense";
                const targetCompetency = item.invoiceMonth || item.competencyMonth || "";
                const isDifferentMonth = Boolean(targetCompetency && targetCompetency !== referenceMonth);

                const typeLabel = isIncome
                  ? "Receita"
                  : isTransfer
                    ? "Transferência"
                    : isCreditCard
                      ? "Cartão de Crédito"
                      : "Despesa";

                const typeIconClass = isIncome
                  ? "text-income border-income-border bg-income-soft"
                  : isTransfer
                    ? "text-info border-info-border bg-info-soft"
                    : isCreditCard
                      ? "text-primary border-primary/30 bg-primary/15"
                      : "text-expense border-expense-border bg-expense-soft";

                const typeBadgeVariant = isIncome
                  ? "success"
                  : isTransfer
                    ? "info"
                    : isCreditCard
                      ? "lavender"
                      : "expense";

                const amountColorClass = isIncome
                  ? "text-income"
                  : isTransfer
                    ? "text-info"
                    : "text-expense";

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedForDetails(item)}
                    className="surface-base group relative rounded-2xl p-3.5 transition-[background-color,border-color] duration-150 hover:bg-surface-elevated/70 hover:border-glass-border-interactive cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-3">
                      {/* Left Icon & Main Info */}
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className={cn(
                            "size-10 rounded-xl flex items-center justify-center shrink-0 border",
                            typeIconClass,
                          )}
                        >
                          {isTransfer ? (
                            <ArrowRightLeft className="size-4" />
                          ) : (
                            <CategoryIcon name={item.category?.icon || "Tag"} className="size-4" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-foreground truncate max-w-[240px] sm:max-w-[300px]">
                              {item.description}
                            </span>
                            <span className="text-xs font-mono text-text-muted px-1.5 py-0.5 rounded-md bg-surface-interactive border border-border/70 tabular-financial">
                              #{item.id}
                            </span>
                          </div>

                          {/* Badges Row: Type, Modality, Category */}
                          <div className="flex items-center gap-1.5 flex-wrap text-xs">
                            <Badge variant={typeBadgeVariant} className="h-5 px-2 text-xs">
                              {typeLabel}
                            </Badge>

                            {item.fixedTransactionId && (
                              <Badge variant="warning" className="h-5 px-2 text-xs">
                                <Repeat className="size-3" />
                                Fixa
                              </Badge>
                            )}

                            {item.installmentTotal && item.installmentTotal > 1 && (
                              <Badge variant="info" className="h-5 px-2 text-xs tabular-financial">
                                <Layers className="size-3" />
                                Parcelada ({item.installmentCurrent || 1}/{item.installmentTotal})
                              </Badge>
                            )}

                            {!isTransfer && item.category && (
                              <span className="text-text-secondary truncate">
                                {item.category.name}
                                {item.subcategory ? ` • ${item.subcategory.name}` : ""}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Amount & Quick Actions */}
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span className={cn("font-bold text-sm sm:text-base tabular-financial", amountColorClass)}>
                          {isIncome ? "+" : isTransfer ? "" : "-"} {formatCurrency(Number(item.amount))}
                        </span>

                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          {!isCreditCard && (
                            <IconButton
                              type="button"
                              variant={item.status === "paid" ? "success" : "outline"}
                              size="sm"
                              isLoading={togglingId === item.id}
                              disabled={togglingId === item.id}
                              onClick={(e) => handleToggleStatus(item, e)}
                              aria-label={
                                item.status === "paid"
                                  ? "Pago/Recebido (clique para pendente)"
                                  : "Pendente (clique para dar baixa)"
                              }
                              tooltip={
                                item.status === "paid"
                                  ? "Pago/Recebido (clique para pendente)"
                                  : "Pendente (clique para dar baixa)"
                              }
                              className="size-8 rounded-lg"
                            >
                              {item.status === "paid" ? <Check className="size-3.5" /> : <Clock className="size-3.5" />}
                            </IconButton>
                          )}

                          <IconButton
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setTransactionToEdit(item)}
                            aria-label="Editar transação"
                            tooltip="Editar"
                            className="size-8 rounded-lg text-text-secondary hover:text-foreground"
                          >
                            <Pencil className="size-3.5" />
                          </IconButton>

                          <IconButton
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setTransactionToDelete(item)}
                            aria-label="Excluir transação"
                            tooltip="Excluir"
                            className="size-8 rounded-lg text-text-secondary hover:text-expense hover:border-expense-border hover:bg-expense-soft"
                          >
                            <Trash2 className="size-3.5" />
                          </IconButton>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Metadata Bar: Where did this transaction land? */}
                    <div className="mt-3 pt-2.5 border-t border-border/60 flex items-center justify-between gap-2 flex-wrap text-xs">
                      {/* Account or Credit Card */}
                      <div className="flex items-center gap-1.5 text-text-secondary min-w-0">
                        {isCreditCard ? (
                          <>
                            <CreditCard className="size-3.5 text-primary shrink-0" />
                            <span className="truncate font-medium text-foreground/90">
                              {item.creditCard?.name || "Cartão"}
                            </span>
                          </>
                        ) : isTransfer && item.isTransferGroup ? (
                          <>
                            <Landmark className="size-3.5 text-info shrink-0" />
                            <span className="truncate font-medium text-foreground/90">
                              {item.originAccount?.name || "Origem"}
                            </span>
                            <ArrowRight className="size-3 text-text-muted shrink-0" />
                            <span className="truncate font-medium text-foreground/90">
                              {item.destinationAccount?.name || "Destino"}
                            </span>
                          </>
                        ) : (
                          <>
                            <Landmark className="size-3.5 text-text-muted shrink-0" />
                            <span className="truncate font-medium text-foreground/90">
                              {item.account?.name || "Sem conta"}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Dates & Competency Destination */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="text-xs text-text-secondary flex items-center gap-1 tabular-financial"
                          title={`Lançamento: ${formatDateBr(item.launchDate)} | Vencimento: ${formatDateBr(item.dueDate)}`}
                        >
                          <Calendar className="size-3 text-text-muted" />
                          {item.launchDate !== item.dueDate ? (
                            <span>
                              Lanç: {formatDateBr(item.launchDate)} • Venc: {formatDateBr(item.dueDate)}
                            </span>
                          ) : (
                            <span>{formatDateBr(item.dueDate)}</span>
                          )}
                        </span>

                        {/* Competency / Invoice Pill */}
                        <Badge
                          variant={isDifferentMonth ? "warning" : "secondary"}
                          className="h-5 px-2 text-xs tabular-financial"
                          title={
                            isDifferentMonth
                              ? `Caiu em ${formatMonthBr(targetCompetency)} (diferente do mês atual ${formatMonthBr(referenceMonth)})`
                              : `Competência / Fatura: ${formatMonthBr(targetCompetency)}`
                          }
                        >
                          {isDifferentMonth && <AlertTriangle className="size-3 shrink-0" />}
                          {isCreditCard ? "Fatura " : "Comp. "}
                          {formatMonthBr(targetCompetency)}
                        </Badge>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Transaction Full Details Modal */}
      <TransactionDetailsDialog
        transaction={selectedForDetails}
        open={!!selectedForDetails}
        onOpenChange={(isOpen) => !isOpen && setSelectedForDetails(null)}
        onEdit={() => {
          if (selectedForDetails) {
            const target = selectedForDetails;
            setSelectedForDetails(null);
            setTransactionToEdit(target);
          }
        }}
        onDelete={() => {
          if (selectedForDetails) {
            const target = selectedForDetails;
            setSelectedForDetails(null);
            setTransactionToDelete(target);
          }
        }}
      />

      {/* Edit Modal */}
      <EditTransactionDialog
        transaction={transactionToEdit}
        open={!!transactionToEdit}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setTransactionToEdit(null);
            void loadRecent();
          }
        }}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!transactionToDelete} onOpenChange={(isOpen) => !isOpen && setTransactionToDelete(null)}>
        <AlertDialogContent className="sm:max-w-[540px]">
          {transactionToDelete && transactionToDelete.fixedTransactionId ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir transação fixa?</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta é uma transação fixa recorrente. Escolha como deseja excluir: apenas este mês, desta competência
                  em diante ou todas as pendentes da recorrência.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="flex-wrap">
                <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  variant="outline"
                  onClick={(e) => {
                    e.preventDefault();
                    void handleDelete("single");
                  }}
                  disabled={isDeleting}
                >
                  Apenas esta
                </AlertDialogAction>
                <AlertDialogAction
                  variant="outline"
                  onClick={(e) => {
                    e.preventDefault();
                    void handleDelete("future");
                  }}
                  disabled={isDeleting}
                >
                  Desta competência em diante
                </AlertDialogAction>
                <AlertDialogAction
                  variant="destructive"
                  onClick={(e) => {
                    e.preventDefault();
                    void handleDelete("all");
                  }}
                  disabled={isDeleting}
                >
                  {isDeleting ? "Excluindo..." : "Todas (pendentes)"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : transactionToDelete &&
            transactionToDelete.installmentTotal &&
            transactionToDelete.installmentTotal > 1 ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir transação parcelada?</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta transação faz parte de um parcelamento. Deseja excluir apenas esta parcela ou esta e todas as
                  próximas?
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="flex-wrap">
                <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  variant="outline"
                  onClick={(e) => {
                    e.preventDefault();
                    void handleDelete("single");
                  }}
                  disabled={isDeleting}
                >
                  Apenas esta
                </AlertDialogAction>
                <AlertDialogAction
                  variant="destructive"
                  onClick={(e) => {
                    e.preventDefault();
                    void handleDelete("future");
                  }}
                  disabled={isDeleting}
                >
                  {isDeleting ? "Excluindo..." : "Esta e as próximas"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir Transação</AlertDialogTitle>
                <AlertDialogDescription>
                  Tem certeza que deseja excluir esta transação permanentemente? Esta ação não pode ser desfeita.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={(e) => {
                    e.preventDefault();
                    void handleDelete("single");
                  }}
                  disabled={isDeleting}
                >
                  {isDeleting ? "Excluindo..." : "Excluir"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
