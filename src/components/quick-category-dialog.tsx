"use client";

import { createCategory, createSubcategory } from "@/app/actions/categories";
import { CATEGORY_ICONS_LIST } from "@/components/category-icon";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";
import { useState } from "react";

interface QuickCategoryDialogProps {
  type: "income" | "expense";
  onSuccess: (categoryId: string, subcategoryId: string) => void;
  isSubcategoryMode?: boolean;
  parentCategoryId?: string;
  parentCategoryName?: string;
  triggerClassName?: string;
}

export function QuickCategoryDialog({
  type,
  onSuccess,
  isSubcategoryMode,
  parentCategoryId,
  parentCategoryName,
  triggerClassName,
}: QuickCategoryDialogProps) {
  const [open, setOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState("");
  const [selectedIcon, setSelectedIcon] = useState("Tag");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsPending(true);
    setError("");

    const formData = new FormData(e.currentTarget);
    const subcategoryName = formData.get("subcategoryName") as string;

    if (isSubcategoryMode && parentCategoryId) {
      if (!subcategoryName || subcategoryName.trim() === "") {
        setError("O nome da subcategoria é obrigatório");
        setIsPending(false);
        return;
      }

      const subRes = await createSubcategory(subcategoryName.trim(), parentCategoryId);
      if (!subRes.success || !subRes.subcategory) {
        setError(subRes.error || "Erro ao criar subcategoria");
        setIsPending(false);
        return;
      }

      setIsPending(false);
      setOpen(false);
      onSuccess(parentCategoryId, String(subRes.subcategory.id));
      return;
    }

    const name = formData.get("name") as string;

    // 1. Create the category
    const res = await createCategory(name, type, selectedIcon);

    if (!res.success || !res.category) {
      setError(res.error || "Erro ao criar categoria");
      setIsPending(false);
      return;
    }

    const newCategoryId = res.category.id;
    let newSubcategoryId = "";

    // 2. Optionally create the subcategory if provided
    if (subcategoryName && subcategoryName.trim() !== "" && subcategoryName.trim().toLowerCase() !== "geral") {
      const subRes = await createSubcategory(subcategoryName.trim(), String(newCategoryId));
      if (subRes.success && subRes.subcategory) {
        newSubcategoryId = String(subRes.subcategory.id);
      }
    }

    setIsPending(false);
    setOpen(false);
    setSelectedIcon("Tag");
    onSuccess(String(newCategoryId), newSubcategoryId);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <IconButton
          type="button"
          variant="outline"
          size="default"
          aria-label={isSubcategoryMode ? "Nova subcategoria" : "Nova categoria"}
          className={cn(
            "shrink-0 rounded-xl border-dashed border-border hover:border-glass-border-interactive text-text-secondary hover:text-foreground",
            triggerClassName,
          )}
        >
          <Plus className="size-4" />
        </IconButton>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[440px] z-[200]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{isSubcategoryMode ? "Nova Subcategoria" : "Nova Categoria"}</DialogTitle>
            <DialogDescription>
              {isSubcategoryMode
                ? "Crie uma subcategoria vinculada à categoria selecionada."
                : "Crie rapidamente uma categoria para esta transação."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="quick-category-name" className="text-field-label">
                Nome da Categoria
              </Label>
              <Input
                id="quick-category-name"
                name="name"
                required={!isSubcategoryMode}
                disabled={isSubcategoryMode}
                defaultValue={isSubcategoryMode ? parentCategoryName : ""}
                placeholder="Ex: Casa, Lazer..."
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="quick-subcategory-name" className="text-field-label">
                {isSubcategoryMode ? "Nome da Subcategoria" : "Subcategoria (Opcional)"}
              </Label>
              <Input
                id="quick-subcategory-name"
                name="subcategoryName"
                required={isSubcategoryMode}
                placeholder="Ex: Aluguel, Cinema..."
              />
              {!isSubcategoryMode && (
                <p className="text-helper">
                  Se deixado em branco, a transação usará a subcategoria &quot;Geral&quot;.
                </p>
              )}
            </div>

            {!isSubcategoryMode && (
              <div className="grid gap-2">
                <Label className="text-field-label">Ícone</Label>
                <div className="surface-base grid grid-cols-6 gap-1.5 rounded-2xl p-2.5 max-h-[176px] overflow-y-auto">
                  {CATEGORY_ICONS_LIST.map(({ name, Icon }) => {
                    const isSelected = selectedIcon === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setSelectedIcon(name)}
                        aria-label={`Ícone ${name}`}
                        aria-pressed={isSelected}
                        title={name}
                        className={cn(
                          "flex aspect-square items-center justify-center rounded-xl border cursor-pointer outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.96]",
                          isSelected
                            ? "bg-primary/18 border-glass-border-selected text-primary shadow-[var(--shadow-aurora-glow)]"
                            : "border-transparent bg-transparent text-text-secondary hover:bg-surface-interactive/75 hover:text-foreground",
                        )}
                      >
                        <Icon className="size-4" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {error && (
              <div className="rounded-xl bg-expense-soft border border-expense-border px-3 py-2 text-xs font-medium text-expense">
                {error}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="submit" isLoading={isPending} disabled={isPending}>
              {isPending
                ? "Criando..."
                : isSubcategoryMode
                  ? "Criar Subcategoria"
                  : "Criar Categoria"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
