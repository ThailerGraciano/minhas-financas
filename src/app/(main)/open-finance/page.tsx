import { getOpenFinanceOverview } from "@/app/actions/open-finance";
import { OpenFinanceClientPage } from "./open-finance-client-page";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Open Finance | Minhas Finanças",
};

export default async function OpenFinancePage() {
  const overview = await getOpenFinanceOverview();

  return (
    <div className="container mx-auto px-0 py-4 md:p-8">
      <OpenFinanceClientPage initialData={overview} />
    </div>
  );
}
