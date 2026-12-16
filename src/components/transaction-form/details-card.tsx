import { QuickCategoryDialog } from "@/components/quick-category-dialog";
import { type TransactionTab } from "@/components/transaction-theme";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { orderByMostUsedCategory } from "@/lib/category-utils";
import { ReceiptText } from "lucide-react";
import React from "react";
import { AccountSelect } from "./account-select";
import { Field, GlassCard } from "./glass-card";
import { type Account, type Category, type Subcategory, type TransactionFormErrors } from "./types";

export interface DetailsCardProps {
  tab: TransactionTab;
  description: string;
  onDescriptionChange: (value: string) => void;
  categoryId: string;
  onCategoryChange: (value: string) => void;
  categories: Category[];
  selectedCategory: Category | undefined;
  subcategoryId: string;
  onSubcategoryChange: (value: string) => void;
  subcategories: Subcategory[];
  accounts: Account[];
  originId: string;
  onOriginChange: (value: string) => void;
  destinationId: string;
  onDestinationChange: (value: string) => void;
  onQuickCategoryCreated: (categoryId: string, subcategoryId: string) => void;
  errors?: TransactionFormErrors;
}

export const DetailsCard = React.memo(function DetailsCard({
  tab,
  description,
  onDescriptionChange,
  categoryId,
  onCategoryChange,
  categories,
  selectedCategory,
  subcategoryId,
  onSubcategoryChange,
  subcategories,
  accounts,
  originId,
  onOriginChange,
  destinationId,
  onDestinationChange,
  onQuickCategoryCreated,
  errors,
}: DetailsCardProps) {
  const orderedCategories = React.useMemo(() => orderByMostUsedCategory(categories), [categories]);

  return (
    <GlassCard className="space-y-4">
      <Field label="Descrição" required fieldName="description" error={errors?.description}>
        <div className="relative">
          <ReceiptText className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-text-muted pointer-events-none" />
          <Input
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            inputSize="lg"
            state={errors?.description ? "error" : "default"}
            aria-invalid={Boolean(errors?.description) || undefined}
            placeholder={
              tab === "expense"
                ? "Ex: Supermercado, Almoço..."
                : tab === "income"
                  ? "Ex: Salário, Rendimentos..."
                  : "Ex: PIX entre contas..."
            }
            className="pl-10"
          />
        </div>
      </Field>

      {tab !== "transfer" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Categoria" required fieldName="categoryId" error={errors?.categoryId}>
            <div className="flex items-center gap-2">
              <Select value={categoryId} onValueChange={onCategoryChange}>
                <SelectTrigger
                  aria-invalid={Boolean(errors?.categoryId) || undefined}
                  className="w-full flex-1 h-11"
                >
                  <SelectValue placeholder="Selecionar" />
                </SelectTrigger>
                <SelectContent className="z-[120]">
                  {orderedCategories.map((item: Category) => (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <QuickCategoryDialog
                type={tab === "income" ? "income" : "expense"}
                triggerClassName="size-11"
                onSuccess={onQuickCategoryCreated}
              />
            </div>
          </Field>

          <Field label="Subcategoria" required fieldName="subcategoryId" error={errors?.subcategoryId}>
            <div className="flex items-center gap-2">
              <Select value={subcategoryId} onValueChange={onSubcategoryChange} disabled={!categoryId}>
                <SelectTrigger
                  aria-invalid={Boolean(errors?.subcategoryId) || undefined}
                  className="w-full flex-1 h-11"
                >
                  <SelectValue placeholder="Selecionar" />
                </SelectTrigger>
                <SelectContent className="z-[120]">
                  {subcategories.map((item) => (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {categoryId ? (
                <QuickCategoryDialog
                  type={tab === "income" ? "income" : "expense"}
                  isSubcategoryMode={true}
                  parentCategoryId={categoryId}
                  parentCategoryName={selectedCategory?.name}
                  triggerClassName="size-11"
                  onSuccess={onQuickCategoryCreated}
                />
              ) : null}
            </div>
          </Field>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field
            label="Conta de origem (Sai)"
            required
            fieldName="originId"
            error={errors?.originId}
            className="min-w-0"
          >
            <AccountSelect
              value={originId}
              onChange={onOriginChange}
              accounts={accounts}
              invalid={Boolean(errors?.originId)}
            />
          </Field>
          <Field
            label="Conta de destino (Entra)"
            required
            fieldName="destinationId"
            error={errors?.destinationId}
            className="min-w-0"
          >
            <AccountSelect
              value={destinationId}
              onChange={onDestinationChange}
              accounts={accounts}
              invalid={Boolean(errors?.destinationId)}
            />
          </Field>
        </div>
      )}
    </GlassCard>
  );
});
