"use client";

import {
  createSubcategory,
  deleteCategory,
  deleteSubcategory,
  toggleCategoryPrediction,
  toggleSubcategoryPrediction,
  updateCategoryIcon,
  updateCategoryName,
  updateSubcategoryName,
} from "@/app/actions/categories";
import { updateCategoryDefaultConsumptionNature } from "@/app/actions/consumption-intelligence";
import { CATEGORY_ICONS_LIST, CategoryIcon } from "@/components/category-icon";
import { NATURE_META, SELECTABLE_NATURES } from "@/components/consumption-intelligence/constants";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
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
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { isDefaultConsumptionNature, type DefaultConsumptionNature } from "@/lib/consumption-types";
import { cn } from "@/lib/utils";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export type Subcategory = {
  id: number;
  name: string;
  isPredictable: boolean;
  defaultConsumptionNature: DefaultConsumptionNature | null;
};

export type Category = {
  id: number;
  name: string;
  icon: string;
  type: string;
  isPredictable: boolean;
  defaultConsumptionNature: DefaultConsumptionNature | null;
  subcategories: Subcategory[];
};

type DeleteTarget =
  | { kind: "category"; id: number; name: string }
  | { kind: "subcategory"; id: number; name: string };

export function CategoryTree({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res =
        deleteTarget.kind === "category"
          ? await deleteCategory(deleteTarget.id)
          : await deleteSubcategory(deleteTarget.id);

      if (!res.success) {
        toast.error(
          res.error ||
            (deleteTarget.kind === "category"
              ? "Erro ao excluir categoria."
              : "Erro ao excluir subcategoria."),
        );
        return;
      }

      toast.success(
        deleteTarget.kind === "category"
          ? `Categoria "${deleteTarget.name}" excluída.`
          : `Subcategoria "${deleteTarget.name}" excluída.`,
      );
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Card variant="glass" className="p-3 sm:p-4">
        <Accordion type="multiple" className="w-full space-y-2.5">
          {categories.map((category) => (
            <CategoryAccordionItem
              key={category.id}
              category={category}
              onRequestDelete={(target) => setDeleteTarget(target)}
            />
          ))}
        </Accordion>
      </Card>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isDeleting) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-expense">
              <Trash2 className="size-4" />
              {deleteTarget?.kind === "category" ? "Excluir categoria" : "Excluir subcategoria"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir{" "}
              <strong className="text-foreground">{deleteTarget?.name}</strong>? Esta ação não poderá ser
              desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
              disabled={isDeleting}
            >
              {isDeleting ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function CategoryAccordionItem({
  category,
  onRequestDelete,
}: {
  category: Category;
  onRequestDelete: (target: DeleteTarget) => void;
}) {
  const router = useRouter();
  const [isEditingName, setIsEditingName] = useState(false);
  const [name, setName] = useState(category.name);
  const [defaultNature, setDefaultNature] = useState<DefaultConsumptionNature | null>(
    category.defaultConsumptionNature,
  );
  const [prevCatNature, setPrevCatNature] = useState(category.defaultConsumptionNature);
  const [isPending, setIsPending] = useState(false);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  if (category.defaultConsumptionNature !== prevCatNature) {
    setPrevCatNature(category.defaultConsumptionNature);
    setDefaultNature(category.defaultConsumptionNature);
  }

  useEffect(() => {
    if (isEditingName && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isEditingName]);

  const handleSaveName = async () => {
    setIsEditingName(false);
    const trimmed = name.trim();
    if (trimmed !== category.name && trimmed !== "") {
      setIsPending(true);
      const res = await updateCategoryName(category.id, trimmed);
      setIsPending(false);
      if (!res.success) {
        setName(category.name);
        toast.error(res.error || "Erro ao atualizar nome da categoria.");
      } else {
        setName(trimmed);
        toast.success("Nome da categoria atualizado.");
        router.refresh();
      }
    } else {
      setName(category.name);
    }
  };

  const handleUpdateIcon = async (iconName: string) => {
    setIsPopoverOpen(false);
    setIsPending(true);
    const res = await updateCategoryIcon(category.id, iconName);
    setIsPending(false);
    if (!res.success) {
      toast.error(res.error || "Erro ao atualizar ícone.");
      return;
    }
    toast.success("Ícone atualizado.");
    router.refresh();
  };

  const handleTogglePrediction = async (checked: boolean) => {
    setIsPending(true);
    const res = await toggleCategoryPrediction(category.id, checked);
    setIsPending(false);
    if (!res.success) {
      toast.error(res.error || "Erro ao atualizar previsão.");
      return;
    }
    router.refresh();
  };

  const handleNatureChange = async (value: string) => {
    const nextNature = value === "__none__" ? null : isDefaultConsumptionNature(value) ? value : null;
    const prev = defaultNature;
    setDefaultNature(nextNature);
    setIsPending(true);
    const res = await updateCategoryDefaultConsumptionNature({
      categoryId: category.id,
      nature: nextNature,
    });
    setIsPending(false);
    if (!res.success) {
      setDefaultNature(prev);
      toast.error(res.error || "Erro ao atualizar natureza da categoria.");
      return;
    }
    toast.success(
      nextNature
        ? `Natureza padrão de "${category.name}" definida como ${NATURE_META[nextNature].label}.`
        : `Natureza padrão de "${category.name}" definida como Não definido.`,
    );
    router.refresh();
  };

  const isExpense = category.type === "expense";

  return (
    <AccordionItem
      value={category.id.toString()}
      className="surface-base rounded-2xl border border-border/80 px-3.5 sm:px-4 transition-[border-color,background-color] duration-180 hover:border-glass-border-interactive overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 py-3">
        {/* Ícone + Nome */}
        <div className="order-1 flex flex-1 items-center gap-2.5 min-w-0">
          <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Alterar ícone de ${category.name}`}
                className={cn(
                  "shrink-0 border",
                  isExpense
                    ? "border-expense-border bg-expense-soft/70 text-expense hover:bg-expense-soft hover:text-expense"
                    : "border-income-border bg-income-soft/70 text-income hover:bg-income-soft hover:text-income",
                )}
                isLoading={isPending}
                disabled={isPending}
                onClick={(e) => e.stopPropagation()}
              >
                <CategoryIcon name={category.icon} className="size-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-2.5" align="start" side="bottom">
              <div className="grid grid-cols-5 gap-1.5 max-h-48 overflow-y-auto">
                {CATEGORY_ICONS_LIST.map(({ name: iconName, Icon }) => {
                  const isCurrent = category.icon === iconName;
                  return (
                    <button
                      key={iconName}
                      type="button"
                      aria-label={`Selecionar ícone ${iconName}`}
                      onClick={() => void handleUpdateIcon(iconName)}
                      className={cn(
                        "flex items-center justify-center rounded-xl border p-2 cursor-pointer transition-[background-color,border-color,color] duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                        isCurrent
                          ? "border-primary/45 bg-primary/15 text-primary"
                          : "border-transparent text-text-secondary hover:bg-surface-interactive hover:text-foreground",
                      )}
                    >
                      <Icon className="size-4" />
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>

          {isEditingName ? (
            <Input
              ref={inputRef}
              inputSize="sm"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => void handleSaveName()}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSaveName();
                if (e.key === "Escape") {
                  setName(category.name);
                  setIsEditingName(false);
                }
              }}
              className="w-full max-w-[200px]"
              disabled={isPending}
            />
          ) : (
            <button
              type="button"
              className="text-left text-base font-semibold text-foreground cursor-text hover:bg-surface-interactive/70 px-2 py-0.5 rounded-lg transition-colors min-w-0 max-w-full whitespace-normal break-words leading-snug"
              onClick={(e) => {
                e.stopPropagation();
                setIsEditingName(true);
              }}
            >
              {name}
            </button>
          )}
        </div>

        {/* Trigger do Accordion (canto superior direito até que controles caibam em linha única) */}
        <div className={cn("order-2 shrink-0", isExpense ? "2xl:order-3" : "sm:order-3")}>
          <AccordionTrigger
            aria-label={`Expandir subcategorias de ${category.name}`}
            className="size-8 justify-center py-0 rounded-lg hover:bg-surface-interactive/60"
          />
        </div>

        {/* Controles da Categoria */}
        <div
          className={cn(
            "order-3 flex w-full flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-border/50 shrink-0",
            isExpense
              ? "2xl:order-2 2xl:w-auto 2xl:justify-end 2xl:gap-3 2xl:border-0 2xl:pt-0"
              : "sm:order-2 sm:w-auto sm:justify-end sm:gap-3 sm:border-0 sm:pt-0",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {isExpense && (
            <Select
              value={defaultNature ?? "__none__"}
              onValueChange={(val) => void handleNatureChange(val)}
              disabled={isPending}
            >
              <SelectTrigger
                size="sm"
                aria-label={`Natureza de consumo padrão de ${category.name}`}
                className={cn(
                  "min-w-[155px] flex-1 sm:flex-initial sm:w-[190px] font-medium",
                  defaultNature
                    ? NATURE_META[defaultNature].badgeClass
                    : "bg-input border-border text-text-secondary",
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__" className="text-xs text-text-secondary">
                  Não definido
                </SelectItem>
                {SELECTABLE_NATURES.map((nat) => (
                  <SelectItem key={nat} value={nat} className="text-xs">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="size-2 rounded-full shrink-0"
                        style={{ backgroundColor: NATURE_META[nat].dotColor }}
                      />
                      <span>{NATURE_META[nat].label}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <div className={cn("flex items-center gap-2.5 ml-auto", isExpense ? "2xl:ml-0" : "sm:ml-0")}>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <span className="text-xs font-medium text-text-secondary">Previsão</span>
              <Switch
                size="sm"
                checked={category.isPredictable}
                onCheckedChange={(checked) => void handleTogglePrediction(checked)}
                disabled={isPending}
              />
            </label>

            <IconButton
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Excluir categoria ${category.name}`}
              tooltip="Excluir categoria"
              className="text-expense/85 hover:text-expense hover:bg-expense-soft"
              onClick={() => onRequestDelete({ kind: "category", id: category.id, name: category.name })}
              disabled={isPending}
            >
              <Trash2 className="size-4" />
            </IconButton>
          </div>
        </div>
      </div>

      <AccordionContent className="pt-1 pb-3.5">
        <div className="border-t border-border/50 pt-3 pl-2 sm:pl-10 space-y-2.5">
          {category.subcategories && category.subcategories.length > 0 ? (
            <ul className="space-y-1.5">
              {category.subcategories.map((sub) => (
                <SubcategoryItem
                  key={sub.id}
                  subcategory={sub}
                  categoryId={category.id}
                  categoryType={category.type}
                  parentNature={defaultNature}
                  onRequestDelete={onRequestDelete}
                />
              ))}
            </ul>
          ) : (
            <p className="text-xs text-text-muted italic">Sem subcategorias cadastradas.</p>
          )}
          <QuickAddSubcategory categoryId={category.id} />
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}

function SubcategoryItem({
  subcategory,
  categoryId,
  categoryType,
  parentNature,
  onRequestDelete,
}: {
  subcategory: Subcategory;
  categoryId: number;
  categoryType: string;
  parentNature: DefaultConsumptionNature | null;
  onRequestDelete: (target: DeleteTarget) => void;
}) {
  const router = useRouter();
  const [isEditingName, setIsEditingName] = useState(false);
  const [name, setName] = useState(subcategory.name);
  const [subNature, setSubNature] = useState<DefaultConsumptionNature | null>(
    subcategory.defaultConsumptionNature,
  );
  const [prevSubNature, setPrevSubNature] = useState(subcategory.defaultConsumptionNature);
  const [isPending, setIsPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  if (subcategory.defaultConsumptionNature !== prevSubNature) {
    setPrevSubNature(subcategory.defaultConsumptionNature);
    setSubNature(subcategory.defaultConsumptionNature);
  }

  useEffect(() => {
    if (isEditingName && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isEditingName]);

  const handleSaveName = async () => {
    setIsEditingName(false);
    const trimmed = name.trim();
    if (trimmed !== subcategory.name && trimmed !== "") {
      setIsPending(true);
      const res = await updateSubcategoryName(subcategory.id, trimmed);
      setIsPending(false);
      if (!res.success) {
        setName(subcategory.name);
        toast.error(res.error || "Erro ao atualizar nome da subcategoria.");
      } else {
        setName(trimmed);
        toast.success("Subcategoria renomeada.");
        router.refresh();
      }
    } else {
      setName(subcategory.name);
    }
  };

  const handleTogglePrediction = async (checked: boolean) => {
    setIsPending(true);
    const res = await toggleSubcategoryPrediction(subcategory.id, checked);
    setIsPending(false);
    if (!res.success) {
      toast.error(res.error || "Erro ao atualizar previsão.");
      return;
    }
    router.refresh();
  };

  const handleNatureChange = async (value: string) => {
    const nextNature = value === "__inherit__" ? null : isDefaultConsumptionNature(value) ? value : null;
    const prev = subNature;
    setSubNature(nextNature);
    setIsPending(true);
    const res = await updateCategoryDefaultConsumptionNature({
      categoryId,
      subcategoryId: subcategory.id,
      nature: nextNature,
    });
    setIsPending(false);
    if (!res.success) {
      setSubNature(prev);
      toast.error(res.error || "Erro ao atualizar natureza da subcategoria.");
      return;
    }
    toast.success(
      nextNature
        ? `"${subcategory.name}" definida como ${NATURE_META[nextNature].label}.`
        : `"${subcategory.name}" herdará a natureza da categoria pai.`,
    );
    router.refresh();
  };

  const effectiveNature = subNature ?? parentNature;
  const inheritLabel = parentNature
    ? `Herdar (${NATURE_META[parentNature].shortLabel})`
    : "Herdar (Não definido)";

  return (
    <li className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-border/60 bg-background/45 px-3 py-2 transition-colors hover:bg-surface-elevated/60 hover:border-border">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <span className="size-1.5 rounded-full bg-text-muted shrink-0" aria-hidden="true" />
        {isEditingName ? (
          <Input
            ref={inputRef}
            inputSize="sm"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void handleSaveName()}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleSaveName();
              if (e.key === "Escape") {
                setName(subcategory.name);
                setIsEditingName(false);
              }
            }}
            className="w-full max-w-[200px]"
            disabled={isPending}
          />
        ) : (
          <button
            type="button"
            className="text-left text-sm font-medium text-foreground cursor-text hover:bg-surface-interactive/70 px-1.5 py-0.5 rounded-md transition-colors min-w-0 max-w-full whitespace-normal break-words leading-snug"
            onClick={() => setIsEditingName(true)}
          >
            {name}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
        {categoryType === "expense" && (
          <Select
            value={subNature ?? "__inherit__"}
            onValueChange={(val) => void handleNatureChange(val)}
            disabled={isPending}
          >
            <SelectTrigger
              size="sm"
              aria-label={`Natureza de consumo de ${subcategory.name}`}
              className={cn(
                "min-w-[145px] flex-1 sm:flex-initial sm:w-[170px] font-medium",
                subNature
                  ? NATURE_META[subNature].badgeClass
                  : effectiveNature
                    ? "bg-input border-border text-foreground/85"
                    : "bg-input border-border text-text-secondary",
              )}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__inherit__" className="text-xs text-text-secondary">
                {inheritLabel}
              </SelectItem>
              {SELECTABLE_NATURES.map((nat) => (
                <SelectItem key={nat} value={nat} className="text-xs">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: NATURE_META[nat].dotColor }}
                    />
                    <span>{NATURE_META[nat].label}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <div className="flex items-center gap-2 ml-auto sm:ml-0">
          <Switch
            size="sm"
            aria-label={`Incluir ${subcategory.name} na previsão`}
            checked={subcategory.isPredictable}
            onCheckedChange={(checked) => void handleTogglePrediction(checked)}
            disabled={isPending}
          />
          <IconButton
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Excluir subcategoria ${subcategory.name}`}
            tooltip="Excluir subcategoria"
            className="text-expense/80 hover:text-expense hover:bg-expense-soft"
            onClick={() =>
              onRequestDelete({ kind: "subcategory", id: subcategory.id, name: subcategory.name })
            }
            isLoading={isPending}
            disabled={isPending}
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>
      </div>
    </li>
  );
}

function QuickAddSubcategory({ categoryId }: { categoryId: number }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [isPending, setIsPending] = useState(false);

  const handleAdd = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setIsPending(true);
    const res = await createSubcategory(trimmed, categoryId.toString());
    setIsPending(false);
    if (res.success) {
      setName("");
      toast.success(`Subcategoria "${trimmed}" adicionada!`);
      router.refresh();
    } else {
      toast.error(res.error || "Erro ao adicionar subcategoria.");
    }
  };

  return (
    <div className="flex items-center gap-2 pt-1 w-full max-w-sm">
      <Input
        inputSize="sm"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void handleAdd();
          }
        }}
        placeholder="Nova subcategoria... + Enter"
        disabled={isPending}
      />
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="shrink-0"
        onClick={() => void handleAdd()}
        isLoading={isPending}
        disabled={isPending || !name.trim()}
        aria-label="Adicionar subcategoria"
      >
        <Plus className="size-3.5" />
        <span className="sr-only sm:not-sr-only">Adicionar</span>
      </Button>
    </div>
  );
}
