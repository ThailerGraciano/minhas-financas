import { getAccounts } from "@/app/actions/accounts";
import { getCategories } from "@/app/actions/categories";
import { getCreditCard, getInvoiceSummary } from "@/app/actions/credit-cards";
import { getScopedOpenFinanceReviewData } from "@/app/actions/open-finance";
import { CompetencyFilter } from "@/components/competency-filter";
import { ScopedOpenFinanceTrigger } from "@/components/open-finance/scoped-open-finance-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { IconButton } from "@/components/ui/icon-button";
import { Progress } from "@/components/ui/progress";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { ArrowLeft, CalendarClock, CreditCard as CreditCardIcon, RefreshCw, Sparkles } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdjustInvoiceDialog } from "./adjust-invoice-dialog";
import { ExportCSVButton } from "./export-csv-button";
import { InvoiceDashboardSection } from "./invoice-dashboard-section";
import { InvoiceTransactionList } from "./invoice-transaction-list";
import { PayInvoiceDialog } from "./pay-invoice-dialog";
import { PrepayInvoiceDialog } from "./prepay-invoice-dialog";

export default async function CreditCardInvoicePage(props: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await props.params;
  const id = Number(params.id);

  if (isNaN(id)) {
    notFound();
  }

  const searchParams = await props.searchParams;
  const monthParam = searchParams?.month as string | undefined;
  const card = await getCreditCard(id);

  if (!card) {
    notFound();
  }

  const currentMonth = monthParam || getDefaultCompetencyMonth(card.closingDay);

  const [summary, accounts, categories, scopedOpenFinance] = await Promise.all([
    getInvoiceSummary(id, currentMonth),
    getAccounts(),
    getCategories(),
    getScopedOpenFinanceReviewData({ kind: "credit_card", id }),
  ]);

  const isLinkedToOpenFinance = Boolean(scopedOpenFinance && scopedOpenFinance.links.length > 0);
  const openFinanceInstitutions = scopedOpenFinance
    ? Array.from(new Set(scopedOpenFinance.links.map((l) => l.institutionName)))
    : [];

  const progressPercentage =
    summary.total_amount > 0 ? Math.min(100, Math.max(0, Math.round((summary.paid_amount / summary.total_amount) * 100))) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <IconButton variant="glass" size="default" aria-label="Voltar para Cartões" tooltip="Voltar para Cartões" asChild>
            <Link href="/credit-cards">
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
          <AdjustInvoiceDialog creditCardId={id} competencyMonth={currentMonth} totalAmount={summary.total_amount} />
          <PrepayInvoiceDialog
            creditCardId={id}
            competencyMonth={currentMonth}
            pendingAmount={summary.pending_amount}
            accounts={accounts}
          />
          <PayInvoiceDialog
            creditCardId={id}
            competencyMonth={currentMonth}
            pendingAmount={summary.pending_amount}
            accounts={accounts}
          />
        </div>
      </div>

      <GlassCard level="glass" padding="sm" className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <CompetencyFilter closingDay={card.closingDay} defaultMonth={getDefaultCompetencyMonth(card.closingDay)} />
      </GlassCard>

      {/* Collapsible Dashboard Group */}
      <InvoiceDashboardSection transactions={summary.transactions} />

      {/* Visual Summary */}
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
                <p className="text-sm sm:text-base md:text-xl font-bold text-foreground tabular-financial truncate">
                  {formatCurrency(summary.total_amount)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-text-secondary mb-1 truncate">Valor Pago</p>
                <p className="text-sm sm:text-base md:text-xl font-bold text-income tabular-financial truncate">
                  {formatCurrency(summary.paid_amount)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-text-secondary mb-1 truncate" title="Restante a Pagar">
                  Restante
                </p>
                <p
                  className={cn(
                    "text-sm sm:text-base md:text-xl font-bold tabular-financial truncate",
                    summary.pending_amount > 0 ? "text-expense" : "text-text-secondary",
                  )}
                >
                  {formatCurrency(summary.pending_amount)}
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-text-secondary">Progresso do Pagamento</span>
                <span className="tabular-financial text-foreground">{formatPercentage(progressPercentage, 0)}</span>
              </div>
              <Progress
                value={progressPercentage}
                variant={progressPercentage >= 100 ? "income" : "default"}
                className="h-2"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pending Open Finance Callout */}
      {isLinkedToOpenFinance && scopedOpenFinance && scopedOpenFinance.stagedCounts.pending > 0 && (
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
                {scopedOpenFinance.stagedCounts.pending}{" "}
                {scopedOpenFinance.stagedCounts.pending === 1
                  ? "lançamento do Open Finance aguardando aprovação"
                  : "lançamentos do Open Finance aguardando aprovação"}
              </p>
              <p className="text-xs text-text-secondary truncate">
                Revise, renomeie e categorize antes de lançar na fatura de {card.name}.
              </p>
            </div>
          </div>

          <ScopedOpenFinanceTrigger
            targetKind="credit_card"
            targetId={id}
            targetName={card.name}
            pendingCount={scopedOpenFinance.stagedCounts.pending}
            institutionNames={openFinanceInstitutions}
            initialData={scopedOpenFinance}
            triggerVariant="button"
            buttonLabel="Revisar e Importar"
          />
        </Card>
      )}

      {/* Expenses Table */}
      <Card variant="glass">
        <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 sm:px-6 flex-wrap">
          <CardTitle className="text-section-title shrink-0">Despesas da Fatura - {currentMonth}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {isLinkedToOpenFinance && scopedOpenFinance && (
              <ScopedOpenFinanceTrigger
                targetKind="credit_card"
                targetId={id}
                targetName={card.name}
                pendingCount={scopedOpenFinance.stagedCounts.pending}
                institutionNames={openFinanceInstitutions}
                initialData={scopedOpenFinance}
                triggerVariant="compact-outline"
                buttonLabel="Open Finance"
              />
            )}
            <Button variant="outline" size="sm" className="h-8 text-xs sm:text-sm gap-2" asChild>
              <Link href={`/credit-cards/${id}/reconcile?month=${currentMonth}`}>
                <Sparkles className="size-4 text-primary" />
                <span>Importar / Conciliar (IA)</span>
              </Link>
            </Button>
            <ExportCSVButton transactions={summary.transactions} invoiceMonth={currentMonth} cardName={card.name} />
          </div>
        </CardHeader>
        <CardContent className="px-2 sm:px-6">
          {summary.transactions.length === 0 ? (
            <EmptyState
              icon={<CreditCardIcon className="size-5 text-text-secondary" />}
              title="Nenhuma despesa registrada nesta fatura."
              description="Os lançamentos desta competência aparecerão aqui."
              surface="transparent"
              size="sm"
            />
          ) : (
            <InvoiceTransactionList transactions={summary.transactions} categories={categories} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
