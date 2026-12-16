import { getMarketFullData } from "@/app/actions/market-full";
import { getSettings } from "@/app/actions/settings";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { MarketClientPage } from "./market-client-page";

export const metadata = {
  title: "Mercado | Minhas Finanças",
};

export default async function MarketPage() {
  const settingsData = await getSettings();
  const currentMonth = getDefaultCompetencyMonth(settingsData.closingDay);

  const initialData = await getMarketFullData(currentMonth);

  return <MarketClientPage closingDay={settingsData.closingDay} initialData={initialData} />;
}
