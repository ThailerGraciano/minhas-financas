"use client";

import { saveAllocationSettings } from "@/app/actions/allocations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatPercentage } from "@/lib/format-currency";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Settings2, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

const allocationSchema = z.object({
  baseKeepAmount: z.number().min(0, "O valor deve ser maior ou igual a zero"),
  rules: z.array(
    z.object({
      id: z.string().optional(),
      name: z.string().min(1, "O nome é obrigatório"),
      percentage: z.number().min(0, "Mínimo 0%").max(100, "Máximo 100%"),
    }),
  ),
});

type AllocationFormValues = z.infer<typeof allocationSchema>;

interface AllocationConfigDialogProps {
  initialData?: AllocationFormValues;
}

export function AllocationConfigDialog({ initialData }: AllocationConfigDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AllocationFormValues>({
    resolver: zodResolver(allocationSchema),
    defaultValues: initialData || {
      baseKeepAmount: 0,
      rules: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "rules",
  });

  const rules = useWatch({
    control,
    name: "rules",
    defaultValue: [],
  });

  const totalPercentage = rules.reduce((acc, rule) => acc + (Number(rule.percentage) || 0), 0);

  // O botão de salvar só fica habilitado se não houver regras ou se a soma for exatamente 100
  const isTotalValid = rules.length === 0 || Math.abs(totalPercentage - 100) < 0.01;

  function onSubmit(data: AllocationFormValues) {
    if (!isTotalValid) {
      toast.error("A distribuição deve fechar em exatamente 100%.");
      return;
    }

    startTransition(async () => {
      const result = await saveAllocationSettings(data.baseKeepAmount, data.rules);

      if (result.success) {
        toast.success("Regras de distribuição salvas com sucesso!");
        setIsOpen(false);
      } else {
        toast.error(result.error || "Erro ao salvar regras.");
      }
    });
  }

  function handleOpenChange(open: boolean) {
    setIsOpen(open);
    if (open && initialData) {
      reset(initialData);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="glass" className="w-full justify-center gap-2 h-11">
          <Settings2 className="size-4 text-primary" />
          Configurar Distribuição
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Regras de Distribuição de Saldo</DialogTitle>
          <DialogDescription>
            Defina o valor mínimo retido em conta e o percentual destinado a cada objetivo.
          </DialogDescription>
        </DialogHeader>

        <form id="allocation-form" onSubmit={handleSubmit(onSubmit)} className="space-y-6 overflow-y-auto pr-1 py-1">
          <div className="space-y-2">
            <Label htmlFor="baseKeepAmount">Valor Base a Manter na Conta</Label>
            <Controller
              control={control}
              name="baseKeepAmount"
              render={({ field }) => (
                <CurrencyInput
                  id="baseKeepAmount"
                  name={field.name}
                  value={field.value}
                  onValueChange={field.onChange}
                  state={errors.baseKeepAmount ? "error" : "default"}
                />
              )}
            />
            {errors.baseKeepAmount && <p className="text-xs text-expense">{errors.baseKeepAmount.message}</p>}
            <p className="text-helper">Este é o valor mínimo que não será distribuído para nenhuma regra.</p>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <Label>Regras (%)</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => append({ name: "", percentage: 0 })}
                className="gap-1.5"
              >
                <Plus className="size-3.5" />
                Adicionar Nova Regra
              </Button>
            </div>

            {fields.length === 0 ? (
              <EmptyState
                surface="base"
                size="sm"
                title="Nenhuma regra cadastrada"
                description="Todo o saldo excedente ficará na conta principal."
              />
            ) : (
              <div className="space-y-3">
                {fields.map((field, index) => (
                  <div key={field.id} className="flex items-start gap-2.5 sm:gap-3">
                    <div className="flex-1 space-y-1 min-w-0">
                      <Controller
                        control={control}
                        name={`rules.${index}.name`}
                        render={({ field: inputField }) => (
                          <Input
                            {...inputField}
                            placeholder="Nome do objetivo (ex: Reserva)"
                            state={errors.rules?.[index]?.name ? "error" : "default"}
                          />
                        )}
                      />
                      {errors.rules?.[index]?.name && (
                        <p className="text-xs text-expense">{errors.rules[index].name.message}</p>
                      )}
                    </div>

                    <div className="w-28 shrink-0 space-y-1">
                      <div className="relative">
                        <Controller
                          control={control}
                          name={`rules.${index}.percentage`}
                          render={({ field: inputField }) => (
                            <Input
                              type="number"
                              min="0"
                              max="100"
                              step="0.01"
                              value={Number.isFinite(inputField.value) ? inputField.value : ""}
                              onChange={(e) => inputField.onChange(e.target.value ? Number(e.target.value) : 0)}
                              state={errors.rules?.[index]?.percentage ? "error" : "default"}
                              className="tabular-financial pr-7"
                            />
                          )}
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary text-sm">
                          %
                        </span>
                      </div>
                    </div>

                    <IconButton
                      type="button"
                      variant="ghost"
                      aria-label="Remover regra"
                      tooltip="Remover regra"
                      className="text-expense hover:bg-expense-soft hover:text-expense mt-0.5"
                      onClick={() => remove(index)}
                    >
                      <Trash2 className="size-4" />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>

        <DialogFooter className="sm:items-center sm:justify-between">
          {fields.length > 0 ? (
            <Badge variant={isTotalValid ? "success" : "expense"} className="tabular-financial">
              Total: {formatPercentage(totalPercentage, 2)}
              {!isTotalValid ? " (deve somar 100%)" : ""}
            </Badge>
          ) : (
            <span />
          )}

          <Button
            type="submit"
            form="allocation-form"
            isLoading={isPending}
            disabled={isPending || !isTotalValid}
            className="w-full sm:w-auto"
          >
            {isPending ? "Salvando..." : "Salvar Configurações"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
