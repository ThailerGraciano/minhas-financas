import { getAccounts } from "@/app/actions/accounts";
import { getOpenFinanceLinksSummary } from "@/app/actions/open-finance";
import { getSettings } from "@/app/actions/settings";
import { getTransactions } from "@/app/actions/transactions";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { TransactionsClientPage } from "./transactions-client-page";

export const metadata = {
  title: "Transações | Minhas Finanças",
};

export default async function TransactionsPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const searchParams = await props.searchParams;
  const accountIdParam = searchParams?.accountId;
  const accountId = accountIdParam ? Number(accountIdParam) : undefined;
  const hasValidAccountId = typeof accountId === "number" && Number.isInteger(accountId) && accountId > 0;

  const settingsData = await getSettings();
  const currentMonth = getDefaultCompetencyMonth(settingsData.closingDay);

  const [initialTransactions, accounts, openFinanceSummary] = await Promise.all([
    getTransactions(currentMonth, hasValidAccountId ? accountId : undefined),
    getAccounts(),
    hasValidAccountId ? getOpenFinanceLinksSummary() : Promise.resolve(null),
  ]);

  const linkedOpenFinance =
    hasValidAccountId && openFinanceSummary ? (openFinanceSummary.byAccountId[accountId] ?? null) : null;
  const selectedAccountName = hasValidAccountId
    ? (accounts.find((acc) => acc.id === accountId)?.name ?? null)
    : null;

  return (
    <div className="container mx-auto px-0 py-2 sm:py-4 md:p-8">
      <TransactionsClientPage
        closingDay={settingsData.closingDay}
        initialTransactions={initialTransactions}
        initialAccountId={hasValidAccountId ? accountId : undefined}
        accounts={accounts}
        linkedOpenFinance={linkedOpenFinance}
        selectedAccountName={selectedAccountName}
      />
    </div>
  );
}
