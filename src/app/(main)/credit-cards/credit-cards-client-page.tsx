"use client";

import { getCreditCardsWithSummary } from "@/app/actions/credit-cards";
import type { LinkedTargetSummary } from "@/app/actions/open-finance";
import { ClientDataLoader } from "@/components/client-data-loader";
import { CreditCardList, CreditCardType } from "./credit-card-list";
import { CreditCardsSummary } from "./credit-cards-summary";

export function CreditCardsClientPage({
  closingDay,
  initialCards,
  openFinanceByCardId,
}: {
  closingDay: number;
  initialCards: CreditCardType[];
  openFinanceByCardId?: Record<number, LinkedTargetSummary>;
}) {
  return (
    <ClientDataLoader closingDay={closingDay} initialData={initialCards} fetchAction={getCreditCardsWithSummary}>
      {(cards, selectedMonth) => (
        <>
          <CreditCardList cards={cards} selectedMonth={selectedMonth} openFinanceByCardId={openFinanceByCardId} />
          {cards.length > 0 && <CreditCardsSummary cards={cards} selectedMonth={selectedMonth} />}
        </>
      )}
    </ClientDataLoader>
  );
}
