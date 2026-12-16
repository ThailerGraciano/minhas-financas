"use client";

import { deleteBudgetLimit, saveBudgetLimit, type BudgetPillar } from "@/app/actions/budgets";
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
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  roundCurrency,
  validateAllocationToIncome,
  type BudgetIncomeSource,
  type BudgetPlanItem,
} from "@/lib/budget-planner-utils";
import { orderByMostUsedCategory } from "@/lib/category-utils";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { AlertCircle, Heart, Save, Sparkles, Target, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

export interface BudgetEditTarget {
  id?: number;
  categoryId: number;
  categoryName?: string;
  subcategoryId?: number | null;
  subcategoryName?: string;
  amount: number;
  pillar: BudgetPillar;
  incomeSourceId?: string | null;
}

interface BudgetLimitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  month: string;
  freeBalance: number;
  categories: Array<{
    id: number;
    name: string;
    subcategories: Array<{ id: number; name: string }>;
  }>;
  selectedIncomes?: BudgetIncomeSource[];
  allItems?: BudgetPlanItem[];
  editTarget?: BudgetEditTarget | null;
  onSuccess?: () => void;
}

interface BudgetLimitFormProps {
  month: string;
  freeBalance: number;
  categories: Array<{
    id: number;
    name: string;
    subcategories: Array<{ id: number; name: string }>;
  }>;
  selectedIncomes: BudgetIncomeSource[];
  allItems: BudgetPlanItem[];
  editTarget?: BudgetEditTarget | null;
  onClose: () => void;
  onSuccess?: () => void;
}

function BudgetLimitForm({
  month,
  freeBalance,
  categories,
  selectedIncomes,
  allItems,
  editTarget,
  onClose,
  onSuccess,
}: BudgetLimitFormProps) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const orderedCategories = useMemo(
    () => orderByMostUsedCategory(categories, allItems.map((item) => ({ categoryId: item.categoryId }))),
    [categories, allItems],
  );

  const [categoryId, setCategoryId] = useState<string>(
    editTarget ? String(editTarget.categoryId) : orderedCategories[0] ? String(orderedCategories[0].id) : "",
  );
  const [subcategoryId, setSubcategoryId] = useState<string>(
    editTarget?.subcategoryId ? String(editTarget.subcategoryId) : "all",
  );
  const [amount, setAmount] = useState<number | undefined>(
    editTarget?.amount && editTarget.amount > 0 ? editTarget.amount : undefined,
  );
  const [pillar, setPillar] = useState<BudgetPillar>(editTarget?.pillar || "needs");
  const [incomeSourceId, setIncomeSourceId] = useState<string>(editTarget?.incomeSourceId ?? "__none__");

  const selectedCategory = categories.find((c) => String(c.id) === categoryId);
  const availableSubcategories = selectedCategory?.subcategories || [];

  const currentItemKey = subcategoryId === "all" ? `cat:${categoryId}` : `sub:${subcategoryId}`;
  const targetIncomeId = incomeSourceId === "__none__" ? null : incomeSourceId;
  const candidateAmount = amount && amount > 0 ? roundCurrency(amount) : 0;

  const validation = validateAllocationToIncome(
    currentItemKey,
    candidateAmount,
    targetIncomeId,
    selectedIncomes,
    allItems,
  );

  const handleCategoryChange = (newCatId: string) => {
    setCategoryId(newCatId);
    setSubcategoryId("all");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!categoryId) {
      toast.error("Selecione uma categoria principal.");
      return;
    }

    if (!amount || amount <= 0) {
      toast.error("Informe um valor de limite válido.");
      return;
    }

    if (!validation.valid) {
      toast.error(validation.reason || "Capacidade insuficiente na receita selecionada.");
      return;
    }

    setIsPending(true);

    const res = await saveBudgetLimit({
      id: editTarget?.id,
      categoryId: Number(categoryId),
      subcategoryId: subcategoryId === "all" ? null : Number(subcategoryId),
      amount,
      pillar,
      month,
      incomeSourceId: targetIncomeId,
    });

    setIsPending(false);

    if (res.success) {
      toast.success("Limite orçamentário salvo com sucesso!");
      onClose();
      router.refresh();
      if (onSuccess) onSuccess();
    } else {
      toast.error(res.error || "Erro ao salvar orçamento.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!editTarget?.id) return;

    setIsPending(true);
    const res = await deleteBudgetLimit(editTarget.id);
    setIsPending(false);

    if (res.success) {
      toast.success("Orçamento removido com sucesso!");
      setConfirmDeleteOpen(false);
      onClose();
      router.refresh();
      if (onSuccess) onSuccess();
    } else {
      toast.error(res.error || "Erro ao remover orçamento.");
    }
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Categoria Principal */}
        <div className="space-y-1.5">
          <Label className="text-field-label">Categoria Principal</Label>
          <Select value={categoryId} onValueChange={handleCategoryChange} disabled={Boolean(editTarget?.id)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Selecione a categoria..." />
            </SelectTrigger>
            <SelectContent>
              {orderedCategories.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Subcategoria */}
        <div className="space-y-1.5">
          <Label className="text-field-label">Subcategoria</Label>
          <Select value={subcategoryId} onValueChange={setSubcategoryId} disabled={Boolean(editTarget?.id)}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Selecione..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as subcategorias (Teto Global Pai)</SelectItem>
              {availableSubcategories.map((sc) => (
                <SelectItem key={sc.id} value={String(sc.id)}>
                  {sc.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Receita de Origem (Opcional) */}
        {selectedIncomes.length > 0 && (
          <div className="space-y-1.5">
            <Label className="text-field-label">Vincular a uma Receita Fixa (Opcional)</Label>
            <Select value={incomeSourceId} onValueChange={setIncomeSourceId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Sem receita vinculada..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Sem receita vinculada (Bandeja externa)</SelectItem>
                {selectedIncomes.map((inc) => {
                  const otherAllocated = allItems
                    .filter((i) => i.itemKey !== currentItemKey && i.incomeSourceId === inc.id)
                    .reduce((acc, curr) => acc + curr.amount, 0);
                  const avail = roundCurrency(Math.max(0, inc.amount - otherAllocated));
                  return (
                    <SelectItem key={inc.id} value={inc.id}>
                      {inc.name} — Disponível: {formatCurrency(avail)}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            {!validation.valid && (
              <div className="flex items-start gap-2 rounded-xl bg-expense-soft border border-expense-border p-2.5 text-xs text-expense">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{validation.reason}</span>
              </div>
            )}
          </div>
        )}

        {/* Valor Mensal (R$) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="dialog-budget-amount" className="text-field-label">
              Teto de Gasto Mensal (R$)
            </Label>
            <span className="text-xs text-text-secondary tabular-financial">
              Saldo previsto:{" "}
              <strong className={cn("font-semibold", freeBalance >= 0 ? "text-income" : "text-expense")}>
                {formatCurrency(freeBalance)}
              </strong>
            </span>
          </div>
          <CurrencyInput
            id="dialog-budget-amount"
            name="amount"
            value={amount}
            onValueChange={setAmount}
            inputSize="lg"
            placeholder="R$ 0,00"
            className="text-xl font-bold text-center"
            required
            autoFocus
          />
        </div>

        {/* Seleção de Pilar (Zero-Based Budgeting) */}
        <div className="space-y-1.5">
          <Label className="text-field-label">Pilar (Zero-Based Budgeting)</Label>
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              aria-pressed={pillar === "needs"}
              onClick={() => setPillar("needs")}
              className={cn(
                "flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-[color,background-color,border-color,box-shadow] duration-180 cursor-pointer gap-1.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35",
                pillar === "needs"
                  ? "border-primary bg-primary/15 text-primary ring-1 ring-primary/35"
                  : "surface-base text-text-secondary hover:text-foreground hover:border-glass-border-elevated",
              )}
            >
              <Heart className="size-4" />
              <span className="text-xs font-semibold leading-tight">Necessidades Fixas</span>
            </button>

            <button
              type="button"
              aria-pressed={pillar === "lifestyle"}
              onClick={() => setPillar("lifestyle")}
              className={cn(
                "flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-[color,background-color,border-color,box-shadow] duration-180 cursor-pointer gap-1.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35",
                pillar === "lifestyle"
                  ? "border-warning bg-warning-soft text-warning ring-1 ring-warning-border"
                  : "surface-base text-text-secondary hover:text-foreground hover:border-glass-border-elevated",
              )}
            >
              <Sparkles className="size-4" />
              <span className="text-xs font-semibold leading-tight">Estilo de Vida</span>
            </button>

            <button
              type="button"
              aria-pressed={pillar === "goals"}
              onClick={() => setPillar("goals")}
              className={cn(
                "flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-[color,background-color,border-color,box-shadow] duration-180 cursor-pointer gap-1.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35",
                pillar === "goals"
                  ? "border-income bg-income-soft text-income ring-1 ring-income-border"
                  : "surface-base text-text-secondary hover:text-foreground hover:border-glass-border-elevated",
              )}
            >
              <Target className="size-4" />
              <span className="text-xs font-semibold leading-tight">Metas & Aportes</span>
            </button>
          </div>
        </div>

        {/* Botões de Ação */}
        <DialogFooter className="flex-row items-center gap-2 pt-3">
          {editTarget?.id && (
            <IconButton
              type="button"
              variant="destructive"
              size="lg"
              aria-label="Excluir limite orçamentário"
              tooltip="Excluir limite"
              onClick={() => setConfirmDeleteOpen(true)}
              disabled={isPending}
            >
              <Trash2 className="size-4" />
            </IconButton>
          )}
          <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={isPending} className="flex-1">
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="default"
            size="lg"
            isLoading={isPending}
            disabled={isPending || !validation.valid}
            className="flex-1 gap-1.5"
          >
            {!isPending && <Save className="size-4" />}
            {isPending ? "Salvando..." : "Salvar Orçamento"}
          </Button>
        </DialogFooter>
      </form>

      <AlertDialog
        open={confirmDeleteOpen}
        onOpenChange={(open) => {
          if (!open && !isPending) setConfirmDeleteOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover limite orçamentário</AlertDialogTitle>
            <AlertDialogDescription>
              Deseja realmente remover este limite orçamentário? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isPending}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
            >
              {isPending ? "Removendo..." : "Remover"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function BudgetLimitDialog({
  open,
  onOpenChange,
  month,
  freeBalance,
  categories,
  selectedIncomes = [],
  allItems = [],
  editTarget,
  onSuccess,
}: BudgetLimitDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{editTarget?.id ? "Editar Limite Orçamentário" : "Novo Limite Orçamentário"}</DialogTitle>
          <DialogDescription>
            Defina o teto de gastos no modelo Orçamento Base Zero para o mês selecionado.
          </DialogDescription>
        </DialogHeader>

        {open && (
          <BudgetLimitForm
            key={
              editTarget?.id
                ? `edit-${editTarget.id}`
                : `new-${editTarget?.categoryId || categories[0]?.id || 0}-${editTarget?.subcategoryId || "all"}`
            }
            month={month}
            freeBalance={freeBalance}
            categories={categories}
            selectedIncomes={selectedIncomes}
            allItems={allItems}
            editTarget={editTarget}
            onClose={() => onOpenChange(false)}
            onSuccess={onSuccess}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
