"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { addMonths, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import { getTransactionFormData } from "@/app/actions/form-data";
import { createLoan } from "@/app/actions/loans";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { GlassCard } from "@/components/ui/glass-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { orderByMostUsedCategory } from "@/lib/category-utils";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";

type FormData = NonNullable<Awaited<ReturnType<typeof getTransactionFormData>>>;

function getSuggestedFirstInstallmentDate(concessionDateStr: string): string {
  if (!concessionDateStr) return "";
  const parsed = parseISO(concessionDateStr);
  if (Number.isNaN(parsed.getTime())) return "";
  return format(addMonths(parsed, 1), "yyyy-MM-dd");
}

const loanSchema = z
  .object({
    name: z.string().min(1, "Nome é obrigatório"),
    type: z.enum(["bank", "personal"]),
    date: z.string().min(1, "Data é obrigatória"),
    firstInstallmentDate: z.string().min(1, "Data da 1ª cobrança é obrigatória"),
    totalAmount: z.number().min(0.01, "Valor deve ser maior que zero"),
    installments: z.number().min(1, "Mínimo 1 parcela"),
    interestRate: z.number().min(0, "Taxa não pode ser negativa"),
    installmentAmount: z.number().optional(),
    alreadyReceived: z.boolean(),

    // Bank fields
    categoryId: z.string().optional(),
    bankIncomeAccountId: z.string().optional(),
    bankPaymentMethod: z.enum(["account", "credit_card"]).optional(),
    bankExpenseAccountId: z.string().optional(),
    bankCreditCardId: z.string().optional(),
    firstInvoiceMonth: z.string().optional(),

    // Personal fields
    reserveAccountId: z.string().optional(),
    checkingAccountId: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "bank") {
      if (!data.categoryId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["categoryId"], message: "Obrigatório" });
      if (!data.alreadyReceived && !data.bankIncomeAccountId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["bankIncomeAccountId"], message: "Obrigatório" });
      }

      if (data.bankPaymentMethod === "account" && !data.bankExpenseAccountId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["bankExpenseAccountId"], message: "Obrigatório" });
      }
      if (data.bankPaymentMethod === "credit_card") {
        if (!data.bankCreditCardId)
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["bankCreditCardId"], message: "Obrigatório" });
        if (!data.firstInvoiceMonth)
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["firstInvoiceMonth"], message: "Obrigatório" });
      }
    } else {
      if (!data.reserveAccountId)
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["reserveAccountId"], message: "Obrigatório" });
      if (!data.checkingAccountId)
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["checkingAccountId"], message: "Obrigatório" });
    }
  });

type LoanFormValues = z.infer<typeof loanSchema>;

export function LoanFormDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [formDataCache, setFormDataCache] = useState<FormData | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [isFirstInstallmentCustom, setIsFirstInstallmentCustom] = useState(false);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    getTransactionFormData()
      .then((freshData) => {
        if (!cancelled) {
          setFormDataCache(freshData);
        }
      })
      .catch((error: unknown) => {
        console.error("Erro ao carregar dados do formulário:", error);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const [initialConcessionDate] = useState(() => format(new Date(), "yyyy-MM-dd"));

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    reset,
    formState: { errors },
  } = useForm<LoanFormValues>({
    resolver: zodResolver(loanSchema),
    defaultValues: {
      type: "bank",
      date: initialConcessionDate,
      firstInstallmentDate: getSuggestedFirstInstallmentDate(initialConcessionDate),
      totalAmount: 0,
      interestRate: 0,
      installments: 1,
      installmentAmount: 0,
      alreadyReceived: false,
      bankPaymentMethod: "account",
    },
  });

  const selectedType = useWatch({ control, name: "type" });
  const bankPaymentMethod = useWatch({ control, name: "bankPaymentMethod" });
  const watchedAmount = useWatch({ control, name: "totalAmount" }) || 0;
  const watchedInstallments = useWatch({ control, name: "installments" }) || 1;
  const watchedRate = useWatch({ control, name: "interestRate" }) || 0;
  const watchedInstallmentAmount = useWatch({ control, name: "installmentAmount" }) || 0;
  const watchedAlreadyReceived = useWatch({ control, name: "alreadyReceived" });

  const effectiveInstallment =
    watchedInstallmentAmount > 0
      ? watchedInstallmentAmount
      : watchedInstallments > 0
        ? (watchedAmount / watchedInstallments) * (1 + watchedRate / 100)
        : 0;

  const totalToPay = effectiveInstallment * (watchedInstallments || 1);
  const totalInterest = Math.max(0, totalToPay - watchedAmount);

  const categories = useMemo(() => {
    if (!formDataCache?.categories) return [];
    const targetType = watchedAlreadyReceived ? "expense" : "income";
    const filtered = formDataCache.categories.filter((c) => c.type === targetType);
    const baseList = filtered.length > 0 ? filtered : formDataCache.categories.filter((c) => c.type !== "transfer");
    return orderByMostUsedCategory(baseList);
  }, [formDataCache, watchedAlreadyReceived]);

  useEffect(() => {
    const currentCatId = getValues("categoryId");
    if (currentCatId && categories.length > 0) {
      const exists = categories.some((c) => c.id.toString() === currentCatId);
      if (!exists) {
        setValue("categoryId", "");
      }
    }
  }, [watchedAlreadyReceived, categories, getValues, setValue]);

  const handleResetForm = () => {
    const today = format(new Date(), "yyyy-MM-dd");
    reset({
      name: "",
      type: "bank",
      date: today,
      firstInstallmentDate: getSuggestedFirstInstallmentDate(today),
      totalAmount: 0,
      interestRate: 0,
      installments: 1,
      installmentAmount: 0,
      alreadyReceived: false,
      bankPaymentMethod: "account",
    });
    setIsFirstInstallmentCustom(false);
  };

  const onSubmit = async (data: LoanFormValues) => {
    setIsPending(true);
    try {
      await createLoan({
        name: data.name,
        type: data.type,
        date: data.date,
        firstInstallmentDate: data.firstInstallmentDate,
        totalAmount: data.totalAmount,
        installments: data.installments,
        interestRate: data.interestRate,
        alreadyReceived: data.alreadyReceived,
        categoryId: data.categoryId ? Number(data.categoryId) : undefined,
        bankIncomeAccountId: data.bankIncomeAccountId ? Number(data.bankIncomeAccountId) : undefined,
        bankExpenseAccountId: data.bankExpenseAccountId ? Number(data.bankExpenseAccountId) : undefined,
        bankCreditCardId: data.bankCreditCardId ? Number(data.bankCreditCardId) : undefined,
        firstInvoiceMonth: data.firstInvoiceMonth,
        reserveAccountId: data.reserveAccountId ? Number(data.reserveAccountId) : undefined,
        checkingAccountId: data.checkingAccountId ? Number(data.checkingAccountId) : undefined,
      });
      toast.success("Empréstimo criado com sucesso!");
      handleResetForm();
      setOpen(false);
    } catch {
      toast.error("Erro ao criar empréstimo");
    } finally {
      setIsPending(false);
    }
  };

  const invoiceOptions = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 14 }).map((_, i) => {
      const d = addMonths(now, i - 1);
      const label = format(d, "MMMM/yyyy", { locale: ptBR });
      return {
        value: format(d, "yyyy-MM"),
        label: label.charAt(0).toUpperCase() + label.slice(1),
      };
    });
  }, []);

  const accounts = formDataCache?.accounts || [];
  const creditCards = formDataCache?.creditCards || [];

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          handleResetForm();
        }
      }}
    >
      <DialogTrigger asChild>
        {trigger || (
          <Button className="gap-2">
            <Plus className="size-4" />
            Novo Empréstimo
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[480px] max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Novo Empréstimo</DialogTitle>
          <DialogDescription>
            Cadastre um empréstimo bancário ou pessoal para controlar parcelas e saldo.
          </DialogDescription>
        </DialogHeader>

        <form id="loan-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4 overflow-y-auto pr-1 py-1">
          <Tabs
            value={selectedType}
            onValueChange={(val) => setValue("type", val as "bank" | "personal")}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="bank">Financeira</TabsTrigger>
              <TabsTrigger value="personal">Pessoal</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="space-y-1.5">
            <Label htmlFor="loan-name" className="text-field-label">
              Nome/Descrição
            </Label>
            <Input
              id="loan-name"
              {...register("name")}
              placeholder="Ex: Empréstimo NuBank"
              state={errors.name ? "error" : "default"}
            />
            {errors.name && <p className="text-xs text-expense">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="loan-concession-date" className="text-field-label">
                Data (Concessão)
              </Label>
              <Controller
                name="date"
                control={control}
                render={({ field }) => (
                  <DatePicker
                    id="loan-concession-date"
                    name={field.name}
                    value={field.value}
                    onChange={(newDate) => {
                      field.onChange(newDate);
                      if (!isFirstInstallmentCustom && newDate) {
                        const suggested = getSuggestedFirstInstallmentDate(newDate);
                        if (suggested) {
                          setValue("firstInstallmentDate", suggested, { shouldValidate: true });
                        }
                      }
                    }}
                    state={errors.date ? "error" : "default"}
                    popoverContentClassName="z-[120] p-2.5"
                  />
                )}
              />
              {errors.date && <p className="text-xs text-expense">{errors.date.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loan-first-installment-date" className="text-field-label">
                Data da 1ª Cobrança
              </Label>
              <Controller
                name="firstInstallmentDate"
                control={control}
                render={({ field }) => (
                  <DatePicker
                    id="loan-first-installment-date"
                    name={field.name}
                    value={field.value}
                    onChange={(newDate) => {
                      field.onChange(newDate);
                      setIsFirstInstallmentCustom(true);
                    }}
                    state={errors.firstInstallmentDate ? "error" : "default"}
                    popoverContentClassName="z-[120] p-2.5"
                  />
                )}
              />
              {errors.firstInstallmentDate && (
                <p className="text-xs text-expense">{errors.firstInstallmentDate.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="loan-total-amount" className="text-field-label">
                Valor Pego (R$)
              </Label>
              <Controller
                name="totalAmount"
                control={control}
                render={({ field }) => (
                  <CurrencyInput
                    id="loan-total-amount"
                    name={field.name}
                    value={field.value}
                    state={errors.totalAmount ? "error" : "default"}
                    onValueChange={(val) => {
                      const num = val ? Number(val) : 0;
                      field.onChange(num);
                      const instCount = getValues("installments") || 1;
                      const rate = getValues("interestRate") || 0;
                      if (instCount > 0 && num > 0) {
                        const base = num / instCount;
                        const instVal = rate > 0 ? base * (1 + rate / 100) : base;
                        setValue("installmentAmount", Math.round(instVal * 100) / 100);
                      } else {
                        setValue("installmentAmount", 0);
                      }
                    }}
                  />
                )}
              />
              {errors.totalAmount && <p className="text-xs text-expense">{errors.totalAmount.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loan-installments" className="text-field-label">
                Parcelas
              </Label>
              <Controller
                name="installments"
                control={control}
                render={({ field }) => (
                  <Input
                    id="loan-installments"
                    type="number"
                    min="1"
                    name={field.name}
                    value={field.value ?? 1}
                    state={errors.installments ? "error" : "default"}
                    className="tabular-financial"
                    onChange={(e) => {
                      const count = Number(e.target.value) || 0;
                      field.onChange(count);
                      const amount = getValues("totalAmount") || 0;
                      const rate = getValues("interestRate") || 0;
                      if (count > 0 && amount > 0) {
                        const base = amount / count;
                        const instVal = rate > 0 ? base * (1 + rate / 100) : base;
                        setValue("installmentAmount", Math.round(instVal * 100) / 100);
                      }
                    }}
                  />
                )}
              />
              {errors.installments && <p className="text-xs text-expense">{errors.installments.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="loan-interest-rate" className="text-field-label">
                Taxa de Juros (%)
              </Label>
              <Controller
                name="interestRate"
                control={control}
                render={({ field }) => (
                  <Input
                    id="loan-interest-rate"
                    type="number"
                    step="0.01"
                    min="0"
                    name={field.name}
                    value={field.value ?? 0}
                    placeholder="0.00"
                    state={errors.interestRate ? "error" : "default"}
                    className="tabular-financial"
                    onChange={(e) => {
                      const rate = Number(e.target.value) || 0;
                      field.onChange(rate);
                      const amount = getValues("totalAmount") || 0;
                      const count = getValues("installments") || 1;
                      if (count > 0 && amount > 0) {
                        const base = amount / count;
                        const instVal = rate > 0 ? base * (1 + rate / 100) : base;
                        setValue("installmentAmount", Math.round(instVal * 100) / 100);
                      }
                    }}
                  />
                )}
              />
              {errors.interestRate && <p className="text-xs text-expense">{errors.interestRate.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loan-installment-amount" className="text-field-label">
                Valor da Parcela (R$)
              </Label>
              <Controller
                name="installmentAmount"
                control={control}
                render={({ field }) => (
                  <CurrencyInput
                    id="loan-installment-amount"
                    name={field.name}
                    value={field.value}
                    onValueChange={(val) => {
                      const instVal = val ? Number(val) : 0;
                      field.onChange(instVal);
                      const amount = getValues("totalAmount") || 0;
                      const count = getValues("installments") || 1;
                      if (amount > 0 && count > 0) {
                        const base = amount / count;
                        const rate = base > 0 ? Math.max(0, (instVal / base - 1) * 100) : 0;
                        setValue("interestRate", Number(rate.toFixed(2)));
                      }
                    }}
                  />
                )}
              />
            </div>
          </div>

          {/* Resumo do cálculo dinâmico */}
          {watchedAmount > 0 && (
            <GlassCard level="base" padding="sm" className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2 font-medium">
                <span className="text-text-secondary">Valor Total a Pagar:</span>
                <span className="text-base font-bold text-foreground tabular-financial">
                  {formatCurrency(totalToPay)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
                <span>Composição:</span>
                <span className="tabular-financial">
                  {watchedInstallments}x de {formatCurrency(effectiveInstallment)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-text-secondary">Total em Juros:</span>
                <span
                  className={
                    totalInterest > 0
                      ? "font-semibold text-warning tabular-financial"
                      : "text-text-secondary tabular-financial"
                  }
                >
                  {totalInterest > 0
                    ? `+ ${formatCurrency(totalInterest)} (${formatPercentage(watchedRate, 2)} a.m.)`
                    : `${formatCurrency(0)} (Sem juros)`}
                </span>
              </div>
            </GlassCard>
          )}

          {/* Switch de valor já recebido */}
          <GlassCard level="base" padding="sm" className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <Label htmlFor="already-received" className="text-sm font-medium text-foreground cursor-pointer">
                Valor já foi recebido?
              </Label>
              <p className="text-xs text-text-secondary">
                {selectedType === "bank"
                  ? "Não cria transação de receita (apenas as parcelas a pagar)."
                  : "Não transfere os fundos agora (apenas as parcelas de devolução)."}
              </p>
            </div>
            <Controller
              name="alreadyReceived"
              control={control}
              render={({ field }) => (
                <Switch id="already-received" checked={field.value} onCheckedChange={field.onChange} />
              )}
            />
          </GlassCard>

          {selectedType === "bank" && (
            <div className="space-y-4 border-t border-border/60 pt-4">
              <div className="space-y-1.5">
                <Label className="text-field-label">
                  {watchedAlreadyReceived ? "Categoria da Despesa (Parcelas)" : "Categoria (Receita)"}
                </Label>
                <Controller
                  name="categoryId"
                  control={control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger className="w-full" aria-invalid={!!errors.categoryId}>
                        <SelectValue placeholder="Selecione a categoria" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={c.id.toString()}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.categoryId && <p className="text-xs text-expense">{errors.categoryId.message}</p>}
              </div>

              {!watchedAlreadyReceived && (
                <div className="space-y-1.5">
                  <Label className="text-field-label">Conta Destino (Onde cai o dinheiro)</Label>
                  <Controller
                    name="bankIncomeAccountId"
                    control={control}
                    render={({ field }) => (
                      <Select onValueChange={field.onChange} value={field.value}>
                        <SelectTrigger className="w-full" aria-invalid={!!errors.bankIncomeAccountId}>
                          <SelectValue placeholder="Selecione a conta" />
                        </SelectTrigger>
                        <SelectContent>
                          {accounts.map((a) => (
                            <SelectItem key={a.id} value={a.id.toString()}>
                              {a.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {errors.bankIncomeAccountId && (
                    <p className="text-xs text-expense">{errors.bankIncomeAccountId.message}</p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-field-label">Método de Pagamento das Parcelas</Label>
                <Controller
                  name="bankPaymentMethod"
                  control={control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="account">Conta Bancária</SelectItem>
                        <SelectItem value="credit_card">Cartão de Crédito</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              {bankPaymentMethod === "account" ? (
                <div className="space-y-1.5">
                  <Label className="text-field-label">Conta de Pagamento (Saída)</Label>
                  <Controller
                    name="bankExpenseAccountId"
                    control={control}
                    render={({ field }) => (
                      <Select onValueChange={field.onChange} value={field.value}>
                        <SelectTrigger className="w-full" aria-invalid={!!errors.bankExpenseAccountId}>
                          <SelectValue placeholder="Selecione a conta" />
                        </SelectTrigger>
                        <SelectContent>
                          {accounts.map((a) => (
                            <SelectItem key={a.id} value={a.id.toString()}>
                              {a.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {errors.bankExpenseAccountId && (
                    <p className="text-xs text-expense">{errors.bankExpenseAccountId.message}</p>
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-field-label">Cartão de Crédito</Label>
                    <Controller
                      name="bankCreditCardId"
                      control={control}
                      render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value}>
                          <SelectTrigger className="w-full" aria-invalid={!!errors.bankCreditCardId}>
                            <SelectValue placeholder="Selecione o cartão" />
                          </SelectTrigger>
                          <SelectContent>
                            {creditCards.map((c) => (
                              <SelectItem key={c.id} value={c.id.toString()}>
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {errors.bankCreditCardId && (
                      <p className="text-xs text-expense">{errors.bankCreditCardId.message}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-field-label">Fatura Inicial</Label>
                    <Controller
                      name="firstInvoiceMonth"
                      control={control}
                      render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value}>
                          <SelectTrigger className="w-full" aria-invalid={!!errors.firstInvoiceMonth}>
                            <SelectValue placeholder="Selecione a fatura" />
                          </SelectTrigger>
                          <SelectContent>
                            {invoiceOptions.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {errors.firstInvoiceMonth && (
                      <p className="text-xs text-expense">{errors.firstInvoiceMonth.message}</p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {selectedType === "personal" && (
            <div className="space-y-4 border-t border-border/60 pt-4">
              <div className="space-y-1.5">
                <Label className="text-field-label">
                  {watchedAlreadyReceived
                    ? "Conta da Reserva (Que receberá as devoluções)"
                    : "Conta de Origem (Ex: Reserva)"}
                </Label>
                <Controller
                  name="reserveAccountId"
                  control={control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger className="w-full" aria-invalid={!!errors.reserveAccountId}>
                        <SelectValue
                          placeholder={
                            watchedAlreadyReceived ? "Conta que receberá o retorno" : "De onde sai o dinheiro"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {accounts.map((a) => (
                          <SelectItem key={a.id} value={a.id.toString()}>
                            {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.reserveAccountId && (
                  <p className="text-xs text-expense">{errors.reserveAccountId.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-field-label">
                  {watchedAlreadyReceived
                    ? "Conta Pagadora (De onde sairão as devoluções)"
                    : "Conta de Destino (Ex: Corrente)"}
                </Label>
                <Controller
                  name="checkingAccountId"
                  control={control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value}>
                      <SelectTrigger className="w-full" aria-invalid={!!errors.checkingAccountId}>
                        <SelectValue
                          placeholder={
                            watchedAlreadyReceived ? "Conta que pagará as devoluções" : "Para onde vai"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {accounts.map((a) => (
                          <SelectItem key={a.id} value={a.id.toString()}>
                            {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.checkingAccountId && (
                  <p className="text-xs text-expense">{errors.checkingAccountId.message}</p>
                )}
              </div>
            </div>
          )}
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isPending}>
            Cancelar
          </Button>
          <Button type="submit" form="loan-form" isLoading={isPending} disabled={isPending}>
            {isPending ? "Criando..." : "Criar Empréstimo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

