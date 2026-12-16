import { getLoansPageData } from "@/app/actions/loans";
import { LoansClientPage } from "./loans-client-page";

export const metadata = {
  title: "Empréstimos | Minhas Finanças",
};

export default async function LoansPage() {
  const data = await getLoansPageData();

  return <LoansClientPage data={data} />;
}
