import { addDays, differenceInDays, format, parseISO } from "date-fns";

export type PlanningPeriodKind = "past" | "current" | "future";

export interface PlanningTransactionAccount {
  id?: number;
  name: string;
  type?: string;
}

export interface PlanningTransactionCreditCard {
  id?: number;
  name: string;
  closingDay?: number;
  dueDay?: number;
}

export interface PlanningTransactionCategory {
  id?: number;
  name: string;
  icon?: string | null;
}

export interface PlanningTransactionSubcategory {
  id?: number;
  name: string;
}

export interface PlanningTransactionItem {
  id: number | string;
  type: string;
  amount: string | number;
  description: string;
  dueDate: string;
  launchDate?: string;
  competencyMonth?: string;
  invoiceMonth?: string | null;
  status?: string;
  isFixed?: boolean | null;
  fixedTransactionId?: string | null;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
  parentTransactionId?: number | null;
  installmentParentId?: number | null;
  observations?: string | null;
  accountId?: number | null;
  creditCardId?: number | null;
  categoryId?: number | null;
  subcategoryId?: number | null;
  account?: PlanningTransactionAccount | null;
  creditCard?: PlanningTransactionCreditCard | null;
  category?: PlanningTransactionCategory | null;
  subcategory?: PlanningTransactionSubcategory | null;
}

export interface PaidMovementLike {
  dueDate: string;
  type: string;
  amount: string | number;
  parentTransactionId?: number | null;
}

export interface OverdueDayItem {
  id: number | string;
  description: string;
  amount: number;
  delta: number;
  type: string;
  dueDate: string;
}

export interface OverdueSummary {
  count: number;
  expensesTotal: number;
  incomesTotal: number;
  netImpact: number;
  priorPeriodCount: number;
  priorPeriodNetImpact: number;
  inPeriodCount: number;
  inPeriodNetImpact: number;
}

export interface PlanningChartPoint {
  date: string;
  balancePast: number | null;
  balanceWithOverdue: number | null;
  balanceWithoutOverdue: number | null;
  balanceProjected: number | null;
  overdueItemsOfDay: OverdueDayItem[];
  overdueDayNetImpact: number;
  cumulativeOverdueImpact: number;
  pendingDayNetImpact: number;
  isToday: boolean;
}

export interface PlanningDayProjection {
  date: string;
  income: number;
  expense: number;
  total_incomes: number;
  total_expenses: number;
  projected_balance: number;
  projected_balance_with_overdue: number;
  projected_balance_without_overdue: number;
  transactions: PlanningTransactionItem[];
  transactions_of_the_day: PlanningTransactionItem[];
  overdue_transactions_of_the_day: PlanningTransactionItem[];
}

export interface PlanningCashFlowResult {
  chartData: PlanningChartPoint[];
  projection: PlanningDayProjection[];
  overdueTransactions: PlanningTransactionItem[];
  overdueSummary: OverdueSummary;
  periodKind: PlanningPeriodKind;
  todayDate: string;
  realCurrentBalance: number;
  finalBalanceWithOverdue: number;
  finalBalanceWithoutOverdue: number;
}

export interface BuildPlanningCashFlowInput {
  todayDate: string;
  targetStartDateStr: string;
  targetEndDateStr: string;
  realCurrentBalance: number;
  hasAccounts: boolean;
  paidWindowTxs: PaidMovementLike[];
  postCompPaidTxs: PaidMovementLike[];
  pendingTxs: PlanningTransactionItem[];
}

export function roundCurrency(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

export function getCashFlowDelta(tx: {
  type: string;
  amount: string | number;
  parentTransactionId?: number | null;
}): number {
  const numAmount = Number(tx.amount);
  if (!Number.isFinite(numAmount) || numAmount === 0) return 0;

  if (tx.type === "income" || (tx.type === "transfer" && tx.parentTransactionId !== null && tx.parentTransactionId !== undefined)) {
    return numAmount;
  }

  if (
    tx.type === "expense" ||
    tx.type === "credit_card_expense" ||
    (tx.type === "transfer" && (tx.parentTransactionId === null || tx.parentTransactionId === undefined))
  ) {
    return -numAmount;
  }

  return 0;
}

export function summarizeOverdueTransactions(
  overdueTransactions: PlanningTransactionItem[],
  targetStartDateStr: string,
): OverdueSummary {
  let expensesTotal = 0;
  let incomesTotal = 0;
  let netImpact = 0;
  let priorPeriodCount = 0;
  let priorPeriodNetImpact = 0;
  let inPeriodCount = 0;
  let inPeriodNetImpact = 0;

  for (const tx of overdueTransactions) {
    const delta = getCashFlowDelta(tx);
    if (delta < 0) {
      expensesTotal += Math.abs(delta);
    } else if (delta > 0) {
      incomesTotal += delta;
    }
    netImpact += delta;

    if (tx.dueDate < targetStartDateStr) {
      priorPeriodCount += 1;
      priorPeriodNetImpact += delta;
    } else {
      inPeriodCount += 1;
      inPeriodNetImpact += delta;
    }
  }

  return {
    count: overdueTransactions.length,
    expensesTotal: roundCurrency(expensesTotal),
    incomesTotal: roundCurrency(incomesTotal),
    netImpact: roundCurrency(netImpact),
    priorPeriodCount,
    priorPeriodNetImpact: roundCurrency(priorPeriodNetImpact),
    inPeriodCount,
    inPeriodNetImpact: roundCurrency(inPeriodNetImpact),
  };
}

export function buildPlanningCashFlow(input: BuildPlanningCashFlowInput): PlanningCashFlowResult {
  const {
    todayDate,
    targetStartDateStr,
    targetEndDateStr,
    realCurrentBalance,
    hasAccounts,
    paidWindowTxs,
    postCompPaidTxs,
    pendingTxs,
  } = input;

  const periodKind: PlanningPeriodKind =
    targetEndDateStr < todayDate ? "past" : targetStartDateStr > todayDate ? "future" : "current";

  const sortedPending = pendingTxs
    .filter((tx) => tx.dueDate <= targetEndDateStr)
    .slice()
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const overdueTransactions = sortedPending.filter((tx) => tx.dueDate < todayDate);
  const interveningPendingTxs = sortedPending.filter(
    (tx) => tx.dueDate >= todayDate && tx.dueDate < targetStartDateStr,
  );

  const periodFutureStartStr = periodKind === "future" ? targetStartDateStr : todayDate;
  const periodFuturePendingTxs = sortedPending.filter(
    (tx) => tx.dueDate >= periodFutureStartStr && tx.dueDate <= targetEndDateStr,
  );

  const overdueSummary = summarizeOverdueTransactions(overdueTransactions, targetStartDateStr);

  const overdueByDate = new Map<string, PlanningTransactionItem[]>();
  const lastOverdueWindowStr = targetEndDateStr < todayDate ? targetEndDateStr : todayDate;
  for (const tx of overdueTransactions) {
    if (tx.dueDate >= targetStartDateStr && tx.dueDate <= lastOverdueWindowStr) {
      const existing = overdueByDate.get(tx.dueDate);
      if (existing) {
        existing.push(tx);
      } else {
        overdueByDate.set(tx.dueDate, [tx]);
      }
    }
  }

  const futurePendingByDate = new Map<string, PlanningTransactionItem[]>();
  for (const tx of periodFuturePendingTxs) {
    const existing = futurePendingByDate.get(tx.dueDate);
    if (existing) {
      existing.push(tx);
    } else {
      futurePendingByDate.set(tx.dueDate, [tx]);
    }
  }

  let interveningNetImpact = 0;
  for (const tx of interveningPendingTxs) {
    interveningNetImpact += getCashFlowDelta(tx);
  }
  interveningNetImpact = roundCurrency(interveningNetImpact);

  const roundedRealCurrentBalance = roundCurrency(realCurrentBalance);
  const pastBalanceByDate = new Map<string, number>();

  if (hasAccounts && periodKind !== "future") {
    const lastPastDateStr = periodKind === "past" ? targetEndDateStr : todayDate;
    let balanceAtEnd = realCurrentBalance;

    if (periodKind === "past") {
      for (const tx of postCompPaidTxs) {
        balanceAtEnd -= getCashFlowDelta(tx);
      }
    }

    const dailyPaidDelta = new Map<string, number>();
    let totalWindowDelta = 0;
    for (const tx of paidWindowTxs) {
      if (tx.dueDate >= targetStartDateStr && tx.dueDate <= lastPastDateStr) {
        const delta = getCashFlowDelta(tx);
        dailyPaidDelta.set(tx.dueDate, (dailyPaidDelta.get(tx.dueDate) || 0) + delta);
        totalWindowDelta += delta;
      }
    }

    const targetStartParsed = parseISO(targetStartDateStr);
    const lastPastParsed = parseISO(lastPastDateStr);
    const pastDaysCount = differenceInDays(lastPastParsed, targetStartParsed);

    let runningPastBalance = balanceAtEnd - totalWindowDelta;
    for (let i = 0; i <= pastDaysCount; i++) {
      const dateStr = format(addDays(targetStartParsed, i), "yyyy-MM-dd");
      runningPastBalance += dailyPaidDelta.get(dateStr) || 0;
      pastBalanceByDate.set(dateStr, roundCurrency(runningPastBalance));
    }
  }

  const chartData: PlanningChartPoint[] = [];

  if (hasAccounts) {
    const targetStartParsed = parseISO(targetStartDateStr);
    const targetEndParsed = parseISO(targetEndDateStr);
    const totalCycleDays = differenceInDays(targetEndParsed, targetStartParsed);

    let runningCumulativeOverdue = overdueSummary.priorPeriodNetImpact;
    let runningProjWithOverdue =
      periodKind === "future"
        ? realCurrentBalance + overdueSummary.netImpact + interveningNetImpact
        : realCurrentBalance + overdueSummary.netImpact;
    let runningProjWithoutOverdue =
      periodKind === "future" ? realCurrentBalance + interveningNetImpact : realCurrentBalance;

    for (let i = 0; i <= totalCycleDays; i++) {
      const dateStr = format(addDays(targetStartParsed, i), "yyyy-MM-dd");

      if (dateStr < todayDate) {
        const dayOverdueTxs = overdueByDate.get(dateStr) || [];
        const overdueItemsOfDay: OverdueDayItem[] = dayOverdueTxs.map((tx) => {
          const delta = getCashFlowDelta(tx);
          return {
            id: tx.id,
            description: tx.description,
            amount: roundCurrency(Number(tx.amount)),
            delta: roundCurrency(delta),
            type: tx.type,
            dueDate: tx.dueDate,
          };
        });

        let overdueDayNet = 0;
        for (const item of overdueItemsOfDay) {
          overdueDayNet += item.delta;
        }
        const overdueDayNetImpact = roundCurrency(overdueDayNet);
        runningCumulativeOverdue = roundCurrency(runningCumulativeOverdue + overdueDayNetImpact);

        const balPast = pastBalanceByDate.get(dateStr) ?? roundedRealCurrentBalance;
        const balWithOverdue = roundCurrency(balPast + runningCumulativeOverdue);

        chartData.push({
          date: dateStr,
          balancePast: balPast,
          balanceWithOverdue: balWithOverdue,
          balanceWithoutOverdue: null,
          balanceProjected: null,
          overdueItemsOfDay,
          overdueDayNetImpact,
          cumulativeOverdueImpact: runningCumulativeOverdue,
          pendingDayNetImpact: 0,
          isToday: false,
        });
      } else if (dateStr === todayDate) {
        const todayTxs = futurePendingByDate.get(dateStr) || [];
        let todayPendingNet = 0;
        for (const tx of todayTxs) {
          todayPendingNet += getCashFlowDelta(tx);
        }
        const todayPendingDelta = roundCurrency(todayPendingNet);

        runningProjWithOverdue = roundCurrency(runningProjWithOverdue + todayPendingDelta);
        runningProjWithoutOverdue = roundCurrency(runningProjWithoutOverdue + todayPendingDelta);

        const balPast = pastBalanceByDate.get(dateStr) ?? roundedRealCurrentBalance;

        chartData.push({
          date: dateStr,
          balancePast: balPast,
          balanceWithOverdue: runningProjWithOverdue,
          balanceWithoutOverdue: runningProjWithoutOverdue,
          balanceProjected: runningProjWithOverdue,
          overdueItemsOfDay: [],
          overdueDayNetImpact: 0,
          cumulativeOverdueImpact: overdueSummary.netImpact,
          pendingDayNetImpact: todayPendingDelta,
          isToday: true,
        });
      } else {
        const dayTxs = futurePendingByDate.get(dateStr) || [];
        let dayPendingNet = 0;
        for (const tx of dayTxs) {
          dayPendingNet += getCashFlowDelta(tx);
        }
        const dayPendingDelta = roundCurrency(dayPendingNet);

        runningProjWithOverdue = roundCurrency(runningProjWithOverdue + dayPendingDelta);
        runningProjWithoutOverdue = roundCurrency(runningProjWithoutOverdue + dayPendingDelta);

        chartData.push({
          date: dateStr,
          balancePast: null,
          balanceWithOverdue: runningProjWithOverdue,
          balanceWithoutOverdue: runningProjWithoutOverdue,
          balanceProjected: runningProjWithOverdue,
          overdueItemsOfDay: [],
          overdueDayNetImpact: 0,
          cumulativeOverdueImpact: overdueSummary.netImpact,
          pendingDayNetImpact: dayPendingDelta,
          isToday: false,
        });
      }
    }
  }

  const projection: PlanningDayProjection[] = [];

  if (hasAccounts) {
    if (periodKind === "past") {
      for (const point of chartData) {
        const balWithOverdue = point.balanceWithOverdue ?? 0;
        const balWithoutOverdue = point.balancePast ?? 0;
        projection.push({
          date: point.date,
          income: 0,
          expense: 0,
          total_incomes: 0,
          total_expenses: 0,
          projected_balance: balWithOverdue,
          projected_balance_with_overdue: balWithOverdue,
          projected_balance_without_overdue: balWithoutOverdue,
          transactions: [],
          transactions_of_the_day: [],
          overdue_transactions_of_the_day: overdueByDate.get(point.date) || [],
        });
      }
    } else {
      const projectionStartStr = periodKind === "current" ? todayDate : targetStartDateStr;
      for (const point of chartData) {
        if (point.date < projectionStartStr) continue;

        const dailyTxs = futurePendingByDate.get(point.date) || [];
        let dailyIncome = 0;
        let dailyExpense = 0;

        for (const tx of dailyTxs) {
          const delta = getCashFlowDelta(tx);
          if (delta > 0) {
            dailyIncome += delta;
          } else if (delta < 0) {
            dailyExpense += Math.abs(delta);
          }
        }

        const roundedIncome = roundCurrency(dailyIncome);
        const roundedExpense = roundCurrency(dailyExpense);
        const balWithOverdue = point.balanceWithOverdue ?? 0;
        const balWithoutOverdue = point.balanceWithoutOverdue ?? 0;

        projection.push({
          date: point.date,
          income: roundedIncome,
          expense: roundedExpense,
          total_incomes: roundedIncome,
          total_expenses: roundedExpense,
          projected_balance: balWithOverdue,
          projected_balance_with_overdue: balWithOverdue,
          projected_balance_without_overdue: balWithoutOverdue,
          transactions: dailyTxs,
          transactions_of_the_day: dailyTxs,
          overdue_transactions_of_the_day: [],
        });
      }
    }
  }

  const lastPoint = chartData.length > 0 ? chartData[chartData.length - 1] : null;
  const finalBalanceWithOverdue = lastPoint ? (lastPoint.balanceWithOverdue ?? 0) : 0;
  const finalBalanceWithoutOverdue = lastPoint
    ? (lastPoint.balanceWithoutOverdue ?? lastPoint.balancePast ?? 0)
    : 0;

  return {
    chartData,
    projection,
    overdueTransactions,
    overdueSummary,
    periodKind,
    todayDate,
    realCurrentBalance: roundedRealCurrentBalance,
    finalBalanceWithOverdue,
    finalBalanceWithoutOverdue,
  };
}
