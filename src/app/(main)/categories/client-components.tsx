"use client";

import { createCategory } from "@/app/actions/categories";
import { CATEGORY_ICONS_LIST } from "@/components/category-icon";
import { NATURE_META, SELECTABLE_NATURES } from "@/components/consumption-intelligence/constants";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isDefaultConsumptionNature, type DefaultConsumptionNature } from "@/lib/consumption-types";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

export function AddCategoryDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [name, setName] = useState("");
  const [selectedIcon, setSelectedIcon] = useState("Tag");
  const [selectedType, setSelectedType] = useState<"income" | "expense">("expense");
  const [selectedNature, setSelectedNature] = useState<string>("__none__");

  const resetForm = () => {
    setName("");
    setSelectedIcon("Tag");
    setSelectedType("expense");
    setSelectedNature("__none__");
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Informe um nome para a categoria.");
      return;
    }

    setIsPending(true);
    const nature: DefaultConsumptionNature | null =
      selectedType === "expense" && isDefaultConsumptionNature(selectedNature) ? selectedNature : null;

    const res = await createCategory(trimmedName, selectedType, selectedIcon, nature);
    setIsPending(false);

    if (res.success) {
      toast.success(`Categoria "${trimmedName}" criada com sucesso!`);
      setOpen(false);
      resetForm();
      router.refresh();
    } else {
      toast.error(res.error || "Erro ao criar categoria.");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen && !isPending) {
          resetForm();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="default" className="w-full sm:w-auto">
          <Plus className="size-4" />
          Nova Categoria
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nova Categoria</DialogTitle>
          <DialogDescription>
            Defina nome, tipo, ícone e natureza padrão para classificar seus lançamentos.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-1.5">
            <Label htmlFor="category-name" className="text-field-label">
              Nome da Categoria
            </Label>
            <Input
              id="category-name"
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              disabled={isPending}
              placeholder="Ex: Moradia, Salário..."
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="category-type" className="text-field-label">
              Tipo
            </Label>
            <Select
              name="type"
              value={selectedType}
              onValueChange={(val) => setSelectedType(val === "income" ? "income" : "expense")}
              disabled={isPending}
              required
            >
              <SelectTrigger id="category-type" className="w-full">
                <SelectValue placeholder="Selecione o tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="expense">Despesa</SelectItem>
                <SelectItem value="income">Receita</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {selectedType === "expense" && (
            <div className="grid gap-1.5">
              <Label htmlFor="category-nature" className="text-field-label">
                Natureza de Consumo (Padrão)
              </Label>
              <Select value={selectedNature} onValueChange={setSelectedNature} disabled={isPending}>
                <SelectTrigger id="category-nature" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Não definido</SelectItem>
                  {SELECTABLE_NATURES.map((nat) => (
                    <SelectItem key={nat} value={nat}>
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
            </div>
          )}

          <div className="grid gap-1.5">
            <Label className="text-field-label">Ícone</Label>
            <div className="surface-base grid grid-cols-6 gap-1.5 rounded-xl p-2.5 max-h-[176px] overflow-y-auto">
              {CATEGORY_ICONS_LIST.map(({ name: iconName, Icon }) => {
                const isSelected = selectedIcon === iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setSelectedIcon(iconName)}
                    aria-label={`Ícone ${iconName}`}
                    aria-pressed={isSelected}
                    disabled={isPending}
                    className={cn(
                      "flex items-center justify-center rounded-xl border p-2 cursor-pointer transition-[background-color,border-color,color] duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/35",
                      isSelected
                        ? "border-primary/50 bg-primary/18 text-primary shadow-[var(--shadow-aurora-glow)]"
                        : "border-transparent bg-transparent text-text-secondary hover:bg-surface-interactive hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" isLoading={isPending} disabled={isPending}>
              {isPending ? "Salvando..." : "Salvar Categoria"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
