import { getCreditCardsWithSummary } from "@/app/actions/credit-cards";
import { getOpenFinanceLinksSummary } from "@/app/actions/open-finance";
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
      <div className="flex flex-row justify-between items-center gap-4">
        <div>
          <h1 className="text-page-title text-foreground">Cartões</h1>
          <p className="text-subtitle hidden md:block mt-0.5">Gerencie seus limites e faturas.</p>
        </div>
        <CreditCardFormDialog />
      </div>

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
