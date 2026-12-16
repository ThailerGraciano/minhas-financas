"use client";

import { TransactionsClientPage } from "@/app/(main)/transactions/transactions-client-page";
import { EditTransactionDialog } from "@/components/edit-transaction-dialog";
import { RecentTransactionsSheet } from "@/components/recent-transactions-sheet";
import { TransactionDetailsDialog } from "@/components/transaction-details-dialog";
import {
  AmbientGlow,
  AmountCard,
  ClosedInvoiceDialog,
  DatesCard,
  DetailsCard,
  FormFooter,
  FormHeader,
  PaymentCard,
  RecurrenceCard,
  type RecurrenceKind,
} from "@/components/transaction-form";
import { TransactionFormDialog } from "@/components/transaction-form-dialog";
import { getTransactionAccent, type TransactionTab } from "@/components/transaction-theme";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { GlassCard } from "@/components/ui/glass-card";
import { orderByMostUsedCategory } from "@/lib/category-utils";
import { addMonths, format, parseISO } from "date-fns";
import { Eye, FileEdit, History, Layers, Plus, Receipt, SlidersHorizontal } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  PREVIEW_ACCOUNTS_LIST,
  PREVIEW_CLOSING_DAY,
  PREVIEW_MONTH,
  PREVIEW_OPEN_FINANCE_BY_ACCOUNT,
  PREVIEW_TRANSACTION_FORM_DATA,
  PREVIEW_TRANSACTIONS,
} from "../fixtures";

function PopulatedTransactionFormPreviewModal({
  open,
  onOpenChange,
  initialTab,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab: TransactionTab;
}) {
  const [tab, setTab] = useState<TransactionTab>(initialTab);
  const [amount, setAmount] = useState<number | undefined>(649.9);
  const [description, setDescription] = useState("Compra com dados da fixture");
  const [launchDate, setLaunchDate] = useState("2026-12-15");
  const [dueDate, setDueDate] = useState("2026-12-15");
  const [dueEdited, setDueEdited] = useState(false);
  const [categoryId, setCategoryId] = useState("2");
  const [subcategoryId, setSubcategoryId] = useState("201");
  const [payment, setPayment] = useState<"account" | "credit_card">("credit_card");
  const [accountId, setAccountId] = useState("1");
  const [incomeAccountId, setIncomeAccountId] = useState("1");
  const [originId, setOriginId] = useState("1");
  const [destinationId, setDestinationId] = useState("2");
  const [cardId, setCardId] = useState("1");
  const [invoiceMonth, setInvoiceMonth] = useState(PREVIEW_MONTH);
  const [kind, setKind] = useState<RecurrenceKind>("installment");
  const [installment, setInstallment] = useState("1");
  const [totalInstallments, setTotalInstallments] = useState("6");
  const [isTotalAmount, setIsTotalAmount] = useState(true);
  const [isPaid, setIsPaid] = useState(true);
  const [closedInvoiceOpen, setClosedInvoiceOpen] = useState(false);

  const accent = useMemo(() => getTransactionAccent(tab), [tab]);

  const categories = useMemo(
    () =>
      orderByMostUsedCategory(
        PREVIEW_TRANSACTION_FORM_DATA.categories.filter(
          (item) => item.type === (tab === "income" ? "income" : "expense"),
        ),
      ),
    [tab],
  );

  const selectedCategory = useMemo(
    () => categories.find((item) => item.id === Number(categoryId)),
    [categories, categoryId],
  );

  const subcategories = useMemo(() => selectedCategory?.subcategories ?? [], [selectedCategory]);

  const card = useMemo(
    () => PREVIEW_TRANSACTION_FORM_DATA.creditCards.find((item) => item.id === Number(cardId)),
    [cardId],
  );

  const invoiceOptions = useMemo(() => {
    if (!card) return [];
    const date = parseISO(launchDate);
    const defaultMonth = date.getDate() >= card.closingDay ? addMonths(date, 1) : date;
    const base = new Date(defaultMonth.getFullYear(), defaultMonth.getMonth(), 1);
    return [-1, 0, 1, 2].map((offset) => addMonths(base, offset));
  }, [card, launchDate]);

  const effectiveDueDate = useMemo(() => {
    if (tab === "expense" && payment === "credit_card" && card && invoiceMonth) {
      return `${invoiceMonth}-${String(card.dueDay).padStart(2, "0")}`;
    }
    return dueEdited ? dueDate : launchDate;
  }, [tab, payment, card, invoiceMonth, dueEdited, dueDate, launchDate]);

  const monthlyAmount = useMemo(() => {
    const val = amount || 0;
    const total = Math.max(1, Number(totalInstallments) || 1);
    return isTotalAmount ? val / total : val;
  }, [amount, totalInstallments, isTotalAmount]);

  const handleTabChange = (nextTab: TransactionTab) => {
    setTab(nextTab);
    if (nextTab === "income") {
      setCategoryId("8");
      setSubcategoryId("801");
      setPayment("account");
      setKind("single");
    } else if (nextTab === "expense") {
      setCategoryId("2");
      setSubcategoryId("201");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <>
          <DialogContent
            showCloseButton={false}
            overlayClassName="fixed inset-0 z-50 bg-background/75 backdrop-blur-sm transition-colors duration-200 overflow-hidden flex items-end sm:items-center justify-center p-0 sm:p-4"
            overlayChildren={<AmbientGlow accent={accent} />}
            className="fixed z-50 flex flex-col overflow-hidden gap-0 p-0 text-foreground border border-glass-border-elevated outline-none top-auto bottom-0 left-0 right-0 translate-x-0 translate-y-0 w-full max-w-full rounded-t-3xl rounded-b-none max-h-[92vh] sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:-translate-y-1/2 sm:max-w-xl sm:rounded-[28px] sm:max-h-[88vh] surface-glass-elevated"
          >
            <DialogTitle className="sr-only">Preview Populado — Nova Transação</DialogTitle>
            <DialogDescription className="sr-only">
              Visualização completa do modal modular com dados de fixture
            </DialogDescription>

            <FormHeader tab={tab} accent={accent} onTabChange={handleTabChange} />

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-4.5 scrollbar-thin">
              <AmountCard
                amount={amount}
                onAmountChange={setAmount}
                tab={tab}
                accent={accent}
                canShowStatus={!(tab === "expense" && payment === "credit_card")}
                isPaid={isPaid}
                onToggleStatus={() => setIsPaid((prev) => !prev)}
              />

              <DetailsCard
                tab={tab}
                description={description}
                onDescriptionChange={setDescription}
                categoryId={categoryId}
                onCategoryChange={(val) => {
                  setCategoryId(val);
                  const nextCat = categories.find((c) => c.id === Number(val));
                  setSubcategoryId(nextCat?.subcategories[0] ? String(nextCat.subcategories[0].id) : "");
                }}
                categories={categories}
                selectedCategory={selectedCategory}
                subcategoryId={subcategoryId}
                onSubcategoryChange={setSubcategoryId}
                subcategories={subcategories}
                accounts={PREVIEW_TRANSACTION_FORM_DATA.accounts}
                originId={originId}
                onOriginChange={setOriginId}
                destinationId={destinationId}
                onDestinationChange={setDestinationId}
                onQuickCategoryCreated={() => undefined}
              />

              <PaymentCard
                tab={tab}
                accent={accent}
                payment={payment}
                onPaymentChange={setPayment}
                accountId={accountId}
                onAccountIdChange={setAccountId}
                incomeAccountId={incomeAccountId}
                onIncomeAccountIdChange={setIncomeAccountId}
                accounts={PREVIEW_TRANSACTION_FORM_DATA.accounts}
                cardId={cardId}
                onCardChange={setCardId}
                creditCards={PREVIEW_TRANSACTION_FORM_DATA.creditCards}
                card={card}
                invoiceOptions={invoiceOptions}
                invoiceMonth={invoiceMonth}
                onInvoiceMonthChange={setInvoiceMonth}
              />

              <DatesCard
                launchDate={launchDate}
                onLaunchDateChange={(nextDate) => {
                  setLaunchDate(nextDate);
                  if (card) {
                    const parsed = parseISO(nextDate);
                    const nextMonth = parsed.getDate() >= card.closingDay ? addMonths(parsed, 1) : parsed;
                    setInvoiceMonth(format(nextMonth, "yyyy-MM"));
                  }
                }}
                effectiveDueDate={effectiveDueDate}
                onDueDateChange={(val) => {
                  setDueDate(val);
                  setDueEdited(true);
                }}
                isCreditCard={tab === "expense" && payment === "credit_card"}
              />

              <RecurrenceCard
                accent={accent}
                kind={kind}
                onKindChange={setKind}
                installment={installment}
                onInstallmentChange={setInstallment}
                totalInstallments={totalInstallments}
                onTotalInstallmentsChange={setTotalInstallments}
                isTotalAmount={isTotalAmount}
                onIsTotalAmountChange={setIsTotalAmount}
                monthlyAmount={monthlyAmount}
              />
            </div>

            <FormFooter
              accent={accent}
              kind={kind}
              installment={installment}
              totalInstallments={totalInstallments}
              amount={amount}
              monthlyAmount={monthlyAmount}
              pending={false}
              onSave={(closeAfter) => {
                toast.info("Modo preview: nenhuma transação foi gravada no banco.");
                if (closeAfter) {
                  onOpenChange(false);
                }
              }}
            />
          </DialogContent>

          <ClosedInvoiceDialog
            open={closedInvoiceOpen}
            onOpenChange={setClosedInvoiceOpen}
            accent={accent}
            onConfirm={() => setClosedInvoiceOpen(false)}
          />
        </>
      ) : null}
    </Dialog>
  );
}

export function TransactionsPreview() {
  const [formOpen, setFormOpen] = useState(false);
  const [formTab, setFormTab] = useState<TransactionTab>("expense");
  const [populatedFormOpen, setPopulatedFormOpen] = useState(false);
  const [populatedTab, setPopulatedTab] = useState<TransactionTab>("expense");
  const [editOpen, setEditOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  const [filterByAccount, setFilterByAccount] = useState(false);

  const sampleEditableTx = PREVIEW_TRANSACTIONS[4];
  const sampleInstallmentTx = PREVIEW_TRANSACTIONS[5];

  const openRealForm = (tab: TransactionTab) => {
    setFormTab(tab);
    setFormOpen(true);
  };

  const openPopulatedForm = (tab: TransactionTab) => {
    setPopulatedTab(tab);
    setPopulatedFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <GlassCard level="glass" padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="lavender">Preview Harness</Badge>
            <span className="text-xs font-medium text-text-secondary">
              Gatilhos diretos para modais, abas e drawer da página de Transações
            </span>
          </div>

          <Button
            type="button"
            variant={filterByAccount ? "default" : "outline"}
            size="xs"
            onClick={() => setFilterByAccount((prev) => !prev)}
          >
            <SlidersHorizontal className="size-3.5" />
            {filterByAccount ? "Conta filtrada (NuConta)" : "Simular filtro por conta"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="xs" variant="glass" onClick={() => openRealForm("expense")}>
            <Plus className="size-3.5 text-expense" />
            Modal Real: Despesa
          </Button>
          <Button type="button" size="xs" variant="glass" onClick={() => openRealForm("income")}>
            <Plus className="size-3.5 text-income" />
            Modal Real: Receita
          </Button>
          <Button type="button" size="xs" variant="glass" onClick={() => openRealForm("transfer")}>
            <Plus className="size-3.5 text-info" />
            Modal Real: Transferência
          </Button>
          <Button type="button" size="xs" variant="default" onClick={() => openPopulatedForm("expense")}>
            <Layers className="size-3.5" />
            Form Modular Populado (Fixtures)
          </Button>
          <Button type="button" size="xs" variant="outline" onClick={() => setEditOpen(true)}>
            <FileEdit className="size-3.5" />
            Editar Transação
          </Button>
          <Button type="button" size="xs" variant="outline" onClick={() => setDetailsOpen(true)}>
            <Eye className="size-3.5" />
            Detalhes (Parcelada)
          </Button>
          <Button type="button" size="xs" variant="outline" onClick={() => setRecentOpen(true)}>
            <History className="size-3.5" />
            Últimos Cadastros
          </Button>
        </div>
      </GlassCard>

      <Suspense
        fallback={
          <div className="surface-base flex items-center gap-2 rounded-2xl p-6 text-sm text-text-secondary">
            <Receipt className="size-4 text-primary" />
            <span>Carregando visualização de transações...</span>
          </div>
        }
      >
        <TransactionsClientPage
          closingDay={PREVIEW_CLOSING_DAY}
          initialTransactions={PREVIEW_TRANSACTIONS}
          initialAccountId={filterByAccount ? 1 : undefined}
          accounts={PREVIEW_ACCOUNTS_LIST}
          linkedOpenFinance={filterByAccount ? PREVIEW_OPEN_FINANCE_BY_ACCOUNT[1] : null}
          selectedAccountName={filterByAccount ? "NuConta Principal" : null}
        />
      </Suspense>

      <TransactionFormDialog
        key={`real-form-${formTab}-${formOpen ? "open" : "closed"}`}
        open={formOpen}
        onOpenChange={setFormOpen}
        initialTab={formTab}
      />

      <PopulatedTransactionFormPreviewModal
        key={`populated-form-${populatedTab}-${populatedFormOpen ? "open" : "closed"}`}
        open={populatedFormOpen}
        onOpenChange={setPopulatedFormOpen}
        initialTab={populatedTab}
      />

      <EditTransactionDialog
        transaction={sampleEditableTx}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      <TransactionDetailsDialog
        transaction={sampleInstallmentTx}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        onEdit={() => {
          setDetailsOpen(false);
          setEditOpen(true);
        }}
      />

      <RecentTransactionsSheet
        open={recentOpen}
        onOpenChange={setRecentOpen}
        currentSelectedMonth={PREVIEW_MONTH}
      />
    </div>
  );
}
