"use client";

import { getTransactionFormData } from "@/app/actions/form-data";
import { getTransactionDetailsForEdit, updateTransaction } from "@/app/actions/transactions";
import { CategoryIcon } from "@/components/category-icon";
import { Badge } from "@/components/ui/badge";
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
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingState } from "@/components/ui/loading-spinner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { orderByMostUsedCategory } from "@/lib/category-utils";
import { cn } from "@/lib/utils";
import { addMonths, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertCircle, ArrowDownCircle, ArrowRightLeft, ArrowUpCircle, CreditCard } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type FormData = NonNullable<Awaited<ReturnType<typeof getTransactionFormData>>>;
type Category = FormData["categories"][0];
type Subcategory = Category["subcategories"][0];
type CreditCard = FormData["creditCards"][0];
type EditDetailsResult = NonNullable<Awaited<ReturnType<typeof getTransactionDetailsForEdit>>>;

interface TransactionProp {
  id: number | string;
  type: string;
  description: string;
  amount: number | string;
  date?: string;
  dueDate?: string;
  launchDate?: string;
  categoryId?: number | string | null;
  subcategoryId?: number | string | null;
  accountId?: number | string | null;
  creditCardId?: number | string | null;
  destinationAccountId?: number | string | null;
  competencyMonth?: string;
  invoiceMonth?: string | null;
  fixedTransactionId?: string | null;
  installmentTotal?: number | null;
  installmentCurrent?: number | null;
}

interface EditTransactionDialogProps {
  transaction: TransactionProp | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function toTransactionProp(details: EditDetailsResult): TransactionProp {
  return {
    id: details.id,
    type: details.type,
    description: details.description,
    amount: details.amount,
    dueDate: details.dueDate,
    launchDate: details.launchDate,
    categoryId: details.categoryId,
    subcategoryId: details.subcategoryId,
    accountId: details.accountId,
    creditCardId: details.creditCardId,
    destinationAccountId: "destinationAccountId" in details ? details.destinationAccountId : null,
    competencyMonth: details.competencyMonth,
    invoiceMonth: details.invoiceMonth,
    fixedTransactionId: details.fixedTransactionId,
    installmentTotal: details.installmentTotal,
    installmentCurrent: details.installmentCurrent,
  };
}

function getDefaultInvoiceMonth(closingDay: number, dateStr: string): string {
  const baseDate = parseISO(dateStr);
  if (baseDate.getDate() > closingDay) {
    return format(addMonths(baseDate, 1), "yyyy-MM");
  }
  return format(baseDate, "yyyy-MM");
}

function getTransactionTypeBadge(type: string) {
  switch (type) {
    case "income":
      return (
        <Badge variant="success">
          <ArrowUpCircle className="size-3" />
          Receita
        </Badge>
      );
    case "credit_card_expense":
      return (
        <Badge variant="lavender">
          <CreditCard className="size-3" />
          Cartão de Crédito
        </Badge>
      );
    case "transfer":
      return (
        <Badge variant="info">
          <ArrowRightLeft className="size-3" />
          Transferência
        </Badge>
      );
    default:
      return (
        <Badge variant="expense">
          <ArrowDownCircle className="size-3" />
          Despesa
        </Badge>
      );
  }
}

export function EditTransactionDialog({ transaction, open, onOpenChange }: EditTransactionDialogProps) {
  if (!transaction) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <EditTransactionDialogBody
          key={String(transaction.id)}
          transaction={transaction}
          onOpenChange={onOpenChange}
        />
      ) : null}
    </Dialog>
  );
}

interface EditTransactionDialogBodyProps {
  transaction: TransactionProp;
  onOpenChange: (open: boolean) => void;
}

function EditTransactionDialogBody({ transaction, onOpenChange }: EditTransactionDialogBodyProps) {
  const rawDueDate = transaction.dueDate || transaction.date || "";
  const rawLaunchDate = transaction.launchDate || transaction.dueDate || transaction.date || "";

  const [isPending, setIsPending] = useState(false);
  const [formData, setFormData] = useState<FormData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [formError, setFormError] = useState("");

  const [selectedCategoryId, setSelectedCategoryId] = useState(
    transaction.categoryId ? String(transaction.categoryId) : "",
  );
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState(
    transaction.subcategoryId ? String(transaction.subcategoryId) : "",
  );
  const [amount, setAmount] = useState<number>(Number(transaction.amount));
  const [description, setDescription] = useState(transaction.description);
  const [dueDate, setDueDate] = useState(rawDueDate ? rawDueDate.substring(0, 10) : "");
  const [launchDate, setLaunchDate] = useState(rawLaunchDate ? rawLaunchDate.substring(0, 10) : "");
  const [updateFuture, setUpdateFuture] = useState(false);
  const [updateFutureDueDateMode, setUpdateFutureDueDateMode] = useState<"day_only" | "exact">("day_only");

  const [selectedAccountId, setSelectedAccountId] = useState(
    transaction.accountId
      ? String(transaction.accountId)
      : transaction.creditCardId
        ? `cc-${transaction.creditCardId}`
        : "",
  );
  const [selectedDestinationAccountId, setSelectedDestinationAccountId] = useState(
    transaction.destinationAccountId ? String(transaction.destinationAccountId) : "",
  );
  const [selectedInvoiceMonth, setSelectedInvoiceMonth] = useState(
    transaction.type === "credit_card_expense"
      ? transaction.invoiceMonth || transaction.competencyMonth || ""
      : "",
  );
  const [fullTransaction, setFullTransaction] = useState<TransactionProp | null>(null);

  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    const numericId = Number(transaction.id);
    const shouldFetchDetails = !Number.isNaN(numericId) && numericId > 0;

    Promise.all([
      getTransactionFormData(),
      shouldFetchDetails ? getTransactionDetailsForEdit(numericId) : Promise.resolve(null),
    ])
      .then(([freshData, details]) => {
        if (cancelled) return;
        setFormData(freshData);
        const dataToUse = details ? toTransactionProp(details) : transaction;
        setFullTransaction(dataToUse);
        if (dataToUse.dueDate) setDueDate(dataToUse.dueDate.substring(0, 10));
        if (dataToUse.launchDate) setLaunchDate(dataToUse.launchDate.substring(0, 10));
        setSelectedAccountId(
          dataToUse.accountId
            ? String(dataToUse.accountId)
            : dataToUse.creditCardId
              ? `cc-${dataToUse.creditCardId}`
              : "",
        );
        if (dataToUse.type === "transfer" && dataToUse.destinationAccountId) {
          setSelectedDestinationAccountId(String(dataToUse.destinationAccountId));
        }
        if (dataToUse.type === "credit_card_expense" && (dataToUse.invoiceMonth || dataToUse.competencyMonth)) {
          setSelectedInvoiceMonth(dataToUse.invoiceMonth || dataToUse.competencyMonth || "");
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("Erro ao carregar dados do formulário:", error);
        setLoadError(true);
        toast.error("Não foi possível carregar os dados desta transação.");
      });

    return () => {
      cancelled = true;
    };
  }, [transaction]);

  const filteredCategories = useMemo(() => {
    if (!formData?.categories) return [];
    const targetType = transaction.type === "income" ? "income" : "expense";
    const filtered = formData.categories.filter((c: Category) => c.type === targetType || c.type === "expense");
    return orderByMostUsedCategory(filtered);
  }, [formData, transaction.type]);

  const activeSubcategories = useMemo(() => {
    if (!formData?.categories || !selectedCategoryId) return [];
    const cat = formData.categories.find((c: Category) => c.id === Number(selectedCategoryId));
    return cat?.subcategories || [];
  }, [formData, selectedCategoryId]);

  const invoiceOptions = useMemo(() => {
    if (!selectedAccountId || !selectedAccountId.startsWith("cc-") || !formData?.creditCards) return [];
    const cardId = Number(selectedAccountId.replace("cc-", ""));
    const card = formData.creditCards.find((c: CreditCard) => c.id === cardId);
    if (!card) return [];

    let baseDate: Date;
    if (transaction.type === "credit_card_expense" && transaction.competencyMonth) {
      const [year, month] = transaction.competencyMonth.split("-").map(Number);
      baseDate = new Date(year, month - 1, 1);
    } else {
      const refDate = launchDate || dueDate || transaction.dueDate || transaction.date || new Date().toISOString();
      const defaultMonth = getDefaultInvoiceMonth(card.closingDay, refDate.substring(0, 10));
      const [year, month] = defaultMonth.split("-").map(Number);
      baseDate = new Date(year, month - 1, 1);
    }

    const options: { value: string; label: string }[] = [];
    for (let i = -3; i < 7; i++) {
      const d = addMonths(baseDate, i);
      const value = format(d, "yyyy-MM");
      const label = format(d, "MMM/yyyy", { locale: ptBR });
      const capitalizedLabel = label.charAt(0).toUpperCase() + label.slice(1);
      options.push({ value, label: capitalizedLabel });
    }
    return options;
  }, [
    selectedAccountId,
    formData,
    transaction.type,
    transaction.competencyMonth,
    transaction.dueDate,
    transaction.date,
    launchDate,
    dueDate,
  ]);

  const origDueDate = (fullTransaction?.dueDate || transaction.dueDate || transaction.date || "").substring(0, 10);
  const dueDateChanged = Boolean(dueDate && origDueDate && dueDate !== origDueDate);

  const hasChanges = useMemo(() => {
    if (!fullTransaction) return false;
    const origDesc = transaction.description;
    const originalDue = (transaction.dueDate || transaction.date || "").substring(0, 10);
    const origLaunchDate = (transaction.launchDate || transaction.dueDate || transaction.date || "").substring(0, 10);
    const origAmount = Number(transaction.amount);
    const origCat = transaction.categoryId ? String(transaction.categoryId) : "";
    const origSubCat = transaction.subcategoryId ? String(transaction.subcategoryId) : "";
    const origAcc = fullTransaction.accountId
      ? String(fullTransaction.accountId)
      : fullTransaction.creditCardId
        ? `cc-${fullTransaction.creditCardId}`
        : "";
    const origDestAcc = fullTransaction.destinationAccountId ? String(fullTransaction.destinationAccountId) : "";

    return (
      description !== origDesc ||
      dueDate !== originalDue ||
      launchDate !== origLaunchDate ||
      amount !== origAmount ||
      selectedCategoryId !== origCat ||
      selectedSubcategoryId !== origSubCat ||
      selectedAccountId !== origAcc ||
      selectedDestinationAccountId !== origDestAcc
    );
  }, [
    description,
    dueDate,
    launchDate,
    amount,
    selectedCategoryId,
    selectedSubcategoryId,
    selectedAccountId,
    selectedDestinationAccountId,
    transaction,
    fullTransaction,
  ]);

  const handleAccountSelectChange = (val: string) => {
    setSelectedAccountId(val);
    if (val.startsWith("cc-") && formData?.creditCards) {
      const cardId = Number(val.replace("cc-", ""));
      const card = formData.creditCards.find((c: CreditCard) => c.id === cardId);
      if (card && !selectedInvoiceMonth) {
        const refDate = launchDate || dueDate || transaction.dueDate || transaction.date || new Date().toISOString();
        setSelectedInvoiceMonth(getDefaultInvoiceMonth(card.closingDay, refDate.substring(0, 10)));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError("");

    const form = new FormData(e.currentTarget);
    const submittedDescription = (form.get("description") as string) ?? description;
    const submittedAmount = (form.get("amount") as string) ?? String(amount);
    const launchDateVal = (form.get("launchDate") as string) || launchDate;
    const dueDateVal = (form.get("dueDate") as string) || dueDate;

    const isCreditCard = Boolean(selectedAccountId && selectedAccountId.startsWith("cc-"));
    if (isCreditCard && !selectedInvoiceMonth) {
      const msg = "Selecione a fatura do cartão.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    let competencyMonth = dueDateVal.substring(0, 7);
    if (isCreditCard && selectedInvoiceMonth) {
      competencyMonth = selectedInvoiceMonth;
    }

    const accountId = selectedAccountId && !selectedAccountId.startsWith("cc-") ? Number(selectedAccountId) : null;
    const creditCardId =
      selectedAccountId && selectedAccountId.startsWith("cc-") ? Number(selectedAccountId.replace("cc-", "")) : null;

    let type = transaction.type;
    if (transaction.type === "expense" && isCreditCard) {
      type = "credit_card_expense";
    } else if (transaction.type === "credit_card_expense" && !isCreditCard) {
      type = "expense";
    }

    const updateData = {
      description: submittedDescription,
      amount: submittedAmount,
      dueDate: dueDateVal,
      launchDate: launchDateVal,
      date: dueDateVal,
      competencyMonth,
      categoryId: Number(selectedCategoryId),
      subcategoryId: selectedSubcategoryId ? Number(selectedSubcategoryId) : null,
      accountId,
      creditCardId,
      type,
      destinationAccountId:
        selectedDestinationAccountId && transaction.type === "transfer"
          ? Number(selectedDestinationAccountId)
          : undefined,
      updateFuture,
      updateFutureDueDateMode: dueDateChanged ? updateFutureDueDateMode : ("keep" as const),
      fixedTransactionId: transaction.fixedTransactionId ?? fullTransaction?.fixedTransactionId ?? null,
      originalCompetencyMonth: transaction.invoiceMonth || transaction.competencyMonth || null,
    };

    setIsPending(true);
    try {
      const res = await updateTransaction(Number(transaction.id), updateData);

      if (res.success) {
        toast.success("Transação atualizada com sucesso!");
        onOpenChange(false);
        router.refresh();
      } else {
        const msg = res.error || "Erro ao atualizar a transação.";
        setFormError(msg);
        toast.error(msg);
      }
    } catch {
      const msg = "Erro inesperado ao atualizar a transação.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <DialogContent className="sm:max-w-[540px] max-h-[90dvh]">
      <DialogHeader>
        <div className="flex items-center gap-2 flex-wrap">
          <DialogTitle>Editar Transação</DialogTitle>
          {getTransactionTypeBadge(transaction.type)}
        </div>
        <DialogDescription>Modifique os dados da transação selecionada.</DialogDescription>
      </DialogHeader>

      {loadError ? (
        <>
          <EmptyState
            surface="base"
            size="sm"
            icon={<AlertCircle className="size-5 text-expense" />}
            title="Erro ao carregar formulário"
            description="Não foi possível buscar contas, cartões e categorias para edição."
          />
          <DialogFooter showCloseButton />
        </>
      ) : formData ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-description" className="text-field-label">
              Descrição
            </Label>
            <Input
              id="edit-description"
              name="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          {transaction.type === "transfer" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="edit-origin-account" className="text-field-label">
                  Conta Origem
                </Label>
                <Select value={selectedAccountId} onValueChange={handleAccountSelectChange} required>
                  <SelectTrigger id="edit-origin-account" className="w-full">
                    <SelectValue placeholder="Selecione..." />
                  </SelectTrigger>
                  <SelectContent>
                    {formData.accounts.map((a: { id: string | number; name: string }) => (
                      <SelectItem key={a.id} value={String(a.id)}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-destination-account" className="text-field-label">
                  Conta Destino
                </Label>
                <Select value={selectedDestinationAccountId} onValueChange={setSelectedDestinationAccountId} required>
                  <SelectTrigger id="edit-destination-account" className="w-full">
                    <SelectValue placeholder="Selecione..." />
                  </SelectTrigger>
                  <SelectContent>
                    {formData.accounts.map((a: { id: string | number; name: string }) => (
                      <SelectItem key={a.id} value={String(a.id)}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="edit-account" className="text-field-label">
                Conta / Cartão
              </Label>
              <Select value={selectedAccountId} onValueChange={handleAccountSelectChange} required>
                <SelectTrigger id="edit-account" className="w-full">
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  {formData.accounts.map((a: { id: string | number; name: string }) => (
                    <SelectItem key={a.id} value={String(a.id)}>
                      {a.name}
                    </SelectItem>
                  ))}
                  {(transaction.type === "credit_card_expense" || transaction.type === "expense") &&
                    formData.creditCards.map((c: { id: string | number; name: string }) => (
                      <SelectItem key={`cc-${c.id}`} value={`cc-${c.id}`}>
                        {c.name} (Cartão)
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {selectedAccountId && selectedAccountId.startsWith("cc-") && invoiceOptions.length > 0 && (
            <div className="space-y-2">
              <Label className="text-field-label">Fatura</Label>
              <div
                role="radiogroup"
                aria-label="Fatura do cartão"
                className="surface-base grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-2xl p-2.5 max-h-48 overflow-y-auto"
              >
                {invoiceOptions.map((opt) => {
                  const isSelected = selectedInvoiceMonth === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      data-selected={isSelected || undefined}
                      onClick={() => setSelectedInvoiceMonth(opt.value)}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-xs font-medium tabular-financial transition-[color,background-color,border-color,box-shadow] duration-150 cursor-pointer outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35",
                        isSelected
                          ? "border-primary/50 bg-primary/15 text-foreground font-semibold shadow-[var(--shadow-aurora-glow)]"
                          : "border-border/60 bg-surface-elevated/40 text-text-secondary hover:text-foreground hover:border-glass-border-interactive",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="edit-amount" className="text-field-label">
              Valor
            </Label>
            <CurrencyInput
              id="edit-amount"
              name="amount"
              value={amount}
              onValueChange={setAmount}
              inputSize="lg"
              className="text-base md:text-lg font-semibold tabular-financial"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="edit-launchDate" className="text-field-label">
                  Lançamento
                </Label>
                <span className="text-xs text-text-muted">Quando ocorreu</span>
              </div>
              <DatePicker id="edit-launchDate" name="launchDate" value={launchDate} onChange={setLaunchDate} required />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="edit-dueDate" className="text-field-label">
                  Vencimento
                </Label>
                <span className="text-xs text-text-muted">Pagamento</span>
              </div>
              <DatePicker id="edit-dueDate" name="dueDate" value={dueDate} onChange={setDueDate} required />
            </div>
          </div>

          {(fullTransaction?.installmentTotal || fullTransaction?.fixedTransactionId) && hasChanges ? (
            <div className="surface-base rounded-2xl p-4 space-y-3 animate-in fade-in slide-in-from-bottom-2">
              <div className="flex flex-row items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <Label htmlFor="edit-update-future" className="text-sm text-foreground cursor-pointer">
                    Aplicar alterações às próximas também?
                  </Label>
                  <p className="text-xs text-text-secondary">
                    {fullTransaction.fixedTransactionId
                      ? "As modificações serão refletidas em todas as ocorrências futuras."
                      : "As modificações serão refletidas em todas as parcelas seguintes."}
                  </p>
                </div>
                <Switch id="edit-update-future" checked={updateFuture} onCheckedChange={setUpdateFuture} />
              </div>

              {updateFuture && dueDateChanged ? (
                <div className="flex flex-row items-center justify-between gap-4 pt-3 border-t border-border/60 animate-in fade-in slide-in-from-top-1">
                  <div className="space-y-0.5">
                    <Label htmlFor="edit-due-date-mode" className="text-sm text-foreground cursor-pointer">
                      Considerar somente o dia do vencimento?
                    </Label>
                    <p className="text-xs text-text-secondary tabular-financial">
                      {updateFutureDueDateMode === "day_only"
                        ? `As próximas ${fullTransaction.fixedTransactionId ? "ocorrências" : "parcelas"} vencerão todo dia ${Number(dueDate.split("-")[2])} de cada mês.`
                        : `Todas as próximas ${fullTransaction.fixedTransactionId ? "ocorrências" : "parcelas"} terão exatamente o vencimento ${format(parseISO(dueDate), "dd/MM/yyyy")}.`}
                    </p>
                  </div>
                  <Switch
                    id="edit-due-date-mode"
                    checked={updateFutureDueDateMode === "day_only"}
                    onCheckedChange={(checked) => setUpdateFutureDueDateMode(checked ? "day_only" : "exact")}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="edit-categoryId" className="text-field-label">
                Categoria
              </Label>
              <Select
                value={selectedCategoryId}
                onValueChange={(val) => {
                  setSelectedCategoryId(val);
                  setSelectedSubcategoryId("");
                }}
              >
                <SelectTrigger id="edit-categoryId" className="w-full">
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  {filteredCategories.map((c: Category) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      <div className="flex items-center gap-2">
                        <CategoryIcon name={c.icon} className="size-4 text-text-secondary" />
                        <span>{c.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-subcategoryId" className="text-field-label">
                Subcategoria
              </Label>
              <Select
                value={selectedSubcategoryId}
                onValueChange={setSelectedSubcategoryId}
                disabled={!selectedCategoryId || activeSubcategories.length === 0}
                required={transaction.type !== "transfer"}
              >
                <SelectTrigger id="edit-subcategoryId" className="w-full">
                  <SelectValue
                    placeholder={activeSubcategories.length === 0 ? "Selecione a categoria" : "Selecione..."}
                  />
                </SelectTrigger>
                <SelectContent>
                  {activeSubcategories.map((sc: Subcategory) => (
                    <SelectItem key={sc.id} value={String(sc.id)}>
                      {sc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-expense-border bg-expense-soft px-3.5 py-2.5 text-xs font-medium text-expense"
            >
              {formError}
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="submit" isLoading={isPending} disabled={isPending}>
              {isPending ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </DialogFooter>
        </form>
      ) : (
        <LoadingState variant="spinner" label="Carregando formulário..." className="py-10" />
      )}
    </DialogContent>
  );
}
