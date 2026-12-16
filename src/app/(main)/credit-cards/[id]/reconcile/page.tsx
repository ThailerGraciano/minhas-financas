import { getCategories } from "@/app/actions/categories";
import { getCreditCard, getInvoiceSummary } from "@/app/actions/credit-cards";
import { PageHeader } from "@/components/page-header";
import { IconButton } from "@/components/ui/icon-button";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { ArrowLeft, Sparkles } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceReconciliationView } from "./invoice-reconciliation-view";

export default async function ReconcileInvoicePage(props: {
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

  const [summary, categories] = await Promise.all([
    getInvoiceSummary(id, currentMonth),
    getCategories(),
  ]);

  const netInvoiceTotal = summary.transactions.reduce((acc, tx) => acc + Number(tx.amount), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        leading={
          <IconButton variant="glass" size="default" aria-label="Voltar para fatura" tooltip="Voltar para fatura" asChild>
            <Link href={`/credit-cards/${id}?month=${currentMonth}`}>
              <ArrowLeft className="size-4" />
            </Link>
          </IconButton>
        }
        icon={<Sparkles className="size-5" />}
        title={`Conciliação de Fatura — ${card.name}`}
        subtitle={
          <>
            Competência <strong className="text-foreground">{currentMonth}</strong> • Importe CSV ou PDF para comparar
            com o aplicativo
          </>
        }
      />

      <InvoiceReconciliationView
        creditCardId={id}
        competencyMonth={currentMonth}
        currentTotal={netInvoiceTotal}
        isInvoicePaid={summary.total_amount > 0 && summary.pending_amount <= 0}
        categories={categories}
      />
    </div>
  );
}
