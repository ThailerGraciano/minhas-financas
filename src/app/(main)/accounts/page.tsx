import { getAccounts } from "@/app/actions/accounts";
import { getOpenFinanceLinksSummary } from "@/app/actions/open-finance";
import { AccountsClientPage } from "./accounts-client-page";

export const metadata = {
  title: "Contas | Minhas Finanças",
};

export default async function AccountsPage() {
  const [initialAccounts, openFinanceSummary] = await Promise.all([
    getAccounts(),
    getOpenFinanceLinksSummary(),
  ]);

  const mappedAccounts = initialAccounts.map((acc) => ({
    id: acc.id,
    name: acc.name,
    type: acc.type,
    currentBalance: acc.currentBalance,
    targetAmount: acc.targetAmount,
  }));

  return (
    <div className="container mx-auto px-0 py-4 md:p-8">
      <AccountsClientPage
        initialAccounts={mappedAccounts}
        openFinanceByAccountId={openFinanceSummary.byAccountId}
      />
    </div>
  );
}
