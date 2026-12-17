"use client";

import { getAccounts } from "@/app/actions/accounts";
import { payFullInvoice, revertInvoicePayment } from "@/app/actions/credit-cards";
import { deleteTransaction, toggleTransactionStatus } from "@/app/actions/transactions";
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
import { GlassCard } from "@/components/ui/glass-card";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCurrency } from "@/lib/format-currency";
import { groupPairedTransfers } from "@/lib/transfer-utils";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  CreditCard,
  Layers,
  Loader2,
  Minus,
  Pencil,
  Receipt,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

export type TransactionWithRelations = {
  id: number;
  description: string;
  amount: string | number;
  dueDate: string;
  launchDate: string;
  date?: string;
  type: string;
  status: string;
  isFixed: boolean | null;
  installmentCurrent: number | null;
  installmentTotal: number | null;
  parentTransactionId: number | null;
  fixedTransactionId?: string | null;
  competencyMonth?: string;
  invoiceMonth?: string | null;
  accountId?: number | null;
  creditCardId?: number | null;
  categoryId?: number;
  subcategoryId?: number | null;
  isGroup?: boolean;
  isTransferGroup?: boolean;
  originAccount?: { id: number; name: string } | null;
  destinationAccount?: { id: number; name: string } | null;
  account?: { id: number; name: string } | null;
  creditCard?: { id: number; name: string; dueDay: number; closingDay: number } | null;
  category?: { id: number; name: string; icon?: string | null } | null;
  subcategory?: { id: number; name: string } | null;
};

type TransactionTypeFilter = "all" | "expense" | "credit_card_expense" | "income" | "transfer";
type SortOption = "date_desc" | "date_asc" | "amount_desc" | "amount_asc";

interface UnifiedTransactionStatusButtonProps {
  tx: TransactionWithRelations;
  isLoading: boolean;
  onToggle: (tx: TransactionWithRelations) => void;
}

function UnifiedTransactionStatusButton({ tx, isLoading, onToggle }: UnifiedTransactionStatusButtonProps) {
  const isTransferGroup = Boolean(tx.isTransferGroup);
  const isIncome =
    !isTransferGroup && (tx.type === "income" || (tx.type === "transfer" && tx.description.includes("(Entrada)")));
  const isPaid = tx.status === "paid";
  const isPartial = tx.status === "partial";
  const isCardOrGroup = tx.type === "credit_card_expense" || Boolean(tx.isGroup);

  const getButtonColorClasses = () => {
    if (isIncome) {
      if (isPaid) return "bg-income border-income text-success-foreground";
      if (isPartial) return "bg-income-soft border-income text-income";
      return "bg-transparent border-income/70 text-income hover:bg-income-soft";
    }
    if (tx.type === "transfer" || isTransferGroup) {
      if (isPaid) return "bg-info border-info text-info-foreground";
      if (isPartial) return "bg-info-soft border-info text-info";
      return "bg-transparent border-info/70 text-info hover:bg-info-soft";
    }
    if (isCardOrGroup) {
      if (isPaid) return "bg-primary border-primary text-primary-foreground";
      if (isPartial) return "bg-warning-soft border-warning text-warning";
      return "bg-transparent border-primary/70 text-primary hover:bg-primary/15";
    }
    if (isPaid) return "bg-expense border-expense text-destructive-foreground";
    if (isPartial) return "bg-warning-soft border-warning text-warning";
    return "bg-transparent border-expense/70 text-expense hover:bg-expense-soft";
  };

  const tooltipLabel = isTransferGroup
    ? isPaid
      ? "Desfazer transferência"
      : "Marcar como transferido"
    : tx.isGroup
      ? isPaid
        ? "Estornar pagamento da fatura"
        : "Pagar fatura"
      : isPaid
        ? isIncome
          ? "Desfazer recebimento"
          : "Desfazer pagamento"
        : isIncome
          ? "Marcar como recebido"
          : "Marcar como pago";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle(tx);
          }}
          disabled={isLoading}
          aria-label={tooltipLabel}
          className={cn(
            "size-9 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer outline-none transition-[background-color,border-color,transform,filter] duration-150 hover:brightness-110 active:scale-95 focus-visible:ring-3 focus-visible:ring-ring/35 disabled:opacity-50 disabled:pointer-events-none",
            getButtonColorClasses(),
          )}
        >
          {isLoading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : isPaid ? (
            <Check className="size-4 stroke-[2.75]" />
          ) : isPartial ? (
            <Minus className="size-4 stroke-[2.75]" />
          ) : isCardOrGroup ? (
            <CreditCard className="size-3.5" />
          ) : isTransferGroup ? (
            <ArrowRightLeft className="size-3.5" />
          ) : null}
        </button>
      </TooltipTrigger>
      <TooltipContent>{tooltipLabel}</TooltipContent>
    </Tooltip>
  );
}

function formatGroupDateHeader(dateStr: string): string {
  if (!dateStr) return "Sem data";
  try {
    const parsed = parseISO(dateStr);
    const label = format(parsed, "dd 'de' MMMM '•' EEEE", { locale: ptBR });
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return dateStr;
  }
}

export function TransactionList({ transactions }: { transactions: TransactionWithRelations[] }) {
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [groupCreditCards, setGroupCreditCards] = useState(true);
  const [viewingTransaction, setViewingTransaction] = useState<TransactionWithRelations | null>(null);
  const [transactionToEdit, setTransactionToEdit] = useState<TransactionWithRelations | null>(null);
  const [transactionToDelete, setTransactionToDelete] = useState<TransactionWithRelations | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("date_desc");
  const [showOnlyPending, setShowOnlyPending] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TransactionTypeFilter>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("Todas");
  const [invoiceToPay, setInvoiceToPay] = useState<TransactionWithRelations | null>(null);
  const [invoiceAccounts, setInvoiceAccounts] = useState<{ id: number; name: string; currentBalance: string | null }[]>(
    [],
  );
  const [invoiceSelectedAccount, setInvoiceSelectedAccount] = useState<string>("");
  const [isPayingInvoice, setIsPayingInvoice] = useState(false);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleToggleStatus = (tx: TransactionWithRelations) => {
    if (tx.isGroup && tx.creditCardId) {
      void handleMarkAsPaid(tx);
      return;
    }

    setLoadingId(tx.id);
    startTransition(async () => {
      const isVirtual = tx.id < 0 && !tx.isGroup;

      const virtualData = isVirtual
        ? {
            type: tx.type,
            accountId: tx.accountId ?? null,
            creditCardId: tx.creditCardId ?? null,
            categoryId: tx.categoryId ?? 0,
            subcategoryId: tx.subcategoryId ?? null,
            amount: String(tx.amount),
            description: tx.description,
            dueDate: tx.dueDate || tx.date || "",
            launchDate: tx.launchDate || tx.dueDate || tx.date || "",
            date: tx.dueDate || tx.date || "",
            competencyMonth: tx.competencyMonth ?? "",
            invoiceMonth: tx.invoiceMonth ?? null,
            fixedTransactionId: tx.fixedTransactionId ?? null,
          }
        : undefined;

      try {
        const result = await toggleTransactionStatus(tx.id, tx.status, isVirtual, virtualData);
        if (!result.success) {
          toast.error(result.error || "Não foi possível atualizar o status da transação.");
        } else {
          toast.success(result.newStatus === "paid" ? "Lançamento baixado com sucesso!" : "Lançamento marcado como pendente.");
        }
      } catch {
        toast.error("Erro inesperado ao atualizar o status.");
      } finally {
        setLoadingId(null);
      }
    });
  };

  const handleDelete = async (mode: "single" | "future" | "all" = "single") => {
    if (!transactionToDelete) return;
    setIsDeleting(true);

    const isVirtual = transactionToDelete.id < 0 && !transactionToDelete.isGroup;
    const fixedId = transactionToDelete.fixedTransactionId ?? undefined;
    const compMonth = transactionToDelete.invoiceMonth || transactionToDelete.competencyMonth;

    try {
      const result = await deleteTransaction(
        transactionToDelete.id,
        mode,
        isVirtual,
        fixedId,
        isVirtual ? transactionToDelete.dueDate || transactionToDelete.date : undefined,
        compMonth,
      );

      if (result && !result.success) {
        toast.error(result.error || "Erro ao excluir transação.");
      } else {
        toast.success("Transação excluída com sucesso!");
      }
    } catch {
      toast.error("Erro inesperado ao excluir transação.");
    } finally {
      setIsDeleting(false);
      setTransactionToDelete(null);
    }
  };

  const handleMarkAsPaid = async (tx: TransactionWithRelations) => {
    if (tx.isGroup && tx.creditCardId) {
      if (tx.status === "paid") {
        setLoadingId(tx.id);
        try {
          const res = await revertInvoicePayment(tx.creditCardId, tx.competencyMonth || "");
          if (res && "success" in res && !res.success) {
            toast.error("Erro ao estornar pagamento da fatura.");
          } else {
            toast.success("Pagamento da fatura estornado.");
          }
        } catch {
          toast.error("Erro ao estornar pagamento da fatura.");
        } finally {
          setLoadingId(null);
        }
      } else {
        setInvoiceToPay(tx);
        setInvoiceSelectedAccount("");
        setIsLoadingAccounts(true);
        getAccounts()
          .then((accs) => {
            setInvoiceAccounts(accs);
          })
          .catch(() => {
            toast.error("Não foi possível carregar as contas bancárias.");
          })
          .finally(() => {
            setIsLoadingAccounts(false);
          });
      }
      return;
    }

    handleToggleStatus(tx);
  };

  const getSource = (tx: TransactionWithRelations) => {
    if (tx.type === "credit_card_expense" && tx.creditCard) {
      return tx.creditCard.name;
    }
    if (tx.account) {
      return tx.account.name;
    }
    return "Geral";
  };

  const normalizedTransactions = useMemo(() => groupPairedTransfers(transactions), [transactions]);

  const categoriesData = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    normalizedTransactions.forEach((tx) => {
      const catName = tx.category?.name || "Sem Categoria";
      map.set(catName, (map.get(catName) || 0) + 1);
      total++;
    });
    return {
      total,
      list: Array.from(map.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [normalizedTransactions]);

  const displayedTransactions = useMemo(() => {
    let filteredTxs = normalizedTransactions;

    if (selectedCategory !== "Todas") {
      filteredTxs = filteredTxs.filter((tx) => (tx.category?.name || "Sem Categoria") === selectedCategory);
    }

    if (typeFilter !== "all") {
      filteredTxs = filteredTxs.filter((tx) => {
        if (typeFilter === "transfer") return tx.type === "transfer" || Boolean(tx.isTransferGroup);
        return tx.type === typeFilter;
      });
    }

    if (showOnlyPending) {
      filteredTxs = filteredTxs.filter((tx) => tx.status === "pending");
    }

    const trimmedQuery = searchQuery.trim().toLowerCase();
    if (trimmedQuery) {
      filteredTxs = filteredTxs.filter((tx) => {
        const descMatch = tx.description.toLowerCase().includes(trimmedQuery);
        const catMatch = tx.category?.name.toLowerCase().includes(trimmedQuery);
        const subMatch = tx.subcategory?.name.toLowerCase().includes(trimmedQuery);
        const accMatch =
          tx.account?.name.toLowerCase().includes(trimmedQuery) ||
          tx.originAccount?.name.toLowerCase().includes(trimmedQuery) ||
          tx.destinationAccount?.name.toLowerCase().includes(trimmedQuery);
        const cardMatch = tx.creditCard?.name.toLowerCase().includes(trimmedQuery);
        const groupMatch = groupCreditCards && tx.type === "credit_card_expense" && "fatura".includes(trimmedQuery);
        const amountMatch =
          String(tx.amount).includes(trimmedQuery) ||
          formatCurrency(Number(tx.amount)).toLowerCase().includes(trimmedQuery);
        return descMatch || catMatch || subMatch || accMatch || cardMatch || groupMatch || amountMatch;
      });
    }

    let processedTxs = filteredTxs;

    if (groupCreditCards) {
      const grouped = new Map<string, TransactionWithRelations & { _pendingCount: number; _paidCount: number }>();
      const otherTxs: TransactionWithRelations[] = [];

      filteredTxs.forEach((tx) => {
        if (tx.type === "credit_card_expense" && tx.creditCardId) {
          const groupKey = `${tx.creditCardId}`;
          if (!grouped.has(groupKey)) {
            let groupDate = tx.dueDate || tx.date || "";

            const cardDueDay = tx.creditCard?.dueDay;
            if (cardDueDay) {
              const invoiceMonthToUse = tx.invoiceMonth || tx.competencyMonth || "";
              groupDate = `${invoiceMonthToUse}-${String(cardDueDay).padStart(2, "0")}`;
            }

            grouped.set(groupKey, {
              id: -(
                tx.creditCardId * 10000 +
                parseInt((tx.invoiceMonth || tx.competencyMonth || "0").replace("-", ""), 10)
              ),
              isGroup: true,
              type: "expense",
              description: `Fatura: ${tx.creditCard?.name || "Cartão"}`,
              amount: 0,
              dueDate: groupDate,
              launchDate: groupDate,
              date: groupDate,
              status: tx.status,
              isFixed: null,
              installmentCurrent: null,
              installmentTotal: null,
              parentTransactionId: null,
              creditCardId: tx.creditCardId,
              competencyMonth: tx.competencyMonth,
              invoiceMonth: tx.invoiceMonth,
              creditCard: tx.creditCard,
              category: { id: 0, name: "Fatura" },
              _pendingCount: 0,
              _paidCount: 0,
            });
          }
          const group = grouped.get(groupKey)!;
          group.amount = Number(group.amount) + Number(tx.amount);
          if (tx.status === "pending") group._pendingCount++;
          else if (tx.status === "paid") group._paidCount++;
        } else {
          otherTxs.push(tx);
        }
      });

      for (const group of grouped.values()) {
        if (group._pendingCount > 0 && group._paidCount > 0) {
          group.status = "partial";
        } else if (group._pendingCount > 0) {
          group.status = "pending";
        } else if (group._paidCount > 0) {
          group.status = "paid";
        }
      }

      processedTxs = [...otherTxs, ...Array.from(grouped.values())];
    }

    return [...processedTxs].sort((a, b) => {
      if (sortBy === "date_desc") {
        return new Date(b.dueDate || b.date || 0).getTime() - new Date(a.dueDate || a.date || 0).getTime();
      }
      if (sortBy === "date_asc") {
        return new Date(a.dueDate || a.date || 0).getTime() - new Date(b.dueDate || b.date || 0).getTime();
      }
      if (sortBy === "amount_desc") {
        return Number(b.amount) - Number(a.amount);
      }
      if (sortBy === "amount_asc") {
        return Number(a.amount) - Number(b.amount);
      }
      return 0;
    });
  }, [normalizedTransactions, groupCreditCards, showOnlyPending, sortBy, selectedCategory, searchQuery, typeFilter]);

  const groupedTransactions = useMemo(() => {
    const groups: Record<string, TransactionWithRelations[]> = {};
    const order: string[] = [];

    displayedTransactions.forEach((tx) => {
      const dateKey = (tx.dueDate || tx.date || "").split("T")[0];
      if (!groups[dateKey]) {
        groups[dateKey] = [];
        order.push(dateKey);
      }
      groups[dateKey].push(tx);
    });

    return order.map((date) => ({
      date,
      transactions: groups[date],
    }));
  }, [displayedTransactions]);

  const hasActiveFilters =
    selectedCategory !== "Todas" ||
    showOnlyPending ||
    searchQuery.trim() !== "" ||
    typeFilter !== "all" ||
    !groupCreditCards;

  const clearAllFilters = () => {
    setSelectedCategory("Todas");
    setShowOnlyPending(false);
    setSearchQuery("");
    setTypeFilter("all");
    setGroupCreditCards(true);
  };

  return (
    <div className="space-y-5">
      {/* 1. Painel de Busca, Filtros e Ordenação */}
      <GlassCard level="glass" padding="default" className="space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Busca */}
          <div className="relative flex-1 min-w-0">
            <Search
              className="size-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por descrição, categoria, conta ou cartão..."
              aria-label="Buscar transações"
              className={cn("pl-10", searchQuery && "pr-10")}
            />
            {searchQuery ? (
              <IconButton
                type="button"
                aria-label="Limpar busca"
                size="xs"
                variant="ghost"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </IconButton>
            ) : null}
          </div>

          {/* Filtro por tipo + Ordenação */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 shrink-0">
            <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as TransactionTypeFilter)}>
              <SelectTrigger
                aria-label="Filtrar por tipo"
                className="w-full sm:w-[185px] whitespace-nowrap [&_[data-slot=select-value]]:truncate"
              >
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os tipos</SelectItem>
                <SelectItem value="expense">Despesas (Conta)</SelectItem>
                <SelectItem value="credit_card_expense">Cartão de Crédito</SelectItem>
                <SelectItem value="income">Receitas</SelectItem>
                <SelectItem value="transfer">Transferências</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
              <SelectTrigger
                id="sort-by"
                aria-label="Ordenar transações"
                className="w-full sm:w-[215px] whitespace-nowrap [&_[data-slot=select-value]]:truncate"
              >
                <SelectValue placeholder="Ordenar por" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date_desc">Data (Mais recente)</SelectItem>
                <SelectItem value="date_asc">Data (Mais antiga)</SelectItem>
                <SelectItem value="amount_desc">Valor (Maior)</SelectItem>
                <SelectItem value="amount_asc">Valor (Menor)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Linha secundária: Toggles e Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-2">
            <Label
              htmlFor="show-only-pending"
              className={cn(
                "inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer select-none border transition-[color,background-color,border-color] duration-150",
                showOnlyPending
                  ? "border-primary/45 bg-primary/14 text-foreground"
                  : "surface-base text-text-secondary hover:text-foreground hover:border-glass-border-interactive",
              )}
            >
              <Switch
                id="show-only-pending"
                size="sm"
                checked={showOnlyPending}
                onCheckedChange={setShowOnlyPending}
              />
              <span>Apenas pendentes</span>
            </Label>

            <Label
              htmlFor="group-cc"
              className={cn(
                "inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer select-none border transition-[color,background-color,border-color] duration-150",
                groupCreditCards
                  ? "border-primary/45 bg-primary/14 text-foreground"
                  : "surface-base text-text-secondary hover:text-foreground hover:border-glass-border-interactive",
              )}
            >
              <Switch
                id="group-cc"
                size="sm"
                checked={groupCreditCards}
                onCheckedChange={setGroupCreditCards}
              />
              <span>Agrupar faturas</span>
            </Label>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <span className="text-xs text-text-secondary tabular-financial">
              {displayedTransactions.length} {displayedTransactions.length === 1 ? "resultado" : "resultados"}
            </span>
            {hasActiveFilters ? (
              <Button type="button" variant="ghost" size="xs" onClick={clearAllFilters} className="gap-1.5">
                <RotateCcw className="size-3.5" />
                Limpar filtros
              </Button>
            ) : null}
          </div>
        </div>

        {/* Chips horizontais de Categorias */}
        {categoriesData.list.length > 0 ? (
          <div className="flex overflow-x-auto gap-2 pt-1 scrollbar-hide">
            <button
              type="button"
              onClick={() => setSelectedCategory("Todas")}
              data-selected={selectedCategory === "Todas" || undefined}
              className={cn(
                "inline-flex items-center justify-center rounded-full shrink-0 h-8 px-3.5 text-xs font-medium border cursor-pointer select-none transition-[color,background-color,border-color,box-shadow] duration-150 tabular-financial",
                selectedCategory === "Todas"
                  ? "bg-primary/18 text-primary border-primary/45 shadow-[var(--shadow-aurora-glow)]"
                  : "surface-base text-text-secondary hover:text-foreground hover:border-glass-border-interactive",
              )}
            >
              Todas ({categoriesData.total})
            </button>

            {categoriesData.list.map(([catName, count]) => {
              const isSelected = selectedCategory === catName;
              return (
                <button
                  key={catName}
                  type="button"
                  onClick={() => setSelectedCategory(catName)}
                  data-selected={isSelected || undefined}
                  className={cn(
                    "inline-flex items-center justify-center rounded-full shrink-0 h-8 px-3.5 text-xs font-medium border cursor-pointer select-none transition-[color,background-color,border-color,box-shadow] duration-150 tabular-financial",
                    isSelected
                      ? "bg-primary/18 text-primary border-primary/45 shadow-[var(--shadow-aurora-glow)]"
                      : "surface-base text-text-secondary hover:text-foreground hover:border-glass-border-interactive",
                  )}
                >
                  {catName} ({count})
                </button>
              );
            })}
          </div>
        ) : null}
      </GlassCard>

      {/* 2. Listagem Agrupada por Data (Alta Densidade em surface-base) */}
      {displayedTransactions.length === 0 ? (
        <EmptyState
          surface="glass"
          icon={<Receipt className="size-5 text-text-secondary" />}
          title="Nenhuma transação encontrada"
          description={
            hasActiveFilters
              ? "Nenhum lançamento corresponde aos filtros aplicados nesta competência."
              : "Não há lançamentos registrados para este período."
          }
          action={
            hasActiveFilters ? (
              <Button type="button" variant="glass" onClick={clearAllFilters}>
                Limpar filtros
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {groupedTransactions.map((group) => (
            <section key={group.date} className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  {formatGroupDateHeader(group.date)}
                </h3>
                <span className="text-xs text-text-secondary tabular-financial">
                  {group.transactions.length}{" "}
                  {group.transactions.length === 1 ? "lançamento" : "lançamentos"}
                </span>
              </div>

              <div className="surface-base rounded-2xl overflow-hidden divide-y divide-border/60">
                {group.transactions.map((tx) => {
                  const isTransferGroup = Boolean(tx.isTransferGroup);
                  const isIncome =
                    !isTransferGroup &&
                    (tx.type === "income" || (tx.type === "transfer" && tx.description.includes("(Entrada)")));
                  const isPaid = tx.status === "paid";
                  const isPartial = tx.status === "partial";
                  const isInstallment = Boolean(tx.installmentTotal && tx.installmentTotal > 1);
                  const isFixed = Boolean(tx.fixedTransactionId || tx.isFixed);

                  const formattedAmount = isTransferGroup
                    ? formatCurrency(Number(tx.amount))
                    : `${isIncome ? "+" : "-"}${formatCurrency(Math.abs(Number(tx.amount)))}`;

                  const launchDateLabel =
                    tx.launchDate && !tx.isGroup
                      ? `Lançado em ${format(parseISO(tx.launchDate.split("T")[0]), "dd/MM/yyyy")}`
                      : null;

                  return (
                    <div
                      key={tx.id}
                      onClick={() => {
                        if (!tx.isGroup) {
                          setViewingTransaction(tx);
                        }
                      }}
                      className={cn(
                        "group flex items-center justify-between gap-3 px-3 sm:px-4 py-3 transition-[background-color] duration-150",
                        !tx.isGroup && "cursor-pointer hover:bg-surface-elevated/75",
                        isTransferGroup && "bg-info-soft/10 hover:bg-info-soft/20",
                      )}
                    >
                      {/* Esquerda: Botão de Status + Conteúdo Principal */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <UnifiedTransactionStatusButton
                          tx={tx}
                          isLoading={isPending && loadingId === tx.id}
                          onToggle={handleMarkAsPaid}
                        />

                        <div className="flex flex-col min-w-0 flex-1 gap-1">
                          {/* Linha 1: Título + Badges legíveis (>= 12px) */}
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            <span className="text-sm sm:text-[15px] font-semibold leading-snug text-foreground truncate max-w-full">
                              {tx.description}
                            </span>

                            {isPaid ? (
                              <Badge
                                variant={isTransferGroup ? "info" : "success"}
                                className="h-5 px-2 text-xs"
                              >
                                {isTransferGroup ? "Transferido" : isIncome ? "Recebido" : "Pago"}
                              </Badge>
                            ) : isPartial ? (
                              <Badge variant="warning" className="h-5 px-2 text-xs">
                                Parcial
                              </Badge>
                            ) : (
                              <Badge variant="warning" className="h-5 px-2 text-xs">
                                Pendente
                              </Badge>
                            )}

                            {isTransferGroup ? (
                              <Badge variant="info" className="h-5 px-2 text-xs">
                                <ArrowRightLeft className="size-3" />
                                Transferência
                              </Badge>
                            ) : null}

                            {tx.isGroup ? (
                              <Badge variant="lavender" className="h-5 px-2 text-xs">
                                <CreditCard className="size-3" />
                                Fatura
                              </Badge>
                            ) : null}

                            {isInstallment ? (
                              <Badge variant="info" className="h-5 px-2 text-xs tabular-financial">
                                <Layers className="size-3" />
                                {tx.installmentCurrent}/{tx.installmentTotal}
                              </Badge>
                            ) : null}

                            {isFixed && !tx.isGroup ? (
                              <Badge variant="warning" className="h-5 px-2 text-xs">
                                <Repeat className="size-3" />
                                Fixa
                              </Badge>
                            ) : null}
                          </div>

                          {/* Linha 2: Fluxo de Contas / Origem • Categoria • Data de Lançamento */}
                          {isTransferGroup ? (
                            <div className="flex items-center gap-2 flex-wrap text-xs text-text-secondary min-w-0">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-surface-interactive border border-border text-foreground truncate max-w-[140px] sm:max-w-[200px]">
                                {tx.originAccount?.name || "Conta Origem"}
                              </span>
                              <ArrowRight className="size-3.5 text-info shrink-0" aria-hidden="true" />
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-info-soft border border-info-border text-info truncate max-w-[140px] sm:max-w-[200px]">
                                {tx.destinationAccount?.name || "Conta Destino"}
                              </span>
                              {launchDateLabel ? (
                                <span className="text-text-secondary tabular-financial">• {launchDateLabel}</span>
                              ) : null}
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 flex-wrap text-xs text-text-secondary min-w-0">
                              <span className="font-medium text-foreground/85 truncate max-w-[160px] sm:max-w-none">
                                {getSource(tx)}
                              </span>
                              <span className="text-text-muted" aria-hidden="true">
                                •
                              </span>
                              <span className="inline-flex items-center gap-1 truncate max-w-[180px] sm:max-w-none">
                                {tx.category?.icon ? (
                                  <CategoryIcon name={tx.category.icon} className="size-3.5 text-text-secondary shrink-0" />
                                ) : null}
                                <span className="truncate">{tx.category?.name || "Geral"}</span>
                                {tx.subcategory?.name ? (
                                  <span className="text-text-secondary truncate">/ {tx.subcategory.name}</span>
                                ) : null}
                              </span>
                              {launchDateLabel ? (
                                <>
                                  <span className="text-text-muted hidden sm:inline" aria-hidden="true">
                                    •
                                  </span>
                                  <span className="text-text-secondary tabular-financial hidden sm:inline">
                                    {launchDateLabel}
                                  </span>
                                </>
                              ) : null}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Direita: Valor Semântico Tabular + Ações com alvo >= 32px/36px */}
                      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        <span
                          className={cn(
                            "text-sm sm:text-base font-semibold text-right tracking-tight tabular-financial whitespace-nowrap",
                            isTransferGroup ? "text-info" : isIncome ? "text-income" : "text-expense",
                          )}
                        >
                          {formattedAmount}
                        </span>

                        {!tx.isGroup ? (
                          <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                            <IconButton
                              type="button"
                              aria-label="Editar transação"
                              tooltip="Editar"
                              variant="ghost"
                              size="sm"
                              onClick={() => setTransactionToEdit(tx)}
                              className="size-9 sm:size-8 text-text-secondary hover:text-foreground"
                            >
                              <Pencil className="size-4" />
                            </IconButton>
                            <IconButton
                              type="button"
                              aria-label="Excluir transação"
                              tooltip="Excluir"
                              variant="ghost"
                              size="sm"
                              onClick={() => setTransactionToDelete(tx)}
                              className="size-9 sm:size-8 text-text-secondary hover:text-expense hover:bg-expense-soft"
                            >
                              <Trash2 className="size-4" />
                            </IconButton>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Details Dialog */}
      <TransactionDetailsDialog
        transaction={viewingTransaction}
        open={!!viewingTransaction}
        onOpenChange={(open) => !open && setViewingTransaction(null)}
        onEdit={() => {
          if (viewingTransaction) setTransactionToEdit(viewingTransaction);
        }}
        onDelete={() => {
          if (viewingTransaction) setTransactionToDelete(viewingTransaction);
        }}
      />

      {/* Edit Dialog */}
      <EditTransactionDialog
        transaction={transactionToEdit}
        open={!!transactionToEdit}
        onOpenChange={(open) => !open && setTransactionToEdit(null)}
      />

      {/* Delete Alert */}
      <AlertDialog open={!!transactionToDelete} onOpenChange={(open) => !open && setTransactionToDelete(null)}>
        <AlertDialogContent className="sm:max-w-[540px]">
          {transactionToDelete && transactionToDelete.fixedTransactionId ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir transação fixa?</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta é uma transação fixa recorrente. Escolha como deseja excluir: apenas este mês, desta competência
                  em diante (preservando meses anteriores) ou todas as pendentes da recorrência.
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
          ) : transactionToDelete && transactionToDelete.installmentTotal && transactionToDelete.installmentTotal > 1 ? (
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

      {/* Pay Grouped Invoice Dialog */}
      <AlertDialog
        open={!!invoiceToPay}
        onOpenChange={(open) => {
          if (!open) {
            setInvoiceToPay(null);
            setInvoiceSelectedAccount("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Pagar Fatura</AlertDialogTitle>
            <AlertDialogDescription>
              Confirme o pagamento da fatura <strong className="text-foreground">{invoiceToPay?.description}</strong>. O
              valor de{" "}
              <strong className="text-foreground tabular-financial">
                {formatCurrency(Number(invoiceToPay?.amount ?? 0))}
              </strong>{" "}
              será debitado da conta selecionada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="invoice-account" className="text-field-label">
                Conta Bancária de Origem
              </Label>
              {isLoadingAccounts ? (
                <div className="flex items-center gap-2 text-sm text-text-secondary py-2">
                  <Loader2 className="size-4 animate-spin text-primary" />
                  <span>Carregando contas...</span>
                </div>
              ) : (
                <Select value={invoiceSelectedAccount} onValueChange={setInvoiceSelectedAccount}>
                  <SelectTrigger id="invoice-account" className="w-full">
                    <SelectValue placeholder="Selecione uma conta" />
                  </SelectTrigger>
                  <SelectContent>
                    {invoiceAccounts.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id.toString()}>
                        <span className="tabular-financial">
                          {acc.name} ({formatCurrency(Number(acc.currentBalance ?? 0))})
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPayingInvoice}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async (e) => {
                e.preventDefault();
                if (!invoiceToPay?.creditCardId || !invoiceSelectedAccount || !invoiceToPay?.competencyMonth) return;
                setIsPayingInvoice(true);
                try {
                  const result = await payFullInvoice(
                    invoiceToPay.creditCardId,
                    invoiceToPay.competencyMonth,
                    invoiceSelectedAccount,
                  );
                  if (result.success) {
                    toast.success("Fatura paga com sucesso!");
                    setInvoiceToPay(null);
                    setInvoiceSelectedAccount("");
                  } else {
                    toast.error(result.error || "Erro ao pagar fatura.");
                  }
                } catch {
                  toast.error("Erro inesperado ao pagar fatura.");
                } finally {
                  setIsPayingInvoice(false);
                }
              }}
              disabled={!invoiceSelectedAccount || isPayingInvoice || isLoadingAccounts}
            >
              {isPayingInvoice ? "Pagando..." : "Confirmar Pagamento"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
