import { getOpenFinanceOverview } from "@/app/actions/open-finance";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { OpenFinanceHub } from "./open-finance-hub";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Open Finance | Minhas Finanças",
};

export default async function ImportOpenFinancePage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const overview = await getOpenFinanceOverview();

  return (
    <div className="container mx-auto px-0 py-4 md:p-8">
      <OpenFinanceHub initialData={overview} />
    </div>
  );
}
