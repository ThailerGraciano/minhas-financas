import { getAccounts } from "@/app/actions/accounts";
import { getCategories } from "@/app/actions/categories";
import { getCreditCard, getInvoiceSummary } from "@/app/actions/credit-cards";
import { getScopedOpenFinanceReviewData } from "@/app/actions/open-finance";
import { CompetencyFilter } from "@/components/competency-filter";
import { ScopedOpenFinanceTrigger } from "@/components/open-finance/scoped-open-finance-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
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
    summary.total_amount > 0 ? Math.round((summary.paid_amount / summary.total_amount) * 100) : 0;

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  };

  return (
    <div className="container mx-auto px-0 py-2 sm:py-4 md:p-8 space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/credit-cards">
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <CreditCardIcon className="w-6 h-6 text-orange-500" />
              {card.name}
            </h1>
            <p className="text-muted-foreground text-sm">Gestão de faturas e pagamentos</p>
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

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 bg-card/70 backdrop-blur-xl rounded-2xl border border-white/[0.08] shadow-[inset_0_1px_1px_rgba(255,255,255,0.08),0_8px_24px_rgba(0,0,0,0.35)]">
        <CompetencyFilter closingDay={card.closingDay} defaultMonth={getDefaultCompetencyMonth(card.closingDay)} />
      </div>

      {/* Collapsible Dashboard Group */}
      <InvoiceDashboardSection transactions={summary.transactions} />

      {/* Visual Summary */}
      <div className="grid gap-6 md:grid-cols-4">
        <Card className="md:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-muted-foreground" />
              Resumo do Cartão
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Limite Total</p>
              <p className="font-semibold">{formatCurrency(Number(card.creditLimit))}</p>
            </div>
            <div className="flex justify-between border-t pt-3">
              <div>
                <p className="text-xs text-muted-foreground">Fecha dia</p>
                <p className="font-medium text-sm">{card.closingDay}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Vence dia</p>
                <p className="font-medium text-sm">{card.dueDay}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Status da Fatura</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-3 gap-2 md:gap-4">
              <div className="min-w-0">
                <p className="text-[10px] md:text-xs text-muted-foreground mb-1 truncate">Valor Total</p>
                <p className="text-sm md:text-xl font-bold truncate">{formatCurrency(summary.total_amount)}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] md:text-xs text-muted-foreground mb-1 truncate">Valor Pago</p>
                <p className="text-sm md:text-xl font-bold text-green-500 truncate">
                  {formatCurrency(summary.paid_amount)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] md:text-xs text-muted-foreground mb-1 truncate" title="Restante a Pagar">
                  Restante
                </p>
                <p className="text-sm md:text-xl font-bold text-red-500 truncate">
                  {formatCurrency(summary.pending_amount)}
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-medium">
                <span>Progresso do Pagamento</span>
                <span>{progressPercentage}%</span>
              </div>
              <Progress value={progressPercentage} className="h-2" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pending Open Finance Callout */}
      {isLinkedToOpenFinance && scopedOpenFinance && scopedOpenFinance.stagedCounts.pending > 0 && (
        <Card className="bg-primary/[0.08] border border-primary/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/20 text-primary">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {scopedOpenFinance.stagedCounts.pending}{" "}
                {scopedOpenFinance.stagedCounts.pending === 1
                  ? "lançamento do Open Finance aguardando aprovação"
                  : "lançamentos do Open Finance aguardando aprovação"}
              </p>
              <p className="text-xs text-muted-foreground truncate">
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
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 sm:px-6 flex-wrap">
          <CardTitle className="text-sm md:text-lg shrink-0">Despesas da Fatura - {currentMonth}</CardTitle>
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
                <Sparkles className="w-4 h-4 text-purple-400" />
                <span>Importar / Conciliar (IA)</span>
              </Link>
            </Button>
            <ExportCSVButton transactions={summary.transactions} invoiceMonth={currentMonth} cardName={card.name} />
          </div>
        </CardHeader>
        <CardContent className="px-2 sm:px-6">
          {summary.transactions.length === 0 ? (
            <div className="text-center p-8 text-muted-foreground border rounded-lg border-dashed">
              Nenhuma despesa registrada nesta fatura.
            </div>
          ) : (
            <InvoiceTransactionList transactions={summary.transactions} categories={categories} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
