import { getGridFilterOptions } from "@/app/actions/power-grid";
import { PowerGridClientPage } from "./power-grid-client-page";

export const metadata = {
  title: "Power Grid | Minhas Finanças",
  description: "Modo planilha avançado para edição em lote de transações",
};

export default async function PowerGridPage() {
  const filterOptions = await getGridFilterOptions();

  return <PowerGridClientPage filterOptions={filterOptions} />;
}
