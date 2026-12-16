import { getCategories } from "@/app/actions/categories";
import { getCreditCard, getInvoiceSummary } from "@/app/actions/credit-cards";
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <IconButton variant="glass" size="default" aria-label="Voltar para fatura" tooltip="Voltar para fatura" asChild>
            <Link href={`/credit-cards/${id}?month=${currentMonth}`}>
              <ArrowLeft className="size-4" />
            </Link>
          </IconButton>
          <div>
            <h1 className="text-page-title text-foreground flex items-center gap-2">
              <Sparkles className="size-5 sm:size-6 text-primary shrink-0" />
              <span>Conciliação de Fatura — {card.name}</span>
            </h1>
            <p className="text-subtitle mt-0.5">
              Competência <strong className="text-foreground">{currentMonth}</strong> • Importe CSV ou PDF para comparar
              com o aplicativo
            </p>
          </div>
        </div>
      </div>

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
