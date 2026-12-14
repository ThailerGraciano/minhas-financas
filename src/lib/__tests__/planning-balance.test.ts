import {
  buildPlanningCashFlow,
  getCashFlowDelta,
  summarizeOverdueTransactions,
  type PlanningTransactionItem,
} from "@/lib/planning-balance";
import { describe, expect, it } from "vitest";

function makePendingTx(overrides: Partial<PlanningTransactionItem> = {}): PlanningTransactionItem {
  return {
    id: 1,
    type: "expense",
    amount: "100.00",
    description: "Conta Teste",
    dueDate: "2026-12-10",
    status: "pending",
    parentTransactionId: null,
    ...overrides,
  };
}

describe("getCashFlowDelta", () => {
  it("calculates positive delta for income and incoming transfers", () => {
    expect(getCashFlowDelta({ type: "income", amount: "250.50" })).toBe(250.5);
    expect(getCashFlowDelta({ type: "transfer", amount: "300.00", parentTransactionId: 42 })).toBe(300);
  });

  it("calculates negative delta for expense, credit_card_expense, and outgoing transfers", () => {
    expect(getCashFlowDelta({ type: "expense", amount: "120.25" })).toBe(-120.25);
    expect(getCashFlowDelta({ type: "credit_card_expense", amount: "89.90" })).toBe(-89.9);
    expect(getCashFlowDelta({ type: "transfer", amount: "500.00", parentTransactionId: null })).toBe(-500);
  });

  it("returns 0 for zero or non-finite amounts", () => {
    expect(getCashFlowDelta({ type: "expense", amount: "0" })).toBe(0);
    expect(getCashFlowDelta({ type: "income", amount: "NaN" })).toBe(0);
  });
});

describe("buildPlanningCashFlow", () => {
  it("1. competência atual com despesa atrasada dentro do ciclo descola no vencimento e conecta em Hoje sem degrau falso", () => {
    const result = buildPlanningCashFlow({
      todayDate: "2026-12-14",
      targetStartDateStr: "2026-12-10",
      targetEndDateStr: "2026-12-16",
      realCurrentBalance: 1000,
      hasAccounts: true,
      paidWindowTxs: [
        { dueDate: "2026-12-11", type: "expense", amount: "200.00" },
      ],
      postCompPaidTxs: [],
      pendingTxs: [
        makePendingTx({ id: 10, dueDate: "2026-12-12", amount: "300.00", description: "Aluguel Atrasado" }),
        makePendingTx({ id: 11, type: "income", dueDate: "2026-12-15", amount: "500.00", description: "Freela" }),
      ],
    });

    expect(result.periodKind).toBe("current");
    expect(result.overdueSummary).toEqual({
      count: 1,
      expensesTotal: 300,
      incomesTotal: 0,
      netImpact: -300,
      priorPeriodCount: 0,
      priorPeriodNetImpact: 0,
      inPeriodCount: 1,
      inPeriodNetImpact: -300,
    });

    const byDate = new Map(result.chartData.map((p) => [p.date, p]));
    // 10/12: antes da despesa paga de 200 (1000 + 200 = 1200) e sem atrasado
    expect(byDate.get("2026-12-10")?.balancePast).toBe(1200);
    expect(byDate.get("2026-12-10")?.balanceWithOverdue).toBe(1200);
    // 11/12: despesa paga de 200 -> 1000
    expect(byDate.get("2026-12-11")?.balancePast).toBe(1000);
    expect(byDate.get("2026-12-11")?.balanceWithOverdue).toBe(1000);
    // 12/12: despesa de 300 venceu -> balanceWithOverdue descola para 700 e popula overdueItemsOfDay
    expect(byDate.get("2026-12-12")?.balancePast).toBe(1000);
    expect(byDate.get("2026-12-12")?.balanceWithOverdue).toBe(700);
    expect(byDate.get("2026-12-12")?.overdueDayNetImpact).toBe(-300);
    expect(byDate.get("2026-12-12")?.overdueItemsOfDay).toHaveLength(1);
    expect(byDate.get("2026-12-12")?.overdueItemsOfDay[0].description).toBe("Aluguel Atrasado");
    // 13/12: mantém o desvio de -300
    expect(byDate.get("2026-12-13")?.balanceWithOverdue).toBe(700);
    // 14/12 (Hoje): conecta suavemente em 700 para com atrasados, e 1000 para sem atrasados
    expect(byDate.get("2026-12-14")?.isToday).toBe(true);
    expect(byDate.get("2026-12-14")?.balancePast).toBe(1000);
    expect(byDate.get("2026-12-14")?.balanceWithOverdue).toBe(700);
    expect(byDate.get("2026-12-14")?.balanceWithoutOverdue).toBe(1000);
    // 15/12: +500 -> 1200 c/ atrasados, 1500 s/ atrasados
    expect(byDate.get("2026-12-15")?.balanceWithOverdue).toBe(1200);
    expect(byDate.get("2026-12-15")?.balanceWithoutOverdue).toBe(1500);

    expect(result.finalBalanceWithOverdue).toBe(1200);
    expect(result.finalBalanceWithoutOverdue).toBe(1500);
  });

  it("2. competência atual com atrasados de ciclo anterior + atrasados do ciclo atual inicia já deslocada no dia 1", () => {
    const result = buildPlanningCashFlow({
      todayDate: "2026-12-14",
      targetStartDateStr: "2026-12-10",
      targetEndDateStr: "2026-12-15",
      realCurrentBalance: 1000,
      hasAccounts: true,
      paidWindowTxs: [],
      postCompPaidTxs: [],
      pendingTxs: [
        makePendingTx({ id: 1, dueDate: "2026-12-01", amount: "150.00", description: "Internet Nov" }),
        makePendingTx({ id: 2, dueDate: "2026-12-12", amount: "250.00", description: "Energia Dez" }),
      ],
    });

    expect(result.overdueSummary.priorPeriodCount).toBe(1);
    expect(result.overdueSummary.priorPeriodNetImpact).toBe(-150);
    expect(result.overdueSummary.inPeriodCount).toBe(1);
    expect(result.overdueSummary.inPeriodNetImpact).toBe(-250);
    expect(result.overdueSummary.netImpact).toBe(-400);

    const byDate = new Map(result.chartData.map((p) => [p.date, p]));
    expect(byDate.get("2026-12-10")?.balancePast).toBe(1000);
    expect(byDate.get("2026-12-10")?.balanceWithOverdue).toBe(850);
    expect(byDate.get("2026-12-10")?.cumulativeOverdueImpact).toBe(-150);
    expect(byDate.get("2026-12-10")?.overdueItemsOfDay).toHaveLength(0);

    expect(byDate.get("2026-12-12")?.balanceWithOverdue).toBe(600);
    expect(byDate.get("2026-12-12")?.cumulativeOverdueImpact).toBe(-400);
    expect(byDate.get("2026-12-12")?.overdueItemsOfDay).toHaveLength(1);

    expect(result.finalBalanceWithOverdue).toBe(600);
    expect(result.finalBalanceWithoutOverdue).toBe(1000);
  });

  it("3. competência atual no último dia do ciclo considera atrasados e pendentes de hoje", () => {
    const result = buildPlanningCashFlow({
      todayDate: "2026-12-25",
      targetStartDateStr: "2026-12-23",
      targetEndDateStr: "2026-12-25",
      realCurrentBalance: 500,
      hasAccounts: true,
      paidWindowTxs: [],
      postCompPaidTxs: [],
      pendingTxs: [
        makePendingTx({ id: 1, dueDate: "2026-12-20", amount: "200.00", description: "Conta Vencida" }),
        makePendingTx({ id: 2, dueDate: "2026-12-25", amount: "50.00", description: "Conta de Hoje" }),
      ],
    });

    expect(result.periodKind).toBe("current");
    const lastDay = result.chartData[result.chartData.length - 1];
    expect(lastDay.date).toBe("2026-12-25");
    expect(lastDay.isToday).toBe(true);
    expect(lastDay.balancePast).toBe(500);
    expect(lastDay.balanceWithOverdue).toBe(250); // 500 - 200 - 50
    expect(lastDay.balanceWithoutOverdue).toBe(450); // 500 - 50
    expect(result.finalBalanceWithOverdue).toBe(250);
    expect(result.finalBalanceWithoutOverdue).toBe(450);
    expect(result.projection).toHaveLength(1);
    expect(result.projection[0].projected_balance_with_overdue).toBe(250);
    expect(result.projection[0].projected_balance_without_overdue).toBe(450);
  });

  it("4. pendentes de hoje + atrasados batem centavo por centavo entre chartData[Hoje] e projection[0] sem degrau no dia seguinte", () => {
    const result = buildPlanningCashFlow({
      todayDate: "2026-12-14",
      targetStartDateStr: "2026-12-12",
      targetEndDateStr: "2026-12-16",
      realCurrentBalance: 1000,
      hasAccounts: true,
      paidWindowTxs: [],
      postCompPaidTxs: [],
      pendingTxs: [
        makePendingTx({ id: 1, dueDate: "2026-12-13", amount: "123.45", description: "Atrasada" }),
        makePendingTx({ id: 2, dueDate: "2026-12-14", amount: "76.55", description: "Vence Hoje" }),
      ],
    });

    const todayPoint = result.chartData.find((p) => p.date === "2026-12-14");
    const tomorrowPoint = result.chartData.find((p) => p.date === "2026-12-15");

    expect(todayPoint?.balanceWithOverdue).toBe(800); // 1000 - 123.45 - 76.55
    expect(todayPoint?.balanceWithoutOverdue).toBe(923.45); // 1000 - 76.55
    expect(todayPoint?.pendingDayNetImpact).toBe(-76.55);

    expect(result.projection[0].date).toBe("2026-12-14");
    expect(result.projection[0].projected_balance_with_overdue).toBe(todayPoint?.balanceWithOverdue);
    expect(result.projection[0].projected_balance_without_overdue).toBe(todayPoint?.balanceWithoutOverdue);

    // Sem movimentações em 15/12, não há queda atrasada no dia seguinte
    expect(tomorrowPoint?.balanceWithOverdue).toBe(800);
    expect(tomorrowPoint?.balanceWithoutOverdue).toBe(923.45);
  });

  it("5. trata receitas atrasadas, saldo líquido zero com itens atrasados e transferências atrasadas", () => {
    // Receita atrasada (netImpact > 0)
    const incomeOverdue = buildPlanningCashFlow({
      todayDate: "2026-12-14",
      targetStartDateStr: "2026-12-12",
      targetEndDateStr: "2026-12-15",
      realCurrentBalance: 400,
      hasAccounts: true,
      paidWindowTxs: [],
      postCompPaidTxs: [],
      pendingTxs: [
        makePendingTx({ id: 1, type: "income", dueDate: "2026-12-13", amount: "250.00", description: "Reembolso" }),
      ],
    });
    expect(incomeOverdue.overdueSummary.netImpact).toBe(250);
    expect(incomeOverdue.finalBalanceWithOverdue).toBe(650);
    expect(incomeOverdue.finalBalanceWithoutOverdue).toBe(400);

    // Saldo líquido zero (receita 100 + despesa 100) com count > 0 + transferência saída/entrada
    const balancedSummary = summarizeOverdueTransactions(
      [
        makePendingTx({ id: 1, type: "income", dueDate: "2026-12-12", amount: "100.00" }),
        makePendingTx({ id: 2, type: "expense", dueDate: "2026-12-13", amount: "100.00" }),
        makePendingTx({ id: 3, type: "transfer", dueDate: "2026-12-13", amount: "300.00", parentTransactionId: null }),
        makePendingTx({ id: 4, type: "transfer", dueDate: "2026-12-13", amount: "300.00", parentTransactionId: 3 }),
      ],
      "2026-12-10",
    );
    expect(balancedSummary.count).toBe(4);
    expect(balancedSummary.incomesTotal).toBe(400);
    expect(balancedSummary.expensesTotal).toBe(400);
    expect(balancedSummary.netImpact).toBe(0);
  });

  it("6. competência passada exibe divergência no dia vencido, preenche overdue_transactions_of_the_day e mantém transactions_of_the_day vazio", () => {
    const result = buildPlanningCashFlow({
      todayDate: "2026-12-14",
      targetStartDateStr: "2026-11-10",
      targetEndDateStr: "2026-11-14",
      realCurrentBalance: 2000,
      hasAccounts: true,
      paidWindowTxs: [{ dueDate: "2026-11-11", type: "income", amount: "500.00" }],
      postCompPaidTxs: [{ dueDate: "2026-12-01", type: "income", amount: "1000.00" }],
      pendingTxs: [
        makePendingTx({ id: 7, dueDate: "2026-11-12", amount: "300.00", description: "Fatura Nov Atrasada" }),
      ],
    });

    expect(result.periodKind).toBe("past");
    // Saldo real no fim de 14/11 = 2000 - 1000 (pós-competência) = 1000
    // Início antes de 10/11 = 1000 - 500 = 500
    const chartMap = new Map(result.chartData.map((p) => [p.date, p]));
    expect(chartMap.get("2026-11-10")?.balancePast).toBe(500);
    expect(chartMap.get("2026-11-11")?.balancePast).toBe(1000);
    expect(chartMap.get("2026-11-12")?.balancePast).toBe(1000);
    expect(chartMap.get("2026-11-12")?.balanceWithOverdue).toBe(700);
    expect(chartMap.get("2026-11-14")?.balancePast).toBe(1000);
    expect(chartMap.get("2026-11-14")?.balanceWithOverdue).toBe(700);

    expect(result.finalBalanceWithoutOverdue).toBe(1000);
    expect(result.finalBalanceWithOverdue).toBe(700);

    expect(result.projection).toHaveLength(5);
    const nov12Proj = result.projection.find((p) => p.date === "2026-11-12");
    expect(nov12Proj?.transactions_of_the_day).toEqual([]);
    expect(nov12Proj?.overdue_transactions_of_the_day).toHaveLength(1);
    expect(nov12Proj?.overdue_transactions_of_the_day[0].description).toBe("Fatura Nov Atrasada");
    expect(nov12Proj?.projected_balance_with_overdue).toBe(700);
    expect(nov12Proj?.projected_balance_without_overdue).toBe(1000);
  });

  it("7. competência futura inclui pendências intermediárias entre hoje e o ciclo futuro além dos atrasados", () => {
    const result = buildPlanningCashFlow({
      todayDate: "2026-12-14",
      targetStartDateStr: "2027-01-01",
      targetEndDateStr: "2027-01-03",
      realCurrentBalance: 1000,
      hasAccounts: true,
      paidWindowTxs: [],
      postCompPaidTxs: [],
      pendingTxs: [
        // Atrasada antes de hoje
        makePendingTx({ id: 1, dueDate: "2026-12-10", amount: "200.00", description: "Atrasada Dez" }),
        // Intermediária entre hoje (14/12) e início da competência futura (01/01)
        makePendingTx({ id: 2, type: "income", dueDate: "2026-12-20", amount: "500.00", description: "13º Salário" }),
        makePendingTx({ id: 3, type: "expense", dueDate: "2026-12-22", amount: "100.00", description: "Mercado Dez" }),
        // Dentro da competência futura
        makePendingTx({ id: 4, type: "expense", dueDate: "2027-01-02", amount: "150.00", description: "Academia Jan" }),
      ],
    });

    expect(result.periodKind).toBe("future");
    expect(result.overdueSummary.count).toBe(1);
    expect(result.overdueSummary.netImpact).toBe(-200);

    // Base sem atrasados em 01/01 = 1000 + 500 - 100 = 1400
    // Base com atrasados em 01/01 = 1400 - 200 = 1200
    const jan01 = result.chartData.find((p) => p.date === "2027-01-01");
    const jan02 = result.chartData.find((p) => p.date === "2027-01-02");
    expect(jan01?.balancePast).toBeNull();
    expect(jan01?.balanceWithoutOverdue).toBe(1400);
    expect(jan01?.balanceWithOverdue).toBe(1200);

    expect(jan02?.balanceWithoutOverdue).toBe(1250);
    expect(jan02?.balanceWithOverdue).toBe(1050);

    expect(result.finalBalanceWithoutOverdue).toBe(1250);
    expect(result.finalBalanceWithOverdue).toBe(1050);
  });

  it("8. trata cenário sem atrasados e cenário sem contas", () => {
    const noOverdue = buildPlanningCashFlow({
      todayDate: "2026-12-14",
      targetStartDateStr: "2026-12-13",
      targetEndDateStr: "2026-12-15",
      realCurrentBalance: 800,
      hasAccounts: true,
      paidWindowTxs: [],
      postCompPaidTxs: [],
      pendingTxs: [makePendingTx({ id: 1, dueDate: "2026-12-15", amount: "100.00" })],
    });

    expect(noOverdue.overdueSummary.count).toBe(0);
    expect(noOverdue.overdueSummary.netImpact).toBe(0);
    expect(noOverdue.finalBalanceWithOverdue).toBe(700);
    expect(noOverdue.finalBalanceWithoutOverdue).toBe(700);

    const noAccounts = buildPlanningCashFlow({
      todayDate: "2026-12-14",
      targetStartDateStr: "2026-12-13",
      targetEndDateStr: "2026-12-15",
      realCurrentBalance: 0,
      hasAccounts: false,
      paidWindowTxs: [],
      postCompPaidTxs: [],
      pendingTxs: [makePendingTx({ id: 1, dueDate: "2026-12-10", amount: "100.00" })],
    });

    expect(noAccounts.chartData).toEqual([]);
    expect(noAccounts.projection).toEqual([]);
    expect(noAccounts.overdueSummary.count).toBe(1);
    expect(noAccounts.finalBalanceWithOverdue).toBe(0);
    expect(noAccounts.finalBalanceWithoutOverdue).toBe(0);
  });
});
