"use client";

import { CreditCardFormDialog } from "@/app/(main)/credit-cards/credit-card-form-dialog";
import { CreditCardsClientPage } from "@/app/(main)/credit-cards/credit-cards-client-page";
import { AdjustInvoiceDialog } from "@/app/(main)/credit-cards/[id]/adjust-invoice-dialog";
import { ExportCSVButton } from "@/app/(main)/credit-cards/[id]/export-csv-button";
import { InvoiceDashboardSection } from "@/app/(main)/credit-cards/[id]/invoice-dashboard-section";
import { InvoiceTransactionList } from "@/app/(main)/credit-cards/[id]/invoice-transaction-list";
import { PayInvoiceDialog } from "@/app/(main)/credit-cards/[id]/pay-invoice-dialog";
import { PrepayInvoiceDialog } from "@/app/(main)/credit-cards/[id]/prepay-invoice-dialog";
import {
  InvoiceReconciliationView,
  type ReconciliationCategoryOption,
} from "@/app/(main)/credit-cards/[id]/reconcile/invoice-reconciliation-view";
import { CompetencyFilter } from "@/components/competency-filter";
import { ScopedOpenFinanceTrigger } from "@/components/open-finance/scoped-open-finance-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GlassCard } from "@/components/ui/glass-card";
import { IconButton } from "@/components/ui/icon-button";
import { Progress } from "@/components/ui/progress";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { ArrowLeft, CalendarClock, CreditCard as CreditCardIcon, RefreshCw, Sparkles } from "lucide-react";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import {
  PREVIEW_CLOSING_DAY,
  PREVIEW_CREDIT_CARDS_WITH_SUMMARY,
  PREVIEW_DB_ACCOUNTS,
  PREVIEW_DB_CATEGORIES,
  PREVIEW_DB_CREDIT_CARDS,
  PREVIEW_DB_SUBCATEGORIES,
  PREVIEW_INVOICE_SUMMARY,
  PREVIEW_MONTH,
  PREVIEW_OPEN_FINANCE_BY_CARD,
  PREVIEW_SCOPED_OPEN_FINANCE_CARD,
} from "../fixtures";

function usePreviewCategoriesWithSubs(): ReconciliationCategoryOption[] {
  return useMemo(
    () =>
      PREVIEW_DB_CATEGORIES.map((category) => ({
        id: category.id,
        name: category.name,
        type: category.type,
        icon: category.icon,
        subcategories: PREVIEW_DB_SUBCATEGORIES.filter((sub) => sub.categoryId === category.id).map((sub) => ({
          id: sub.id,
          name: sub.name,
          categoryId: sub.categoryId,
        })),
      })),
    [],
  );
}

const PREVIEW_CARD_CATEGORY_TOTALS = [
  { category: "Mercado", value: 1460.7 },
  { category: "Transporte", value: 989.6 },
  { category: "Lazer & Viagens", value: 649.9 },
  { category: "Alimentação", value: 294.5 },
  { category: "Saúde", value: 210.4 },
  { category: "Assinaturas & Cloud", value: 189.0 },
];

export function CreditCardsPreview() {
  return (
    <div className="space-y-6">
      <div className="flex flex-row justify-between items-center gap-4">
        <div>
          <h1 className="text-page-title text-foreground">Cartões</h1>
          <p className="text-subtitle hidden md:block mt-0.5">Gerencie seus limites e faturas.</p>
        </div>
        <CreditCardFormDialog />
      </div>

      <Suspense fallback={null}>
        <CreditCardsClientPage
          closingDay={PREVIEW_CLOSING_DAY}
          initialCards={PREVIEW_CREDIT_CARDS_WITH_SUMMARY}
          openFinanceByCardId={PREVIEW_OPEN_FINANCE_BY_CARD}
          initialCategoryData={PREVIEW_CARD_CATEGORY_TOTALS}
          initialMonth={PREVIEW_MONTH}
        />
      </Suspense>
    </div>
  );
}

export function CreditCardDetailPreview() {
  const card = PREVIEW_DB_CREDIT_CARDS[0];
  const summary = PREVIEW_INVOICE_SUMMARY;
  const categories = usePreviewCategoriesWithSubs();
  const [selectedMonth, setSelectedMonth] = useState(PREVIEW_MONTH);

  const progressPercentage =
    summary.total_amount > 0 ? Math.round((summary.paid_amount / summary.total_amount) * 100) : 0;

  const openFinanceInstitutions = useMemo(
    () => Array.from(new Set(PREVIEW_SCOPED_OPEN_FINANCE_CARD.links.map((link) => link.institutionName))),
    [],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <IconButton variant="glass" size="default" aria-label="Voltar para Cartões" asChild>
            <Link href="/design-system/preview/credit-cards">
              <ArrowLeft className="size-4" />
            </Link>
          </IconButton>
          <div>
            <h1 className="text-page-title text-foreground flex items-center gap-2.5">
              <CreditCardIcon className="size-6 text-primary shrink-0" />
              <span>{card.name}</span>
            </h1>
            <p className="text-subtitle mt-0.5">Gestão de faturas e pagamentos</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <AdjustInvoiceDialog
            creditCardId={card.id}
            competencyMonth={selectedMonth}
            totalAmount={summary.total_amount}
          />
          <PrepayInvoiceDialog
            creditCardId={card.id}
            competencyMonth={selectedMonth}
            pendingAmount={summary.pending_amount}
            accounts={PREVIEW_DB_ACCOUNTS}
          />
          <PayInvoiceDialog
            creditCardId={card.id}
            competencyMonth={selectedMonth}
            pendingAmount={summary.pending_amount}
            accounts={PREVIEW_DB_ACCOUNTS}
          />
        </div>
      </div>

      <GlassCard level="glass" padding="sm" className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <CompetencyFilter
          closingDay={card.closingDay}
          defaultMonth={PREVIEW_MONTH}
          value={selectedMonth}
          onChange={setSelectedMonth}
        />
      </GlassCard>

      <InvoiceDashboardSection transactions={summary.transactions} />

      <div className="grid gap-6 md:grid-cols-4">
        <Card variant="glass" className="md:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <CalendarClock className="size-4 text-text-secondary" />
              Resumo do Cartão
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-xs text-text-secondary mb-1">Limite Total</p>
              <p className="text-metric-sm text-foreground tabular-financial">
                {formatCurrency(Number(card.creditLimit))}
              </p>
            </div>
            <div className="flex justify-between border-t border-glass-border pt-3">
              <div>
                <p className="text-xs text-text-secondary">Fecha dia</p>
                <p className="font-semibold text-sm tabular-financial">{card.closingDay}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-text-secondary">Vence dia</p>
                <p className="font-semibold text-sm tabular-financial">{card.dueDay}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card variant="glass" className="md:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Status da Fatura</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-3 gap-2 md:gap-4">
              <div className="min-w-0">
                <p className="text-xs text-text-secondary mb-1 truncate">Valor Total</p>
                <p className="text-base md:text-xl font-bold text-foreground tabular-financial truncate">
                  {formatCurrency(summary.total_amount)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-text-secondary mb-1 truncate">Valor Pago</p>
                <p className="text-base md:text-xl font-bold text-income tabular-financial truncate">
                  {formatCurrency(summary.paid_amount)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-text-secondary mb-1 truncate">Restante</p>
                <p className="text-base md:text-xl font-bold text-expense tabular-financial truncate">
                  {formatCurrency(summary.pending_amount)}
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-text-secondary">Progresso do Pagamento</span>
                <span className="tabular-financial text-foreground">
                  {formatPercentage(progressPercentage, 0)}
                </span>
              </div>
              <Progress value={progressPercentage} className="h-2" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card
        variant="glass"
        className="border-primary/30 bg-primary/8 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 border border-primary/30 text-primary">
            <RefreshCw className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {PREVIEW_SCOPED_OPEN_FINANCE_CARD.stagedCounts.pending} lançamentos do Open Finance aguardando
              aprovação
            </p>
            <p className="text-xs text-text-secondary truncate">
              Revise, renomeie e categorize antes de lançar na fatura de {card.name}.
            </p>
          </div>
        </div>

        <ScopedOpenFinanceTrigger
          targetKind="credit_card"
          targetId={card.id}
          targetName={card.name}
          pendingCount={PREVIEW_SCOPED_OPEN_FINANCE_CARD.stagedCounts.pending}
          institutionNames={openFinanceInstitutions}
          initialData={PREVIEW_SCOPED_OPEN_FINANCE_CARD}
          triggerVariant="button"
          buttonLabel="Revisar e Importar"
        />
      </Card>

      <Card variant="glass">
        <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 sm:px-6 flex-wrap">
          <CardTitle className="text-sm md:text-lg shrink-0">
            Despesas da Fatura - {selectedMonth}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <ScopedOpenFinanceTrigger
              targetKind="credit_card"
              targetId={card.id}
              targetName={card.name}
              pendingCount={PREVIEW_SCOPED_OPEN_FINANCE_CARD.stagedCounts.pending}
              institutionNames={openFinanceInstitutions}
              initialData={PREVIEW_SCOPED_OPEN_FINANCE_CARD}
              triggerVariant="compact-outline"
              buttonLabel="Open Finance"
            />
            <Button variant="outline" size="sm" className="h-8 text-xs sm:text-sm gap-2" asChild>
              <Link href="/design-system/preview/credit-card-reconcile">
                <Sparkles className="size-4 text-primary" />
                <span>Importar / Conciliar (IA)</span>
              </Link>
            </Button>
            <ExportCSVButton
              transactions={summary.transactions}
              invoiceMonth={selectedMonth}
              cardName={card.name}
            />
          </div>
        </CardHeader>
        <CardContent className="px-2 sm:px-6">
          <InvoiceTransactionList transactions={summary.transactions} categories={categories} />
        </CardContent>
      </Card>
    </div>
  );
}

export function CreditCardReconcilePreview() {
  const card = PREVIEW_DB_CREDIT_CARDS[0];
  const categories = usePreviewCategoriesWithSubs();

  const netInvoiceTotal = useMemo(
    () => PREVIEW_INVOICE_SUMMARY.transactions.reduce((acc, tx) => acc + Number(tx.amount), 0),
    [],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <IconButton variant="glass" size="default" aria-label="Voltar para fatura" asChild>
            <Link href="/design-system/preview/credit-card-detail">
              <ArrowLeft className="size-4" />
            </Link>
          </IconButton>
          <div>
            <h1 className="text-page-title text-foreground flex items-center gap-2">
              <Sparkles className="size-5 sm:size-6 text-primary shrink-0" />
              <span>Conciliação de Fatura — {card.name}</span>
            </h1>
            <p className="text-subtitle">
              Competência <strong className="text-foreground">{PREVIEW_MONTH}</strong> • Importe CSV ou PDF para
              comparar com o aplicativo
            </p>
          </div>
        </div>
      </div>

      <InvoiceReconciliationView
        creditCardId={card.id}
        competencyMonth={PREVIEW_MONTH}
        currentTotal={netInvoiceTotal}
        isInvoicePaid={false}
        categories={categories}
      />
    </div>
  );
}
