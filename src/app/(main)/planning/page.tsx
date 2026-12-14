import { getAccounts } from "@/app/actions/accounts";
import { getAllocationSettings } from "@/app/actions/allocations";
import { getProjectedCashFlow } from "@/app/actions/planning";
import { auth } from "@/auth";
import { PlanningTemporalNav } from "@/components/planning-temporal-nav";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { eq } from "drizzle-orm";
import { PlanningWorkspace } from "./planning-workspace";

export default async function PlanningPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const searchParams = await props.searchParams;
  let accountId = searchParams?.accountId as string | undefined;
  const month = searchParams?.month as string | undefined;

  if (!accountId) {
    accountId = "checking_accounts";
  } else if (accountId === "all") {
    accountId = undefined;
  }

  const session = await auth();
  let closingDay = 25;
  if (session?.user?.id) {
    const [appSettings] = await db.select().from(settings).where(eq(settings.userId, session.user.id)).limit(1);
    if (appSettings) {
      closingDay = appSettings.closingDay;
    }
  }

  const currentCompMonth = getDefaultCompetencyMonth(closingDay);
  const competencyMonth = month || currentCompMonth;

  const [accounts, cashFlow, rawAllocationSettings] = await Promise.all([
    getAccounts(),
    getProjectedCashFlow(accountId, competencyMonth),
    getAllocationSettings(),
  ]);

  const allocationSettings = {
    baseKeepAmount: rawAllocationSettings.baseKeepAmount,
    rules: rawAllocationSettings.rules.map(({ id, name, percentage }) => ({
      id,
      name,
      percentage,
    })),
  };

  return (
    <div className="container mx-auto px-1 sm:px-4 py-3 md:p-6 space-y-6 max-w-6xl pb-24 md:pb-12">
      {/* Título da Página no Desktop (No mobile fica no cabeçalho fixo superior) */}
      <div className="hidden md:block">
        <h1 className="text-3xl font-bold tracking-tight">Planejamento</h1>
        <p className="text-muted-foreground text-sm mt-1">Gestão e projeções financeiras do período.</p>
      </div>

      {/* 2. Navegação Temporal: Seletor em Pílula + Considerar Saldo da Conta */}
      <PlanningTemporalNav closingDay={closingDay} defaultMonth={currentCompMonth} accounts={accounts} />

      {/* 3-5. Curva de Saldo, Previsão Dia a Dia, Próximos Lançamentos e Distribuição Sugerida sincronizados */}
      <PlanningWorkspace
        cashFlow={cashFlow}
        competencyMonth={competencyMonth}
        allocationSettings={allocationSettings}
      />
    </div>
  );
}
