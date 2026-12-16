"use client";

import { getCreditCardsWithSummary } from "@/app/actions/credit-cards";
import type { LinkedTargetSummary } from "@/app/actions/open-finance";
import { ClientDataLoader } from "@/components/client-data-loader";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { CreditCardList, CreditCardType } from "./credit-card-list";
import { CreditCardsSummary } from "./credit-cards-summary";

interface CreditCardsClientPageProps {
  closingDay: number;
  initialCards: CreditCardType[];
  openFinanceByCardId?: Record<number, LinkedTargetSummary>;
  initialCategoryData?: { category: string; value: number }[];
  initialMonth?: string;
}

export function CreditCardsClientPage({
  closingDay,
  initialCards,
  openFinanceByCardId,
  initialCategoryData,
  initialMonth,
}: CreditCardsClientPageProps) {
  const defaultMonth = initialMonth ?? getDefaultCompetencyMonth(closingDay);

  return (
    <ClientDataLoader
      closingDay={closingDay}
      initialData={initialCards}
      initialMonth={defaultMonth}
      fetchAction={getCreditCardsWithSummary}
    >
      {(cards, selectedMonth) => (
        <div className="flex flex-col">
          <CreditCardList cards={cards} selectedMonth={selectedMonth} openFinanceByCardId={openFinanceByCardId} />
          {cards.length > 0 && (
            <CreditCardsSummary
              cards={cards}
              selectedMonth={selectedMonth}
              initialCategoryData={initialCategoryData}
              initialMonth={defaultMonth}
            />
          )}
        </div>
      )}
    </ClientDataLoader>
  );
}
