"use client";

import type { BudgetPillar } from "@/app/actions/budgets";
import { CategoryIcon } from "@/components/category-icon";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { IconButton } from "@/components/ui/icon-button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  roundCurrency,
  validateAllocationToIncome,
  type BudgetIncomeSource,
  type BudgetPlanItem,
} from "@/lib/budget-planner-utils";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { AlertCircle, Banknote, Heart, Link2Off, Sparkles, Target, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface BudgetItemDetailsSheetProps {
  item: BudgetPlanItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIncomes: BudgetIncomeSource[];
  allItems: BudgetPlanItem[];
  onUpdateItem: (
    itemKey: string,
    updates: {
      amount: number;
      pillar: BudgetPillar;
      incomeSourceId: string | null;
    },
  ) => void;
  onDeleteItem?: (item: BudgetPlanItem) => void;
}

interface BudgetItemDetailsFormProps {
  item: BudgetPlanItem;
  selectedIncomes: BudgetIncomeSource[];
  allItems: BudgetPlanItem[];
  onUpdateItem: (
    itemKey: string,
    updates: {
      amount: number;
      pillar: BudgetPillar;
      incomeSourceId: string | null;
    },
  ) => void;
  onDeleteItem?: (item: BudgetPlanItem) => void;
  onClose: () => void;
}

function BudgetItemDetailsForm({
  item,
  selectedIncomes,
  allItems,
  onUpdateItem,
  onDeleteItem,
  onClose,
}: BudgetItemDetailsFormProps) {
  const [amount, setAmount] = useState<number | undefined>(item.amount);
  const [pillar, setPillar] = useState<BudgetPillar>(item.pillar);
  const [incomeSourceId, setIncomeSourceId] = useState<string>(item.incomeSourceId ?? "__none__");

  const targetIncomeId = incomeSourceId === "__none__" ? null : incomeSourceId;
  const candidateAmount = amount && amount > 0 ? roundCurrency(amount) : 0;

  const validation = validateAllocationToIncome(
    item.itemKey,
    candidateAmount,
    targetIncomeId,
    selectedIncomes,
    allItems,
  );

  const currentLinkedIncome = selectedIncomes.find((inc) => inc.id === item.incomeSourceId);
  const utilizationPercent = candidateAmount > 0 ? (item.consumed / candidateAmount) * 100 : item.percent;

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();

    if (!candidateAmount || candidateAmount <= 0) {
      toast.error("Informe um valor orçado maior que zero.");
      return;
    }

    if (!validation.valid) {
      toast.error(validation.reason || "Capacidade insuficiente na receita selecionada.");
      return;
    }

    onUpdateItem(item.itemKey, {
      amount: candidateAmount,
      pillar,
      incomeSourceId: targetIncomeId,
    });
    toast.success("Item atualizado no planejador!");
    onClose();
  };

  const handleUnlinkNow = () => {
    setIncomeSourceId("__none__");
    onUpdateItem(item.itemKey, {
      amount: candidateAmount > 0 ? candidateAmount : item.amount,
      pillar,
      incomeSourceId: null,
    });
    toast.info(`"${item.label}" movido para Categorias sem receita vinculada.`);
    onClose();
  };

  return (
    <form onSubmit={handleApply} className="flex flex-col flex-1 justify-between overflow-hidden">
      <div className="space-y-5 px-4 sm:px-5 py-4 overflow-y-auto flex-1">
        {/* Identificação da Categoria / Subcategoria */}
        <div className="surface-base rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 border border-primary/30">
              <CategoryIcon name={item.categoryIcon || item.categoryName} className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs text-text-secondary block truncate">
                {item.subcategoryName ? `Categoria: ${item.categoryName}` : "Categoria Principal"}
              </span>
              <h4 className="text-section-title text-foreground truncate">{item.label}</h4>
            </div>
          </div>

          {/* Informações de Consumo do Mês */}
          <div className="pt-2.5 border-t border-border/60 space-y-2">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-text-secondary">Consumo no período:</span>
              <span className="font-semibold text-foreground tabular-financial">
                {formatCurrency(item.consumed)} / {formatCurrency(candidateAmount || item.amount)}{" "}
                <span className="text-text-secondary font-normal">({formatPercentage(utilizationPercent, 0)})</span>
              </span>
            </div>
            <Progress
              value={Math.min(100, Math.max(0, utilizationPercent))}
              variant={utilizationPercent >= 100 ? "expense" : utilizationPercent >= 75 ? "warning" : "income"}
              className="h-1.5"
            />
            <div className="flex items-center justify-between text-xs text-text-secondary tabular-financial">
              <span>Efetivado: {formatCurrency(item.effective)}</span>
              <span>Pendente / Fatura: {formatCurrency(item.pending)}</span>
            </div>
          </div>
        </div>

        {/* Status atual de vínculo com receita */}
        <div className="space-y-2">
          <Label className="text-field-label">Receita Vinculada (Origem do Recurso)</Label>
          <div className="surface-base flex items-center justify-between gap-2 rounded-xl p-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Banknote className="size-4 text-income shrink-0" />
              <span className="truncate font-medium text-foreground">
                {currentLinkedIncome
                  ? `Atualmente em: ${currentLinkedIncome.name}`
                  : "Sem receita vinculada (Bandeja externa)"}
              </span>
            </div>
            {item.incomeSourceId && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={handleUnlinkNow}
                className="text-warning hover:text-warning hover:bg-warning-soft shrink-0 gap-1"
              >
                <Link2Off className="size-3.5" />
                Desvincular
              </Button>
            )}
          </div>

          <Select value={incomeSourceId} onValueChange={setIncomeSourceId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Selecione uma receita de destino..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Sem receita vinculada (Bandeja externa)</SelectItem>
              {selectedIncomes.map((inc) => {
                const otherAllocated = allItems
                  .filter((i) => i.itemKey !== item.itemKey && i.incomeSourceId === inc.id)
                  .reduce((acc, curr) => acc + curr.amount, 0);
                const avail = roundCurrency(Math.max(0, inc.amount - otherAllocated));
                const fits = candidateAmount <= avail + 0.005;

                return (
                  <SelectItem key={inc.id} value={inc.id}>
                    {inc.name} — Livre: {formatCurrency(avail)}
                    {!fits ? " (Capacidade insuficiente)" : ""}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>

          {!validation.valid && (
            <div className="flex items-start gap-2 rounded-xl bg-expense-soft border border-expense-border p-3 text-xs text-expense">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{validation.reason}</span>
            </div>
          )}
        </div>

        {/* Edição do Valor Orçado */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="sheet-budget-amount" className="text-field-label">
              Valor Orçado no Mês (R$)
            </Label>
            {targetIncomeId && (
              <span className="text-xs text-text-secondary tabular-financial">
                Capacidade:{" "}
                <strong className="text-income">{formatCurrency(validation.remainingCapacity)}</strong>
              </span>
            )}
          </div>
          <CurrencyInput
            id="sheet-budget-amount"
            name="amount"
            value={amount}
            onValueChange={setAmount}
            inputSize="lg"
            placeholder="R$ 0,00"
            className="text-xl font-bold text-center"
            required
          />
        </div>

        {/* Seleção de Pilar */}
        <div className="space-y-2">
          <Label className="text-field-label">Pilar (Zero-Based Budgeting)</Label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              aria-pressed={pillar === "needs"}
              onClick={() => setPillar("needs")}
              className={cn(
                "flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-[color,background-color,border-color,box-shadow] duration-180 cursor-pointer gap-1.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35",
                pillar === "needs"
                  ? "border-primary bg-primary/15 text-primary ring-1 ring-primary/35"
                  : "surface-base text-text-secondary hover:text-foreground hover:border-glass-border-elevated",
              )}
            >
              <Heart className="size-4" />
              <span className="text-xs font-semibold leading-tight">Necessidades</span>
            </button>

            <button
              type="button"
              aria-pressed={pillar === "lifestyle"}
              onClick={() => setPillar("lifestyle")}
              className={cn(
                "flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-[color,background-color,border-color,box-shadow] duration-180 cursor-pointer gap-1.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35",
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
                "flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-[color,background-color,border-color,box-shadow] duration-180 cursor-pointer gap-1.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35",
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
      </div>

      {/* Ações do Painel */}
      <SheetFooter className="flex-row items-center gap-2">
        {item.budgetId && onDeleteItem && (
          <IconButton
            type="button"
            variant="destructive"
            size="lg"
            aria-label="Excluir este limite orçamentário"
            tooltip="Excluir limite"
            onClick={() => onDeleteItem(item)}
          >
            <Trash2 className="size-4" />
          </IconButton>
        )}
        <Button type="button" variant="outline" size="lg" onClick={onClose} className="flex-1">
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="default"
          size="lg"
          disabled={!validation.valid || !candidateAmount || candidateAmount <= 0}
          className="flex-1"
        >
          Aplicar no Mapa
        </Button>
      </SheetFooter>
    </form>
  );
}

export function BudgetItemDetailsSheet({
  item,
  open,
  onOpenChange,
  selectedIncomes,
  allItems,
  onUpdateItem,
  onDeleteItem,
}: BudgetItemDetailsSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 gap-0 flex flex-col">
        <SheetHeader className="pr-12">
          <SheetTitle>Detalhes e Alocação do Orçamento</SheetTitle>
          <SheetDescription>
            Ajuste o valor orçado, o pilar ou escolha a receita fixa que financiará esta categoria.
          </SheetDescription>
        </SheetHeader>

        {open && item && (
          <BudgetItemDetailsForm
            key={`${item.itemKey}-${item.amount}-${item.incomeSourceId ?? "none"}-${item.pillar}`}
            item={item}
            selectedIncomes={selectedIncomes}
            allItems={allItems}
            onUpdateItem={onUpdateItem}
            onDeleteItem={onDeleteItem}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
