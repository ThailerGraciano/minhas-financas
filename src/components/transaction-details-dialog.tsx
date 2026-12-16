"use client";

import { updateTransactionConsumptionNature } from "@/app/actions/consumption-intelligence";
import {
  getTransactionFullDetails,
  type TransactionFullDetails,
  type TransactionInstallmentItem,
} from "@/app/actions/transactions";
import { CategoryIcon } from "@/components/category-icon";
import { ALL_NATURE_OPTIONS, NATURE_META, SOURCE_LABELS } from "@/components/consumption-intelligence/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GlassCard } from "@/components/ui/glass-card";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  isClassificationSource,
  isConsumptionNature,
  type ConsumptionNature,
} from "@/lib/consumption-types";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { addMonths, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Activity,
  ArrowDownCircle,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpCircle,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit,
  FileText,
  Hash,
  Landmark,
  Layers,
  Loader2,
  PiggyBank,
  Repeat,
  Sparkles,
  Tag,
  Trash,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

export interface TransactionSummaryProp {
  id: number | string;
  description: string;
  amount: string | number;
  type: string;
  status?: string;
  dueDate?: string;
  launchDate?: string;
  date?: string;
  competencyMonth?: string;
  invoiceMonth?: string | null;
  isFixed?: boolean | null;
  fixedTransactionId?: string | null;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
  parentTransactionId?: number | null;
  installmentParentId?: number | null;
  observations?: string | null;
  accountId?: number | null;
  creditCardId?: number | null;
  categoryId?: number | null;
  subcategoryId?: number | null;
  account?: { id?: number; name: string; type?: string } | null;
  creditCard?: { id?: number; name: string; closingDay?: number; dueDay?: number } | null;
  category?: { id?: number; name: string; icon?: string | null } | null;
  subcategory?: { id?: number; name: string } | null;
}

interface TransactionDetailsDialogProps {
  transaction: TransactionSummaryProp | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  checking: "Conta Corrente",
  savings: "Poupança",
  wallet: "Carteira",
  stash: "Caixinha / Meta",
  food: "Vale Alimentação",
  meal: "Vale Refeição",
};

const formatFullDate = (dateStr?: string | Date | null) => {
  if (!dateStr) return "-";
  try {
    if (dateStr instanceof Date) {
      return format(dateStr, "dd/MM/yyyy", { locale: ptBR });
    }
    const cleanDate = dateStr.split("T")[0];
    return format(parseISO(cleanDate), "dd/MM/yyyy", { locale: ptBR });
  } catch {
    return String(dateStr);
  }
};

const formatDateWithWeekday = (dateStr?: string | null) => {
  if (!dateStr) return "-";
  try {
    const cleanDate = dateStr.split("T")[0];
    const parsed = parseISO(cleanDate);
    return format(parsed, "dd/MM/yyyy (EEEE)", { locale: ptBR });
  } catch {
    return dateStr;
  }
};

const formatCompetencyMonth = (monthStr?: string | null) => {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return monthStr || "-";
  try {
    const [year, month] = monthStr.split("-").map(Number);
    const d = new Date(year, month - 1, 1);
    const label = format(d, "MMMM 'de' yyyy", { locale: ptBR });
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return monthStr;
  }
};

const formatShortCompetency = (monthStr?: string | null) => {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return monthStr || "-";
  try {
    const [year, month] = monthStr.split("-").map(Number);
    const d = new Date(year, month - 1, 1);
    const label = format(d, "MMM/yyyy", { locale: ptBR });
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return monthStr;
  }
};

export function TransactionDetailsDialog({
  transaction,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: TransactionDetailsDialogProps) {
  if (!transaction) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <TransactionDetailsDialogBody
          key={String(transaction.id)}
          transaction={transaction}
          onOpenChange={onOpenChange}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ) : null}
    </Dialog>
  );
}

interface TransactionDetailsDialogBodyProps {
  transaction: TransactionSummaryProp;
  onOpenChange: (open: boolean) => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

function TransactionDetailsDialogBody({
  transaction,
  onOpenChange,
  onEdit,
  onDelete,
}: TransactionDetailsDialogBodyProps) {
  const numericId = Number(transaction.id);
  const canFetchDetails = !Number.isNaN(numericId) && numericId > 0;

  const router = useRouter();
  const [details, setDetails] = useState<TransactionFullDetails | null>(null);
  const [loading, setLoading] = useState<boolean>(canFetchDetails);
  const [savingNature, setSavingNature] = useState(false);
  const currentRowRef = useRef<HTMLTableRowElement | null>(null);

  useEffect(() => {
    if (!canFetchDetails) return;

    let active = true;
    getTransactionFullDetails(numericId)
      .then((res) => {
        if (active) {
          setDetails(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [canFetchDetails, numericId]);

  useEffect(() => {
    if (details?.installments && details.installments.length > 0 && currentRowRef.current) {
      const timer = setTimeout(() => {
        currentRowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [details]);

  const merged = useMemo(() => {
    const desc = details?.description ?? transaction.description;
    const descMatch = desc.match(/\((\d+)\/(\d+)\)/);

    const installmentCurrent =
      details?.installmentCurrent ?? transaction.installmentCurrent ?? (descMatch ? parseInt(descMatch[1], 10) : null);

    const installmentTotal =
      details?.installmentTotal ?? transaction.installmentTotal ?? (descMatch ? parseInt(descMatch[2], 10) : null);

    const dueDate = details?.dueDate ?? transaction.dueDate ?? transaction.date ?? "";
    const launchDate = details?.launchDate ?? transaction.launchDate ?? dueDate;
    const competencyMonth = details?.competencyMonth ?? transaction.competencyMonth ?? dueDate.substring(0, 7);
    const invoiceMonth = details?.invoiceMonth ?? transaction.invoiceMonth ?? null;
    const type = details?.type ?? transaction.type;
    const status = details?.status ?? transaction.status ?? "pending";
    const amount = details?.amount ?? transaction.amount;
    const isFixed = details?.isFixed ?? Boolean(transaction.isFixed || transaction.fixedTransactionId);

    const category = details?.category ?? transaction.category ?? null;
    const subcategory = details?.subcategory ?? transaction.subcategory ?? null;
    const account = details?.account ?? transaction.account ?? null;
    const creditCard = details?.creditCard ?? transaction.creditCard ?? null;
    const observations = details?.observations ?? transaction.observations ?? null;
    const paidAt = details?.paidAt ?? null;

    let installments: TransactionInstallmentItem[] = details?.installments ?? [];

    if (installments.length === 0 && installmentTotal && installmentTotal > 1) {
      const currentNum = installmentCurrent ?? 1;
      const cleanTitle = desc.replace(/\s*\(\d+\/\d+\)/g, "").trim();
      const refDue = dueDate ? parseISO(dueDate.split("T")[0]) : new Date();
      const refLaunch = launchDate ? parseISO(launchDate.split("T")[0]) : refDue;
      const refComp =
        competencyMonth && /^\d{4}-\d{2}$/.test(competencyMonth) ? parseISO(`${competencyMonth}-01`) : refDue;

      installments = Array.from({ length: installmentTotal }, (_, idx) => {
        const num = idx + 1;
        const diff = num - currentNum;
        const synthDue = format(addMonths(refDue, diff), "yyyy-MM-dd");
        const synthLaunch = format(addMonths(refLaunch, diff), "yyyy-MM-dd");
        const synthComp = format(addMonths(refComp, diff), "yyyy-MM");
        const isCurrent = num === currentNum;
        const isPast = num < currentNum;

        return {
          id: isCurrent ? Number(transaction.id) : -num,
          installmentCurrent: num,
          installmentTotal,
          description: `${cleanTitle} (${num}/${installmentTotal})`,
          amount: String(amount),
          dueDate: synthDue,
          launchDate: synthLaunch,
          competencyMonth: synthComp,
          invoiceMonth: type === "credit_card_expense" ? synthComp : null,
          status: isCurrent ? status : isPast ? "paid" : "pending",
          paidAt: null,
          isVirtual: !isCurrent,
        };
      });
    }

    return {
      id: transaction.id,
      description: desc,
      amount,
      type,
      status,
      dueDate,
      launchDate,
      competencyMonth,
      invoiceMonth,
      isFixed,
      installmentCurrent,
      installmentTotal,
      category,
      subcategory,
      account,
      originAccount: details?.originAccount ?? null,
      destinationAccount: details?.destinationAccount ?? null,
      creditCard,
      observations,
      paidAt,
      fixedTransaction: details?.fixedTransaction ?? null,
      loan: details?.loan ?? null,
      parentTransactionId: details?.parentTransactionId ?? transaction.parentTransactionId ?? null,
      consumptionNature: details?.consumptionNature ?? null,
      consumptionNatureSource: details?.consumptionNatureSource ?? null,
      installments,
    };
  }, [transaction, details]);

  const isVirtualTx = typeof merged.id === "number" && merged.id < 0;
  const numericTxId = Number(merged.id);
  const canEditConsumptionNature = !isVirtualTx && !Number.isNaN(numericTxId) && numericTxId > 0 && merged.type !== "income";
  const persistedNature: ConsumptionNature | null = isConsumptionNature(merged.consumptionNature)
    ? merged.consumptionNature
    : null;
  const persistedSource = isClassificationSource(merged.consumptionNatureSource)
    ? merged.consumptionNatureSource
    : null;

  const handleNatureChange = async (nextValue: string) => {
    if (!isConsumptionNature(nextValue) || !canEditConsumptionNature) return;
    setSavingNature(true);
    try {
      const res = await updateTransactionConsumptionNature({
        transactionId: numericTxId,
        nature: nextValue,
      });
      if (!res.success) {
        toast.error(res.error || "Falha ao atualizar natureza de consumo.");
        return;
      }
      setDetails((prev) =>
        prev
          ? {
              ...prev,
              consumptionNature: nextValue,
              consumptionNatureSource: "manual",
            }
          : prev,
      );
      if (res.updatedCount && res.updatedCount > 1) {
        toast.success(
          `"${NATURE_META[nextValue].label}" aplicada a todas as ${res.updatedCount} parcelas vinculadas.`,
        );
      } else {
        toast.success(`Natureza de consumo definida como "${NATURE_META[nextValue].label}".`);
      }
      router.refresh();
    } catch {
      toast.error("Erro ao atualizar natureza de consumo.");
    } finally {
      setSavingNature(false);
    }
  };

  const isIncome =
    merged.type === "income" ||
    (merged.type === "transfer" && (Boolean(merged.parentTransactionId) || merged.description.includes("(Entrada)")));
  const isParcelada = Boolean(merged.installmentTotal && merged.installmentTotal > 1);
  const currentParcelNum = merged.installmentCurrent ?? 1;

  const installmentMetrics = (() => {
    if (!isParcelada || merged.installments.length === 0) return null;

    let totalAmount = 0;
    let paidAmount = 0;
    let paidCount = 0;
    let futureAmount = 0;
    let futureCount = 0;

    for (const inst of merged.installments) {
      const val = Math.abs(Number(inst.amount));
      totalAmount += val;
      const isConsideredPaid = inst.status === "paid" || inst.installmentCurrent < currentParcelNum;
      if (isConsideredPaid) {
        paidAmount += val;
        paidCount++;
      } else {
        futureAmount += val;
        futureCount++;
      }
    }

    const progressPercent =
      merged.installments.length > 0 ? Math.round((paidCount / merged.installments.length) * 100) : 0;

    return {
      totalAmount,
      paidAmount,
      paidCount,
      futureAmount,
      futureCount,
      totalCount: merged.installments.length,
      progressPercent,
    };
  })();

  const getTypeBadge = () => {
    switch (merged.type) {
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
  };

  const getStatusBadge = () => {
    if (isVirtualTx) {
      return (
        <Badge variant="lavender">
          <Sparkles className="size-3" />
          Projeção Recorrente
        </Badge>
      );
    }
    if (merged.status === "paid") {
      return (
        <Badge variant="success">
          <CheckCircle2 className="size-3" />
          {isIncome ? "Recebido" : "Pago"}
        </Badge>
      );
    }
    return (
      <Badge variant="warning">
        <Clock className="size-3" />
        Pendente
      </Badge>
    );
  };

  const getFrequencyBadge = () => {
    if (isParcelada) {
      return (
        <Badge variant="info" className="tabular-financial">
          <Layers className="size-3" />
          Parcela {currentParcelNum} de {merged.installmentTotal}
        </Badge>
      );
    }
    if (merged.isFixed) {
      return (
        <Badge variant="warning">
          <Repeat className="size-3" />
          Fixa Mensal
        </Badge>
      );
    }
    return <Badge variant="outline">Única</Badge>;
  };

  return (
    <DialogContent className={cn("max-h-[90dvh]", isParcelada ? "sm:max-w-3xl" : "sm:max-w-xl")}>
      <DialogHeader className="space-y-3 text-left pr-8">
        <div className="flex items-start gap-3.5">
          <div
            className={cn(
              "size-12 rounded-2xl flex items-center justify-center shrink-0 border",
              merged.type === "income"
                ? "bg-income-soft text-income border-income-border"
                : merged.type === "credit_card_expense"
                  ? "bg-primary/15 text-primary border-primary/30"
                  : merged.type === "transfer"
                    ? "bg-info-soft text-info border-info-border"
                    : "bg-expense-soft text-expense border-expense-border",
            )}
          >
            {merged.category?.icon ? (
              <CategoryIcon name={merged.category.icon} className="size-6" />
            ) : merged.type === "income" ? (
              <ArrowUpCircle className="size-6" />
            ) : merged.type === "credit_card_expense" ? (
              <CreditCard className="size-6" />
            ) : merged.type === "transfer" ? (
              <ArrowRightLeft className="size-6" />
            ) : (
              <ArrowDownCircle className="size-6" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              {getTypeBadge()}
              {getStatusBadge()}
              {getFrequencyBadge()}
              {loading && <Loader2 className="size-3.5 animate-spin text-text-secondary" />}
            </div>
            <DialogTitle className="text-lg sm:text-xl font-bold leading-snug break-words">
              {merged.description}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Detalhes completos da transação {merged.description}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      {/* Destaque de Valor Principal */}
      <GlassCard
        level="glass"
        padding="sm"
        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="space-y-1">
          <span className="text-xs font-medium text-text-secondary uppercase tracking-wider">
            {isParcelada ? `Valor da Parcela (${currentParcelNum}/${merged.installmentTotal})` : "Valor da Transação"}
          </span>
          <div
            className={cn(
              "text-display-kpi tabular-financial",
              Number(merged.amount) < 0 || isIncome ? "text-income" : "text-expense",
            )}
          >
            {isIncome || Number(merged.amount) < 0 ? "+" : "-"}
            {formatCurrency(Math.abs(Number(merged.amount)))}
          </div>
        </div>

        {installmentMetrics && (
          <div className="flex items-center gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/60 text-xs">
            <div>
              <span className="text-text-secondary block">Valor Total da Compra</span>
              <span className="font-bold text-sm sm:text-base text-foreground tabular-financial">
                {formatCurrency(installmentMetrics.totalAmount)}
              </span>
            </div>
            <div className="h-7 w-px bg-border/60" />
            <div>
              <span className="text-text-secondary block">Restante</span>
              <span className="font-bold text-sm sm:text-base text-expense tabular-financial">
                {formatCurrency(installmentMetrics.futureAmount)}
              </span>
            </div>
          </div>
        )}
      </GlassCard>

      {/* Grade de Informações Detalhadas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        {/* Lançamento */}
        <div className="surface-base rounded-2xl p-3 flex items-start gap-3">
          <div className="size-8 rounded-lg bg-surface-interactive border border-glass-border flex items-center justify-center shrink-0 text-text-secondary mt-0.5">
            <Calendar className="size-4" />
          </div>
          <div className="min-w-0">
            <span className="text-xs text-text-secondary block">Data de Lançamento (Compra)</span>
            <span className="font-semibold text-foreground tabular-financial">
              {formatDateWithWeekday(merged.launchDate)}
            </span>
          </div>
        </div>

        {/* Vencimento */}
        <div className="surface-base rounded-2xl p-3 flex items-start gap-3">
          <div className="size-8 rounded-lg bg-surface-interactive border border-glass-border flex items-center justify-center shrink-0 text-text-secondary mt-0.5">
            <CalendarClock className="size-4" />
          </div>
          <div className="min-w-0">
            <span className="text-xs text-text-secondary block">
              Data de Vencimento {merged.type === "credit_card_expense" ? "(Fatura)" : "(Pagamento)"}
            </span>
            <span className="font-semibold text-foreground tabular-financial">
              {formatDateWithWeekday(merged.dueDate)}
            </span>
          </div>
        </div>

        {/* Competência / Fatura */}
        <div className="surface-base rounded-2xl p-3 flex items-start gap-3">
          <div className="size-8 rounded-lg bg-surface-interactive border border-glass-border flex items-center justify-center shrink-0 text-text-secondary mt-0.5">
            <CalendarCheck2 className="size-4" />
          </div>
          <div className="min-w-0">
            <span className="text-xs text-text-secondary block">
              {merged.type === "credit_card_expense" ? "Mês da Fatura" : "Mês de Competência"}
            </span>
            <span className="font-semibold text-foreground">
              {formatCompetencyMonth(merged.invoiceMonth || merged.competencyMonth)}
            </span>
          </div>
        </div>

        {/* Categoria e Subcategoria */}
        <div className="surface-base rounded-2xl p-3 flex items-start gap-3">
          <div className="size-8 rounded-lg bg-surface-interactive border border-glass-border flex items-center justify-center shrink-0 text-text-secondary mt-0.5">
            {merged.category?.icon ? (
              <CategoryIcon name={merged.category.icon} className="size-4" />
            ) : (
              <Tag className="size-4" />
            )}
          </div>
          <div className="min-w-0">
            <span className="text-xs text-text-secondary block">Categoria e Subcategoria</span>
            <div className="flex items-center gap-1.5 flex-wrap font-semibold text-foreground">
              <span>{merged.category?.name || "Sem categoria"}</span>
              {merged.subcategory?.name && (
                <>
                  <span className="text-text-muted">•</span>
                  <span className="text-text-secondary font-medium">{merged.subcategory.name}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Conta / Cartão / Transferência */}
        {merged.type === "transfer" ? (
          <div className="sm:col-span-2 surface-base rounded-2xl p-3 flex items-start gap-3">
            <div className="size-8 rounded-lg bg-info-soft text-info border border-info-border flex items-center justify-center shrink-0 mt-0.5">
              <ArrowRightLeft className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs text-text-secondary block">Contas da Transferência</span>
              <div className="flex items-center gap-2 flex-wrap font-semibold text-foreground mt-0.5">
                <span>{merged.originAccount?.name || merged.account?.name || "Conta Origem"}</span>
                <ArrowRight className="size-4 text-info shrink-0" />
                <span>{merged.destinationAccount?.name || "Conta Destino"}</span>
              </div>
            </div>
          </div>
        ) : merged.type === "credit_card_expense" || merged.creditCard ? (
          <div className="surface-base rounded-2xl p-3 flex items-start gap-3">
            <div className="size-8 rounded-lg bg-primary/15 text-primary border border-primary/25 flex items-center justify-center shrink-0 mt-0.5">
              <CreditCard className="size-4" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-text-secondary block">Cartão de Crédito</span>
              <span className="font-semibold text-foreground block truncate">
                {merged.creditCard?.name || "Cartão de Crédito"}
              </span>
              {merged.creditCard?.closingDay && merged.creditCard?.dueDay && (
                <span className="text-xs text-text-muted tabular-financial">
                  Fecha dia {merged.creditCard.closingDay} • Vence dia {merged.creditCard.dueDay}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="surface-base rounded-2xl p-3 flex items-start gap-3">
            <div className="size-8 rounded-lg bg-surface-interactive border border-glass-border flex items-center justify-center shrink-0 text-text-secondary mt-0.5">
              <Landmark className="size-4" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-text-secondary block">Conta Bancária / Caixa</span>
              <span className="font-semibold text-foreground block truncate">
                {merged.account?.name || "Não informada"}
              </span>
              {merged.account?.type && (
                <span className="text-xs text-text-muted">
                  {ACCOUNT_TYPE_LABELS[merged.account.type] || merged.account.type}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Data de Pagamento / ID / Empréstimo */}
        <div className="surface-base rounded-2xl p-3 flex items-start gap-3">
          <div className="size-8 rounded-lg bg-surface-interactive border border-glass-border flex items-center justify-center shrink-0 text-text-secondary mt-0.5">
            {merged.loan ? <PiggyBank className="size-4" /> : <Hash className="size-4" />}
          </div>
          <div className="min-w-0">
            {merged.loan ? (
              <>
                <span className="text-xs text-text-secondary block">Empréstimo Vinculado</span>
                <span className="font-semibold text-foreground block truncate">{merged.loan.name}</span>
                <span className="text-xs text-text-muted tabular-financial">
                  {merged.loan.type === "bank" ? "Financeira" : "Pessoal"} ({merged.loan.installments}x)
                </span>
              </>
            ) : merged.paidAt ? (
              <>
                <span className="text-xs text-text-secondary block">Data de Efetivação</span>
                <span className="font-semibold text-income tabular-financial">
                  {format(new Date(merged.paidAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                </span>
              </>
            ) : (
              <>
                <span className="text-xs text-text-secondary block">Identificador do Lançamento</span>
                <span className="font-semibold text-foreground font-mono tabular-financial">
                  {isVirtualTx ? "Projeção Automática" : `#${merged.id}`}
                </span>
                {merged.fixedTransaction && (
                  <span className="text-xs text-text-muted block tabular-financial">
                    Recorrência desde {formatFullDate(merged.fixedTransaction.startDate)}
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Observações (se houver) */}
        {merged.observations && (
          <div className="sm:col-span-2 surface-base rounded-2xl p-3 flex items-start gap-3">
            <div className="size-8 rounded-lg bg-surface-interactive border border-glass-border flex items-center justify-center shrink-0 text-text-secondary mt-0.5">
              <FileText className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs text-text-secondary block">Observações</span>
              <p className="text-xs sm:text-sm text-foreground/90 whitespace-pre-wrap break-words mt-0.5">
                {merged.observations}
              </p>
            </div>
          </div>
        )}

        {/* Natureza de Consumo (Inteligência Semanal) */}
        {canEditConsumptionNature && (
          <div className="sm:col-span-2 surface-base rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="size-8 rounded-lg bg-primary/15 text-primary border border-primary/25 flex items-center justify-center shrink-0 mt-0.5">
                <Activity className="size-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs text-text-secondary block">
                  Natureza de Consumo (Inteligência Semanal)
                </span>
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <span className="text-xs font-medium text-foreground">
                    {persistedNature ? NATURE_META[persistedNature].label : "Classificação automática na leitura"}
                  </span>
                  {persistedSource && (
                    <Badge variant="outline" className="h-5 px-2 text-xs">
                      {SOURCE_LABELS[persistedSource]}
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {savingNature && <Loader2 className="size-3.5 animate-spin text-primary" />}
              <Select
                value={persistedNature ?? ""}
                onValueChange={handleNatureChange}
                disabled={savingNature}
              >
                <SelectTrigger
                  aria-label="Definir natureza de consumo"
                  size="sm"
                  className="w-full sm:w-[205px]"
                >
                  <SelectValue placeholder="Definir manualmente..." />
                </SelectTrigger>
                <SelectContent>
                  {ALL_NATURE_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt} className="text-xs">
                      {NATURE_META[opt].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </div>

      {/* Seção de Parcelas (se a transação for parcelada) */}
      {isParcelada && merged.installments.length > 0 && installmentMetrics && (
        <div className="space-y-3 pt-3 border-t border-border/60">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="size-4 text-primary" />
              <h3 className="text-section-title text-foreground">
                Cronograma de Parcelas ({merged.installments.length}x)
              </h3>
            </div>

            <div className="flex items-center gap-3 text-xs flex-wrap">
              <span className="flex items-center gap-1.5 text-income font-medium tabular-financial">
                <span className="size-2 rounded-full bg-income" />
                Pagas / Anteriores: {installmentMetrics.paidCount} ({formatCurrency(installmentMetrics.paidAmount)})
              </span>
              <span className="flex items-center gap-1.5 text-text-secondary font-medium tabular-financial">
                <span className="size-2 rounded-full bg-warning" />
                Futuras: {installmentMetrics.futureCount} ({formatCurrency(installmentMetrics.futureAmount)})
              </span>
            </div>
          </div>

          {/* Barra de Progresso do Parcelamento */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-text-secondary">
              <span>Progresso do parcelamento</span>
              <span className="font-semibold text-foreground tabular-financial">
                {installmentMetrics.progressPercent}% concluído
              </span>
            </div>
            <Progress
              value={installmentMetrics.progressPercent}
              variant={installmentMetrics.progressPercent === 100 ? "income" : "default"}
              className="h-2"
            />
          </div>

          {/* Tabela de Parcelas */}
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="installments-table-caption"
            className="surface-base max-h-[300px] overflow-auto rounded-2xl"
          >
            <Table>
              <caption id="installments-table-caption" className="sr-only">
                Lista de parcelas anteriores pagas, parcela atual em destaque e parcelas futuras
              </caption>
              <TableHeader className="sticky top-0 z-10 bg-surface-elevated">
                <TableRow>
                  <TableHead scope="col" className="w-[140px]">
                    Parcela
                  </TableHead>
                  <TableHead scope="col">Competência</TableHead>
                  <TableHead scope="col">Vencimento</TableHead>
                  <TableHead scope="col">Data de Pagamento</TableHead>
                  <TableHead scope="col">Valor</TableHead>
                  <TableHead scope="col" className="text-right">
                    Situação
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {merged.installments.map((inst) => {
                  const isCurrent =
                    (inst.id > 0 && inst.id === Number(merged.id)) || inst.installmentCurrent === currentParcelNum;
                  const isPrevious = inst.installmentCurrent < currentParcelNum;
                  const isFuture = inst.installmentCurrent > currentParcelNum;
                  const isPaid = inst.status === "paid" || isPrevious;
                  const paymentDateLabel = isPaid ? formatFullDate(inst.paidAt ?? inst.dueDate) : "-";

                  return (
                    <TableRow
                      key={`${inst.installmentCurrent}-${inst.id}`}
                      ref={isCurrent ? currentRowRef : undefined}
                      className={cn(
                        isCurrent
                          ? "bg-primary/12 hover:bg-primary/18 border-l-3 border-l-primary font-semibold"
                          : isPaid
                            ? "bg-income-soft/30 hover:bg-income-soft/45"
                            : "hover:bg-surface-interactive/50",
                      )}
                    >
                      <TableCell className="font-medium whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className={cn("tabular-financial", isCurrent && "text-primary font-bold")}>
                            {inst.installmentCurrent}/{inst.installmentTotal}
                          </span>
                          {isCurrent && (
                            <Badge variant="default" className="h-5 px-2 text-xs font-semibold">
                              Atual
                            </Badge>
                          )}
                          {!isCurrent && isPrevious && (
                            <span className="text-xs text-text-muted font-normal">Anterior</span>
                          )}
                          {!isCurrent && isFuture && (
                            <span className="text-xs text-text-muted font-normal">Futura</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs sm:text-sm">
                        {formatShortCompetency(inst.invoiceMonth || inst.competencyMonth)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs sm:text-sm tabular-financial">
                        {formatFullDate(inst.dueDate)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "whitespace-nowrap text-xs sm:text-sm tabular-financial",
                          isPaid ? "text-income font-medium" : "text-text-muted",
                        )}
                      >
                        {paymentDateLabel}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "whitespace-nowrap text-xs sm:text-sm tabular-financial",
                          isCurrent ? "font-bold text-foreground" : "font-medium",
                        )}
                      >
                        {formatCurrency(Math.abs(Number(inst.amount)))}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {isPaid ? (
                          <Badge variant="success" className="h-5 px-2 text-xs">
                            <CheckCircle2 className="size-3" />
                            Paga
                          </Badge>
                        ) : isCurrent ? (
                          <Badge variant="lavender" className="h-5 px-2 text-xs font-semibold">
                            <Clock className="size-3" />
                            Em aberto
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="h-5 px-2 text-xs">
                            <Clock className="size-3" />
                            Futura
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Rodapé de Ações */}
      <DialogFooter className="sm:justify-between">
        <div className="flex items-center gap-2">
          {onEdit && (!isVirtualTx || Boolean(merged.isFixed)) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onEdit();
              }}
            >
              <Edit className="size-3.5" />
              Editar
            </Button>
          )}
          {onDelete && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onDelete();
              }}
            >
              <Trash className="size-3.5" />
              Excluir
            </Button>
          )}
        </div>

        <Button type="button" variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
          Fechar
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
