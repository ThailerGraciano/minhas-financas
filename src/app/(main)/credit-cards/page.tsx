import { getCreditCardsWithSummary } from "@/app/actions/credit-cards";
import { getOpenFinanceLinksSummary } from "@/app/actions/open-finance";
import { PageHeader } from "@/components/page-header";
import { getSettings } from "@/app/actions/settings";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { Suspense } from "react";
import { CreditCardFormDialog } from "./credit-card-form-dialog";
import { CreditCardsClientPage } from "./credit-cards-client-page";

export const metadata = {
  title: "Cartões | Minhas Finanças",
};

export default async function CreditCardsPage() {
  const [settingsData, openFinanceSummary] = await Promise.all([
    getSettings(),
    getOpenFinanceLinksSummary(),
  ]);
  const currentMonth = getDefaultCompetencyMonth(settingsData.closingDay);
  const initialCards = await getCreditCardsWithSummary(currentMonth);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cartões"
        subtitle="Gerencie seus limites e faturas."
        actions={<CreditCardFormDialog />}
      />

      <Suspense fallback={null}>
        <CreditCardsClientPage
          closingDay={settingsData.closingDay}
          initialCards={initialCards}
          openFinanceByCardId={openFinanceSummary.byCreditCardId}
        />
      </Suspense>
    </div>
  );
}
