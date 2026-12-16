"use client";

import { deleteTransaction } from "@/app/actions/transactions";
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
import { CurrencyInput } from "@/components/ui/currency-input";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { orderByMostUsedCategory } from "@/lib/category-utils";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { ArrowDown, ArrowUp, ArrowUpDown, Edit, Search, Trash, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { TransactionStatusToggle } from "./transaction-status-toggle";

interface CategoryOption {
  id: number;
  name: string;
  type?: string;
  icon?: string | null;
  subcategories?: {
    id: number;
    name: string;
    categoryId: number;
  }[];
}

interface Transaction {
  id: number;
  date?: string;
  dueDate?: string;
  launchDate?: string;
  description: string;
  amount: string | number;
  status: string;
  type: string;
  categoryId?: number | null;
  subcategoryId?: number | null;
  accountId?: number | null;
  creditCardId?: number | null;
  category?: { id?: number; name: string; icon?: string | null } | null;
  subcategory?: { id?: number; name: string; categoryId?: number } | null;
  competencyMonth?: string;
  fixedTransactionId?: string | null;
  installmentTotal?: number | null;
}

const normalizeText = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function InvoiceTransactionList({
  transactions,
  categories = [],
}: {
  transactions: Transaction[];
  categories?: CategoryOption[];
}) {
  const [sortField, setSortField] = useState<"date" | "description" | "amount">("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [viewingTransaction, setViewingTransaction] = useState<Transaction | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [transactionToDelete, setTransactionToDelete] = useState<Transaction | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Filters state
  const [searchQuery, setSearchQuery] = useState("");
  const [minAmount, setMinAmount] = useState<number>(0);
  const [maxAmount, setMaxAmount] = useState<number>(0);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>("all");

  const availableCategories = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        icon?: string | null;
        subcategories: Map<string, { id: string; name: string; categoryName: string }>;
      }
    >();

    for (const cat of categories) {
      if (cat.type && cat.type !== "expense") continue;
      const catId = String(cat.id);
      const subMap = new Map<string, { id: string; name: string; categoryName: string }>();
      if (cat.subcategories) {
        for (const sub of cat.subcategories) {
          subMap.set(String(sub.id), { id: String(sub.id), name: sub.name, categoryName: cat.name });
        }
      }
      map.set(catId, {
        id: catId,
        name: cat.name,
        icon: cat.icon,
        subcategories: subMap,
      });
    }

    for (const tx of transactions) {
      if (tx.categoryId && tx.category) {
        const catId = String(tx.categoryId);
        if (!map.has(catId)) {
          map.set(catId, {
            id: catId,
            name: tx.category.name,
            icon: tx.category.icon,
            subcategories: new Map(),
          });
        }
        const catEntry = map.get(catId)!;
        if (tx.subcategoryId && tx.subcategory) {
          const subId = String(tx.subcategoryId);
          if (!catEntry.subcategories.has(subId)) {
            catEntry.subcategories.set(subId, {
              id: subId,
              name: tx.subcategory.name,
              categoryName: catEntry.name,
            });
          }
        }
      }
    }

    return orderByMostUsedCategory(Array.from(map.values()), transactions);
  }, [categories, transactions]);

  const availableSubcategories = useMemo(() => {
    if (selectedCategory !== "all") {
      const cat = availableCategories.find((c) => c.id === selectedCategory);
      if (!cat) return [];
      return Array.from(cat.subcategories.values()).sort((a, b) => a.name.localeCompare(b.name));
    }

    const allSubs: { id: string; name: string; categoryName: string }[] = [];
    for (const cat of availableCategories) {
      for (const sub of cat.subcategories.values()) {
        allSubs.push(sub);
      }
    }
    return allSubs.sort((a, b) => a.name.localeCompare(b.name) || a.categoryName.localeCompare(b.categoryName));
  }, [availableCategories, selectedCategory]);

  const handleCategoryChange = (value: string) => {
    setSelectedCategory(value);
    setSelectedSubcategory("all");
  };

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    minAmount > 0 ||
    maxAmount > 0 ||
    selectedCategory !== "all" ||
    selectedSubcategory !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setMinAmount(0);
    setMaxAmount(0);
    setSelectedCategory("all");
    setSelectedSubcategory("all");
  };

  const handleDelete = async (mode: "single" | "future" | "all" = "single") => {
    if (!transactionToDelete) return;
    setIsDeleting(true);

    const isVirtual = transactionToDelete.id < 0;
    const fixedId = transactionToDelete.fixedTransactionId ?? undefined;
    const compMonth = transactionToDelete.competencyMonth;

    const result = await deleteTransaction(
      transactionToDelete.id,
      mode,
      isVirtual,
      fixedId,
      isVirtual ? transactionToDelete.dueDate : undefined,
      compMonth,
    );

    if (result && !result.success && result.error) {
      toast.error(result.error);
    } else if (result?.success) {
      toast.success("Despesa excluída com sucesso!");
    }

    setIsDeleting(false);
    setTransactionToDelete(null);
  };

  const filteredTransactions = useMemo(() => {
    const normalizedQuery = normalizeText(searchQuery.trim());

    return transactions.filter((tx) => {
      if (normalizedQuery) {
        const normalizedDesc = normalizeText(tx.description || "");
        if (!normalizedDesc.includes(normalizedQuery)) {
          return false;
        }
      }

      if (selectedCategory !== "all") {
        if (String(tx.categoryId ?? "") !== selectedCategory) {
          return false;
        }
      }

      if (selectedSubcategory !== "all") {
        if (String(tx.subcategoryId ?? "") !== selectedSubcategory) {
          return false;
        }
      }

      const absAmount = Math.abs(Number(tx.amount));
      if (minAmount > 0 && absAmount < minAmount) {
        return false;
      }
      if (maxAmount > 0 && absAmount > maxAmount) {
        return false;
      }

      return true;
    });
  }, [transactions, searchQuery, selectedCategory, selectedSubcategory, minAmount, maxAmount]);

  const sortedTransactions = useMemo(() => {
    return [...filteredTransactions].sort((a, b) => {
      let comparison = 0;
      if (sortField === "date") {
        const dateA = new Date(a.launchDate || a.dueDate || a.date || 0).getTime();
        const dateB = new Date(b.launchDate || b.dueDate || b.date || 0).getTime();
        comparison = dateA - dateB;
      } else if (sortField === "description") {
        comparison = a.description.localeCompare(b.description);
      } else if (sortField === "amount") {
        comparison = Number(a.amount) - Number(b.amount);
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });
  }, [filteredTransactions, sortField, sortOrder]);

  const filteredTotalAmount = useMemo(() => {
    return filteredTransactions.reduce((acc, tx) => {
      return acc + Number(tx.amount);
    }, 0);
  }, [filteredTransactions]);

  const handleSort = (field: "date" | "description" | "amount") => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const renderSortIcon = (field: "date" | "description" | "amount") => {
    if (sortField !== field) return <ArrowUpDown className="ml-1.5 size-3.5 text-text-muted" />;
    return sortOrder === "asc" ? (
      <ArrowUp className="ml-1.5 size-3.5 text-primary" />
    ) : (
      <ArrowDown className="ml-1.5 size-3.5 text-primary" />
    );
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "-";
    const parts = dateStr.split("T")[0].split("-");
    if (parts.length >= 3) {
      return `${parts[2]}/${parts[1]}`;
    }
    return dateStr;
  };

  return (
    <>
      <GlassCard level="base" padding="sm" className="mb-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Pesquisa por nome */}
          <div className="space-y-1.5">
            <Label htmlFor="invoice-search" className="text-field-label">
              Pesquisar por nome
            </Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted pointer-events-none" />
              <Input
                id="invoice-search"
                type="text"
                placeholder="Buscar descrição..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-9"
              />
              {searchQuery && (
                <IconButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpar busca"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-text-secondary hover:text-foreground"
                >
                  <X className="size-3.5" />
                </IconButton>
              )}
            </div>
          </div>

          {/* Categoria */}
          <div className="space-y-1.5">
            <Label htmlFor="invoice-category" className="text-field-label">
              Categoria
            </Label>
            <Select value={selectedCategory} onValueChange={handleCategoryChange}>
              <SelectTrigger id="invoice-category" className="w-full">
                <SelectValue placeholder="Todas as categorias" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as categorias</SelectItem>
                {availableCategories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    <div className="flex items-center gap-2">
                      <CategoryIcon name={cat.icon || "Tag"} className="size-4 text-text-secondary shrink-0" />
                      <span className="truncate">{cat.name}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Subcategoria */}
          <div className="space-y-1.5">
            <Label htmlFor="invoice-subcategory" className="text-field-label">
              Subcategoria
            </Label>
            <Select
              value={selectedSubcategory}
              onValueChange={setSelectedSubcategory}
              disabled={availableSubcategories.length === 0}
            >
              <SelectTrigger id="invoice-subcategory" className="w-full">
                <SelectValue placeholder="Todas as subcategorias" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as subcategorias</SelectItem>
                {availableSubcategories.map((sub) => (
                  <SelectItem key={sub.id} value={sub.id}>
                    {selectedCategory === "all" ? `${sub.name} (${sub.categoryName})` : sub.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Faixa de Valor */}
          <div className="space-y-1.5">
            <Label className="text-field-label">Faixa de valor</Label>
            <div className="grid grid-cols-2 gap-2">
              <CurrencyInput
                name="minAmount"
                value={minAmount}
                onValueChange={setMinAmount}
                placeholder="Mínimo"
                aria-label="Valor mínimo"
              />
              <CurrencyInput
                name="maxAmount"
                value={maxAmount}
                onValueChange={setMaxAmount}
                placeholder="Máximo"
                aria-label="Valor máximo"
              />
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/60 text-xs text-text-secondary">
            <span className="tabular-financial">
              Exibindo <strong className="text-foreground">{sortedTransactions.length}</strong> de{" "}
              <strong className="text-foreground">{transactions.length}</strong> despesas • Total filtrado:{" "}
              <strong className="text-foreground">{formatCurrency(filteredTotalAmount)}</strong>
            </span>
            <Button type="button" variant="ghost" size="xs" onClick={clearFilters} className="gap-1">
              <X className="size-3.5" />
              Limpar filtros
            </Button>
          </div>
        )}
      </GlassCard>

      {sortedTransactions.length === 0 ? (
        <EmptyState
          icon={<Search className="size-5 text-text-secondary" />}
          title="Nenhuma despesa encontrada"
          description="Nenhuma despesa corresponde aos filtros selecionados nesta fatura."
          surface="transparent"
          size="sm"
          action={
            hasActiveFilters ? (
              <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                Limpar filtros
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="surface-base rounded-2xl overflow-hidden">
          <Table>
            <TableHeader className="bg-surface-elevated/55">
              <TableRow className="hover:bg-transparent">
                <TableHead className="cursor-pointer px-1.5 sm:px-4" onClick={() => handleSort("date")}>
                  <div className="flex items-center">Data {renderSortIcon("date")}</div>
                </TableHead>
                <TableHead className="cursor-pointer px-1.5 sm:px-4" onClick={() => handleSort("description")}>
                  <div className="flex items-center">Descrição {renderSortIcon("description")}</div>
                </TableHead>
                <TableHead className="cursor-pointer px-1.5 sm:px-4" onClick={() => handleSort("amount")}>
                  <div className="flex items-center">Valor {renderSortIcon("amount")}</div>
                </TableHead>
                <TableHead className="text-right px-1.5 sm:px-4">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedTransactions.map((tx) => {
                const amountVal = Number(tx.amount);
                const isCreditOrPaid = amountVal < 0 || tx.status === "paid";

                return (
                  <TableRow
                    key={tx.id}
                    onClick={() => setViewingTransaction(tx)}
                    className="cursor-pointer"
                  >
                    <TableCell className="tabular-financial font-medium text-text-secondary whitespace-nowrap px-1.5 sm:px-4 py-2.5 sm:py-3.5 text-xs sm:text-sm">
                      {formatDate(tx.launchDate || tx.dueDate || tx.date || "")}
                    </TableCell>
                    <TableCell className="min-w-0 max-w-[125px] sm:max-w-[280px] px-1.5 sm:px-4 py-2.5 sm:py-3.5 whitespace-normal">
                      <div className="flex flex-col gap-1 overflow-hidden">
                        <span
                          className="font-medium text-foreground truncate text-xs sm:text-sm leading-snug"
                          title={tx.description}
                        >
                          {tx.description}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant="lavender"
                            className="h-5 px-1.5 sm:px-2 text-xs max-w-[130px] sm:max-w-[160px] justify-start overflow-hidden"
                            title={tx.category?.name || "Sem categoria"}
                          >
                            <span className="truncate">{tx.category?.name || "Sem categoria"}</span>
                          </Badge>
                          {tx.subcategory?.name && (
                            <Badge
                              variant="secondary"
                              className="hidden sm:inline-flex h-5 px-2 text-xs max-w-[180px] justify-start overflow-hidden"
                              title={tx.subcategory.name}
                            >
                              <span className="truncate">{tx.subcategory.name}</span>
                            </Badge>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell
                      className={cn(
                        "tabular-financial font-semibold text-xs sm:text-sm px-1.5 sm:px-4 py-2.5 sm:py-3.5",
                        isCreditOrPaid ? "text-income" : "text-expense",
                      )}
                    >
                      {formatCurrency(amountVal)}
                    </TableCell>
                    <TableCell
                      className="text-right px-1.5 sm:px-4 py-2.5 sm:py-3.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-end gap-0.5 sm:gap-1.5">
                        <TransactionStatusToggle transactionId={tx.id} initialStatus={tx.status} />
                        <IconButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Editar ${tx.description}`}
                          tooltip="Editar"
                          onClick={() => setEditingTransaction(tx)}
                        >
                          <Edit className="size-4" />
                        </IconButton>
                        <IconButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Excluir ${tx.description}`}
                          tooltip="Excluir"
                          onClick={() => setTransactionToDelete(tx)}
                          className="text-text-secondary hover:bg-expense-soft hover:text-expense"
                        >
                          <Trash className="size-4" />
                        </IconButton>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <TransactionDetailsDialog
        transaction={viewingTransaction}
        open={!!viewingTransaction}
        onOpenChange={(open) => !open && setViewingTransaction(null)}
        onEdit={() => {
          if (viewingTransaction) setEditingTransaction(viewingTransaction);
        }}
        onDelete={() => {
          if (viewingTransaction) setTransactionToDelete(viewingTransaction);
        }}
      />

      <EditTransactionDialog
        transaction={editingTransaction}
        open={!!editingTransaction}
        onOpenChange={(open) => !open && setEditingTransaction(null)}
      />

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
                    handleDelete("single");
                  }}
                  disabled={isDeleting}
                >
                  Apenas esta
                </AlertDialogAction>
                <AlertDialogAction
                  variant="outline"
                  onClick={(e) => {
                    e.preventDefault();
                    handleDelete("future");
                  }}
                  disabled={isDeleting}
                >
                  Desta competência em diante
                </AlertDialogAction>
                <AlertDialogAction
                  variant="destructive"
                  onClick={(e) => {
                    e.preventDefault();
                    handleDelete("all");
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
                    handleDelete("single");
                  }}
                  disabled={isDeleting}
                >
                  Apenas esta
                </AlertDialogAction>
                <AlertDialogAction
                  variant="destructive"
                  onClick={(e) => {
                    e.preventDefault();
                    handleDelete("future");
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
                    handleDelete("single");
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
