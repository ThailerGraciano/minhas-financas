"use client";

import type { PlanningCashFlowResult } from "@/lib/planning-balance";
import { useMemo, useState } from "react";
import { BalanceAllocator, type AllocationSettingsSummary } from "./balance-allocator";
import { DayByDayForecast } from "./day-by-day-forecast";
import { PlanningChart } from "./planning-chart";
import { UpcomingTransactionsManager } from "./upcoming-transactions-manager";

interface PlanningWorkspaceProps {
  cashFlow: PlanningCashFlowResult;
  competencyMonth: string;
  allocationSettings: AllocationSettingsSummary;
}

export function PlanningWorkspace({ cashFlow, competencyMonth, allocationSettings }: PlanningWorkspaceProps) {
  const [includeOverdue, setIncludeOverdue] = useState<boolean>(true);
  const [isOverdueDialogOpen, setIsOverdueDialogOpen] = useState<boolean>(false);

  const allUpcomingTransactions = useMemo(
    () => cashFlow.projection.flatMap((p) => p.transactions_of_the_day),
    [cashFlow.projection],
  );

  const activeFinalBalance = includeOverdue
    ? cashFlow.finalBalanceWithOverdue
    : cashFlow.finalBalanceWithoutOverdue;

  return (
    <div className="space-y-6">
      {/* 3. Card e Gráfico da Curva de Saldo com Alta Fidelidade */}
      <PlanningChart
        data={cashFlow.chartData}
        overdueSummary={cashFlow.overdueSummary}
        periodKind={cashFlow.periodKind}
        todayDate={cashFlow.todayDate}
        finalBalanceWithOverdue={cashFlow.finalBalanceWithOverdue}
        finalBalanceWithoutOverdue={cashFlow.finalBalanceWithoutOverdue}
        includeOverdue={includeOverdue}
        onIncludeOverdueChange={setIncludeOverdue}
        onOpenOverdueDialog={() => setIsOverdueDialogOpen(true)}
      />

      {/* 4. Previsão Dia a Dia (Carrossel e Resumo) e Próximos Lançamentos */}
      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <DayByDayForecast
          projection={cashFlow.projection}
          todayDate={cashFlow.todayDate}
          periodKind={cashFlow.periodKind}
          overdueSummary={cashFlow.overdueSummary}
          includeOverdue={includeOverdue}
          onOpenOverdueDialog={() => setIsOverdueDialogOpen(true)}
        />
        <UpcomingTransactionsManager
          upcomingTransactions={allUpcomingTransactions}
          overdueTransactions={cashFlow.overdueTransactions}
          overdueDialogOpen={isOverdueDialogOpen}
          onOverdueDialogOpenChange={setIsOverdueDialogOpen}
        />
      </div>

      {/* 5. Painel de Distribuição Sugerida */}
      <BalanceAllocator
        projectedBalance={activeFinalBalance}
        competencyMonth={competencyMonth}
        allocationSettings={allocationSettings}
        overdueContext={{
          included: includeOverdue,
          count: cashFlow.overdueSummary.count,
          netImpact: cashFlow.overdueSummary.netImpact,
        }}
      />
    </div>
  );
}
