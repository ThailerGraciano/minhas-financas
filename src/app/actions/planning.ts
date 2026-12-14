"use server";

import { auth } from "@/auth";
import { db } from "@/db";
import { accounts, creditCards, fixedTransactions, settings, transactions } from "@/db/schema";
import { getCompetencyMonth } from "@/lib/competency-utils";
import { getDefaultCompetencyMonth, getTodayInBrazil } from "@/lib/date-utils";
import {
  getFixedOverride,
  getFixedOverridesMapSimple,
  isFixedActiveForMonth,
  resolveFixedOccurrence,
} from "@/lib/fixed-transactions";
import {
  buildPlanningCashFlow,
  type PaidMovementLike,
  type PlanningCashFlowResult,
  type PlanningTransactionItem,
} from "@/lib/planning-balance";
import { addMonths, format, lastDayOfMonth, parseISO, startOfMonth, subMonths } from "date-fns";
import { and, asc, eq, gt, gte, inArray, isNotNull, lte, ne, or, sql, SQL } from "drizzle-orm";

function getCompetencyBounds(compMonth: string, closingDay: number): { startDateStr: string; endDateStr: string } {
  const [yearStr, monthStr] = compMonth.split("-");
  const year = parseInt(yearStr, 10);
  const monthIndex = parseInt(monthStr, 10) - 1;

  const lastDayOfCompMonth = lastDayOfMonth(new Date(year, monthIndex, 1)).getDate();
  const safeEndDay = Math.min(closingDay, lastDayOfCompMonth);
  const endDateStr = `${compMonth}-${String(safeEndDay).padStart(2, "0")}`;

  const prevMonthDate = new Date(year, monthIndex - 1, 1);
  const lastDayOfPrevMonth = lastDayOfMonth(prevMonthDate).getDate();
  const safeStartDay = Math.min(closingDay, lastDayOfPrevMonth) + 1;

  const startDateObj = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth(), safeStartDay);
  const startDateStr = format(startDateObj, "yyyy-MM-dd");

  return { startDateStr, endDateStr };
}

function buildPaymentDateForInvoice(invMonth: string, dueDay: number): string {
  const invMonthDate = parseISO(`${invMonth}-01`);
  const safeDueDay = Math.min(dueDay, lastDayOfMonth(invMonthDate).getDate());
  return `${invMonth}-${String(safeDueDay).padStart(2, "0")}`;
}

export async function getProjectedCashFlow(
  accountId?: string,
  reqCompetencyMonth?: string,
): Promise<PlanningCashFlowResult> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const userId = session.user.id;

  const [appSettings] = await db.select().from(settings).where(eq(settings.userId, userId)).limit(1);
  const closingDay = appSettings?.closingDay || 25;

  const todayInBrazil = getTodayInBrazil();
  const todayDate = format(todayInBrazil, "yyyy-MM-dd");
  const currentCompMonth = getDefaultCompetencyMonth(closingDay, todayInBrazil);
  const competencyMonth = reqCompetencyMonth || currentCompMonth;

  const currentCompBounds = getCompetencyBounds(currentCompMonth, closingDay);
  const { startDateStr: targetStartDateStr, endDateStr: targetEndDateStr } = getCompetencyBounds(
    competencyMonth,
    closingDay,
  );
  const windowFetchStartStr =
    targetStartDateStr < currentCompBounds.startDateStr ? targetStartDateStr : currentCompBounds.startDateStr;

  let allAccounts;
  if (accountId === "checking_accounts") {
    allAccounts = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.type, "checking"), eq(accounts.userId, userId)));
  } else if (accountId && accountId !== "all") {
    allAccounts = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, Number(accountId)), eq(accounts.userId, userId)));
  } else {
    allAccounts = await db.select().from(accounts).where(eq(accounts.userId, userId));
  }

  const accountIds = allAccounts.map((a) => a.id);
  const hasAccounts = accountIds.length > 0;
  const realCurrentBalance = allAccounts.reduce((acc, curr) => acc + Number(curr.currentBalance), 0);

  const accountMap = new Map(allAccounts.map((acc) => [acc.id, acc]));

  const isCheckingAccount =
    accountId === "checking_accounts" ||
    Boolean(accountId && accountId !== "all" && allAccounts.some((a) => a.id === Number(accountId) && a.type === "checking"));

  const broadConditions: SQL[] = [
    eq(transactions.userId, userId),
    lte(transactions.dueDate, targetEndDateStr),
    ne(transactions.type, "credit_card_expense"),
    or(
      gte(transactions.dueDate, windowFetchStartStr),
      eq(transactions.status, "pending"),
      eq(transactions.competencyMonth, competencyMonth),
    )!,
  ];

  if (!hasAccounts) {
    broadConditions.push(eq(transactions.id, -1));
  } else if (accountId && accountId !== "all") {
    broadConditions.push(inArray(transactions.accountId, accountIds));
  }

  const userCards = await db.query.creditCards.findMany({
    where: eq(creditCards.userId, userId),
    columns: { id: true, dueDay: true, closingDay: true, name: true },
  });

  const allTxs = await db.query.transactions.findMany({
    where: and(...broadConditions),
    with: {
      category: true,
      subcategory: true,
      account: true,
      creditCard: true,
    },
    orderBy: [asc(transactions.dueDate)],
  });

  // Deduplicação por (fixedTransactionId, competencyMonth) para não suprimir meses futuros quando o atual já está materializado
  const materializedFixedKeys = new Set<string>();
  for (const tx of allTxs) {
    if (tx.fixedTransactionId) {
      if (tx.competencyMonth) {
        materializedFixedKeys.add(`${tx.fixedTransactionId}:${tx.competencyMonth}`);
      }
      const derivedComp = getCompetencyMonth(parseISO(tx.dueDate), closingDay);
      materializedFixedKeys.add(`${tx.fixedTransactionId}:${derivedComp}`);
    }
  }

  // Deduplicação de cartão de crédito: buscar fixedTransactionIds de despesas de cartão
  const ccFixedTxs = await db
    .select({
      fixedTransactionId: transactions.fixedTransactionId,
      dueDate: transactions.dueDate,
      invoiceMonth: transactions.invoiceMonth,
      competencyMonth: transactions.competencyMonth,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.type, "credit_card_expense"),
        isNotNull(transactions.fixedTransactionId),
      ),
    );

  for (const tx of ccFixedTxs) {
    if (!tx.fixedTransactionId) continue;
    if (tx.competencyMonth) {
      materializedFixedKeys.add(`${tx.fixedTransactionId}:${tx.competencyMonth}`);
    }
    if (tx.invoiceMonth) {
      materializedFixedKeys.add(`${tx.fixedTransactionId}:${tx.invoiceMonth}`);
    }
  }

  const activeFixed = await db
    .select()
    .from(fixedTransactions)
    .where(
      and(
        eq(fixedTransactions.active, true),
        eq(fixedTransactions.userId, userId),
        lte(fixedTransactions.startDate, targetEndDateStr),
      ),
    );

  const overridesMap = await getFixedOverridesMapSimple(
    userId,
    activeFixed.map((ft) => ft.id),
  );

  const accountIdSet = new Set(accountIds);
  const matchesAccountFilter = (accId: number | null | undefined): boolean => {
    if (!hasAccounts) return false;
    if (!accountId || accountId === "all") return !accId || accountIdSet.has(accId);
    return Boolean(accId && accountIdSet.has(accId));
  };

  let virtualCounter = 1;
  const virtualTxs: PlanningTransactionItem[] = [];

  const monthCursorStart = subMonths(startOfMonth(parseISO(windowFetchStartStr)), 1);
  const monthCursorEnd = startOfMonth(parseISO(targetEndDateStr));

  for (const ft of activeFixed) {
    const ftStartParsed = parseISO(ft.startDate);
    const ftDay = ftStartParsed.getDate();
    const card = ft.creditCardId ? userCards.find((c) => c.id === ft.creditCardId) : undefined;
    const cardClosingDay = card?.closingDay ?? closingDay;
    const cardDueDay = card?.dueDay ?? 10;

    let monthCursor = new Date(monthCursorStart);
    while (monthCursor <= monthCursorEnd) {
      const safeDay = Math.min(ftDay, lastDayOfMonth(monthCursor).getDate());
      const virtDateObj = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), safeDay);
      const virtDateStr = format(virtDateObj, "yyyy-MM-dd");

      if (virtDateStr >= ft.startDate) {
        let virtInvoiceMonth: string | null = null;
        if (ft.type === "credit_card_expense") {
          virtInvoiceMonth =
            virtDateObj.getDate() > cardClosingDay
              ? format(addMonths(virtDateObj, 1), "yyyy-MM")
              : format(virtDateObj, "yyyy-MM");
        }

        const virtCompMonth = virtInvoiceMonth || getCompetencyMonth(virtDateObj, closingDay);
        const alreadyMaterialized =
          materializedFixedKeys.has(`${ft.id}:${virtCompMonth}`) ||
          Boolean(virtInvoiceMonth && materializedFixedKeys.has(`${ft.id}:${virtInvoiceMonth}`));

        if (!alreadyMaterialized && isFixedActiveForMonth(ft, virtCompMonth)) {
          const override = getFixedOverride(overridesMap, ft.id, virtCompMonth);
          const resolved = resolveFixedOccurrence(ft, override);

          if (resolved) {
            const resolvedDueDate = resolved.overrideDueDate || virtDateStr;
            const resolvedLaunchDate = resolved.overrideLaunchDate || resolvedDueDate;

            if (resolved.type === "credit_card_expense") {
              const paymentDate = buildPaymentDateForInvoice(virtInvoiceMonth || virtCompMonth, cardDueDay);
              if (paymentDate >= windowFetchStartStr && paymentDate <= targetEndDateStr) {
                virtualTxs.push({
                  id: -(1_000_000 + virtualCounter++),
                  type: resolved.type,
                  amount: resolved.amount,
                  dueDate: resolvedDueDate,
                  launchDate: resolvedLaunchDate,
                  description: `${resolved.description} (Projetada)`,
                  accountId: resolved.accountId,
                  creditCardId: resolved.creditCardId,
                  categoryId: resolved.categoryId,
                  subcategoryId: resolved.subcategoryId,
                  status: "pending",
                  competencyMonth: virtCompMonth,
                  invoiceMonth: virtInvoiceMonth,
                  isFixed: false,
                  fixedTransactionId: ft.id,
                  installmentCurrent: null,
                  installmentTotal: null,
                  parentTransactionId: null,
                  installmentParentId: null,
                  observations: null,
                  category: { id: resolved.categoryId, name: "Virtual", icon: "virtual" },
                  account: null,
                  creditCard: card
                    ? { id: card.id, name: card.name, closingDay: card.closingDay, dueDay: card.dueDay }
                    : null,
                });
              }
            } else if (resolvedDueDate >= windowFetchStartStr && resolvedDueDate <= targetEndDateStr) {
              if (resolved.type === "transfer") {
                let originVirtualId: number | null = null;
                if (matchesAccountFilter(resolved.accountId)) {
                  originVirtualId = -(1_000_000 + virtualCounter++);
                  const originAcc = resolved.accountId ? accountMap.get(resolved.accountId) : undefined;
                  virtualTxs.push({
                    id: originVirtualId,
                    type: "transfer",
                    amount: resolved.amount,
                    dueDate: resolvedDueDate,
                    launchDate: resolvedLaunchDate,
                    description: `${resolved.description} (Saída) (Projetada)`,
                    accountId: resolved.accountId,
                    creditCardId: null,
                    categoryId: resolved.categoryId,
                    subcategoryId: resolved.subcategoryId,
                    status: "pending",
                    competencyMonth: virtCompMonth,
                    invoiceMonth: null,
                    isFixed: false,
                    fixedTransactionId: ft.id,
                    installmentCurrent: null,
                    installmentTotal: null,
                    parentTransactionId: null,
                    installmentParentId: null,
                    observations: null,
                    category: { id: resolved.categoryId, name: "Virtual", icon: "virtual" },
                    account: originAcc ? { id: originAcc.id, name: originAcc.name, type: originAcc.type } : null,
                    creditCard: null,
                  });
                }

                if (resolved.destinationAccountId && matchesAccountFilter(resolved.destinationAccountId)) {
                  const destVirtualId = -(1_000_000 + virtualCounter++);
                  const destAcc = accountMap.get(resolved.destinationAccountId);
                  virtualTxs.push({
                    id: destVirtualId,
                    type: "transfer",
                    amount: resolved.amount,
                    dueDate: resolvedDueDate,
                    launchDate: resolvedLaunchDate,
                    description: `${resolved.description} (Entrada) (Projetada)`,
                    accountId: resolved.destinationAccountId,
                    creditCardId: null,
                    categoryId: resolved.categoryId,
                    subcategoryId: resolved.subcategoryId,
                    status: "pending",
                    competencyMonth: virtCompMonth,
                    invoiceMonth: null,
                    isFixed: false,
                    fixedTransactionId: ft.id,
                    installmentCurrent: null,
                    installmentTotal: null,
                    parentTransactionId: originVirtualId ?? -destVirtualId,
                    installmentParentId: null,
                    observations: null,
                    category: { id: resolved.categoryId, name: "Virtual", icon: "virtual" },
                    account: destAcc ? { id: destAcc.id, name: destAcc.name, type: destAcc.type } : null,
                    creditCard: null,
                  });
                }
              } else if (matchesAccountFilter(resolved.accountId)) {
                const resolvedAcc = resolved.accountId ? accountMap.get(resolved.accountId) : undefined;
                virtualTxs.push({
                  id: -(1_000_000 + virtualCounter++),
                  type: resolved.type,
                  amount: resolved.amount,
                  dueDate: resolvedDueDate,
                  launchDate: resolvedLaunchDate,
                  description: `${resolved.description} (Projetada)`,
                  accountId: resolved.accountId,
                  creditCardId: resolved.creditCardId,
                  categoryId: resolved.categoryId,
                  subcategoryId: resolved.subcategoryId,
                  status: "pending",
                  competencyMonth: virtCompMonth,
                  invoiceMonth: null,
                  isFixed: false,
                  fixedTransactionId: ft.id,
                  installmentCurrent: null,
                  installmentTotal: null,
                  parentTransactionId: null,
                  installmentParentId: null,
                  observations: null,
                  category: { id: resolved.categoryId, name: "Virtual", icon: "virtual" },
                  account: resolvedAcc ? { id: resolvedAcc.id, name: resolvedAcc.name, type: resolvedAcc.type } : null,
                  creditCard: null,
                });
              }
            }
          }
        }
      }

      monthCursor = addMonths(monthCursor, 1);
    }
  }

  const realPendingItems: PlanningTransactionItem[] = allTxs
    .filter((tx) => tx.status === "pending")
    .map((tx) => ({
      id: tx.id,
      type: tx.type,
      amount: tx.amount,
      description: tx.description,
      dueDate: tx.dueDate,
      launchDate: tx.launchDate,
      competencyMonth: tx.competencyMonth,
      invoiceMonth: tx.invoiceMonth,
      status: tx.status,
      isFixed: tx.isFixed,
      fixedTransactionId: tx.fixedTransactionId,
      installmentCurrent: tx.installmentCurrent,
      installmentTotal: tx.installmentTotal,
      parentTransactionId: tx.parentTransactionId,
      installmentParentId: tx.installmentParentId,
      observations: tx.observations,
      accountId: tx.accountId,
      creditCardId: tx.creditCardId,
      categoryId: tx.categoryId,
      subcategoryId: tx.subcategoryId,
      account: tx.account ? { id: tx.account.id, name: tx.account.name, type: tx.account.type } : null,
      creditCard: tx.creditCard
        ? {
            id: tx.creditCard.id,
            name: tx.creditCard.name,
            closingDay: tx.creditCard.closingDay,
            dueDay: tx.creditCard.dueDay,
          }
        : null,
      category: tx.category ? { id: tx.category.id, name: tx.category.name, icon: tx.category.icon } : null,
      subcategory: tx.subcategory ? { id: tx.subcategory.id, name: tx.subcategory.name } : null,
    }));

  const processedTxs: PlanningTransactionItem[] = [];
  const pendingCCTxs: PlanningTransactionItem[] = [];

  for (const tx of [...realPendingItems, ...virtualTxs]) {
    if (tx.type === "credit_card_expense") {
      pendingCCTxs.push(tx);
    } else {
      processedTxs.push(tx);
    }
  }

  const includeCreditCards = !accountId || accountId === "all" || isCheckingAccount;

  if (includeCreditCards && hasAccounts) {
    const dbPendingCCTxs = await db.query.transactions.findMany({
      where: and(
        eq(transactions.userId, userId),
        eq(transactions.type, "credit_card_expense"),
        eq(transactions.status, "pending"),
      ),
      with: {
        category: true,
        account: true,
        creditCard: true,
      },
    });

    const paidInvoiceTransfers = await db
      .select({
        creditCardId: transactions.creditCardId,
        competencyMonth: transactions.competencyMonth,
        description: transactions.description,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.type, "transfer"),
          eq(transactions.status, "paid"),
          or(
            isNotNull(transactions.creditCardId),
            sql`${transactions.description} LIKE 'Pagamento de Fatura%'`,
            sql`${transactions.description} LIKE 'Adiantamento de Fatura%'`,
          ),
        ),
      );

    const paidInvoiceKeys = new Set<string>();
    for (const pit of paidInvoiceTransfers) {
      if (pit.creditCardId && pit.competencyMonth) {
        paidInvoiceKeys.add(`${pit.creditCardId}-${pit.competencyMonth}`);
      }
    }

    const realPendingCountByGroup = new Map<string, number>();
    for (const tx of dbPendingCCTxs) {
      if (!tx.creditCardId) continue;
      const invMonth = tx.invoiceMonth || tx.competencyMonth || tx.dueDate.substring(0, 7);
      const groupKey = `${tx.creditCardId}-${invMonth}`;
      realPendingCountByGroup.set(groupKey, (realPendingCountByGroup.get(groupKey) || 0) + 1);
    }

    for (const tx of dbPendingCCTxs) {
      pendingCCTxs.push({
        id: tx.id,
        type: tx.type,
        amount: tx.amount,
        description: tx.description,
        dueDate: tx.dueDate,
        launchDate: tx.launchDate,
        competencyMonth: tx.competencyMonth,
        invoiceMonth: tx.invoiceMonth,
        status: tx.status,
        isFixed: tx.isFixed,
        fixedTransactionId: tx.fixedTransactionId,
        installmentCurrent: tx.installmentCurrent,
        installmentTotal: tx.installmentTotal,
        parentTransactionId: tx.parentTransactionId,
        installmentParentId: tx.installmentParentId,
        observations: tx.observations,
        accountId: tx.accountId,
        creditCardId: tx.creditCardId,
        categoryId: tx.categoryId,
        subcategoryId: tx.subcategoryId,
        account: tx.account ? { id: tx.account.id, name: tx.account.name, type: tx.account.type } : null,
        creditCard: tx.creditCard
          ? {
              id: tx.creditCard.id,
              name: tx.creditCard.name,
              closingDay: tx.creditCard.closingDay,
              dueDay: tx.creditCard.dueDay,
            }
          : null,
        category: tx.category ? { id: tx.category.id, name: tx.category.name, icon: tx.category.icon } : null,
      });
    }

    const ccGroups = new Map<string, PlanningTransactionItem>();
    let invoiceCounter = 1;

    for (const tx of pendingCCTxs) {
      if (!tx.creditCardId) continue;

      const invMonth = tx.invoiceMonth || tx.competencyMonth || tx.dueDate.substring(0, 7);
      const groupKey = `${tx.creditCardId}-${invMonth}`;
      const realPendingCount = realPendingCountByGroup.get(groupKey) || 0;

      if (paidInvoiceKeys.has(groupKey) && realPendingCount === 0) {
        continue;
      }

      if (!ccGroups.has(groupKey)) {
        const card = tx.creditCard || userCards.find((c) => c.id === tx.creditCardId);
        const dueDay = card?.dueDay || 10;
        const paymentDate = buildPaymentDateForInvoice(invMonth, dueDay);

        // Não projetar dívida fantasma retroativa baseada apenas em lançamentos virtuais
        if (paymentDate < todayDate && realPendingCount === 0) {
          continue;
        }

        ccGroups.set(groupKey, {
          id: -(2_000_000 + invoiceCounter++),
          type: "expense",
          amount: "0",
          dueDate: paymentDate,
          launchDate: paymentDate,
          competencyMonth: getCompetencyMonth(parseISO(paymentDate), closingDay),
          invoiceMonth: invMonth,
          status: "pending",
          description: `Fatura Projetada: ${card?.name || "Cartão"}`,
          accountId: null,
          creditCardId: tx.creditCardId,
          categoryId: 0,
          subcategoryId: null,
          isFixed: false,
          fixedTransactionId: null,
          installmentCurrent: null,
          installmentTotal: null,
          parentTransactionId: null,
          installmentParentId: null,
          observations: null,
          account: null,
          creditCard: card
            ? {
                id: card.id,
                name: card.name,
                closingDay: card.closingDay,
                dueDay: card.dueDay,
              }
            : null,
          category: { id: 0, name: "Fatura", icon: "credit-card" },
        });
      }

      const group = ccGroups.get(groupKey);
      if (group) {
        group.amount = String(Number(group.amount) + Number(tx.amount));
      }
    }

    for (const group of ccGroups.values()) {
      if (group.dueDate <= targetEndDateStr) {
        processedTxs.push(group);
      }
    }
  }

  let postCompPaidTxs: PaidMovementLike[] = [];
  let paidWindowTxs: PaidMovementLike[] = [];

  if (hasAccounts && targetStartDateStr <= todayDate) {
    const lastPastDateStr = targetEndDateStr < todayDate ? targetEndDateStr : todayDate;

    if (targetEndDateStr < todayDate) {
      postCompPaidTxs = await db
        .select({
          dueDate: transactions.dueDate,
          type: transactions.type,
          amount: transactions.amount,
          parentTransactionId: transactions.parentTransactionId,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            eq(transactions.status, "paid"),
            gt(transactions.dueDate, targetEndDateStr),
            inArray(transactions.accountId, accountIds),
            ne(transactions.type, "credit_card_expense"),
          ),
        );
    }

    paidWindowTxs = await db
      .select({
        dueDate: transactions.dueDate,
        type: transactions.type,
        amount: transactions.amount,
        parentTransactionId: transactions.parentTransactionId,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.status, "paid"),
          gte(transactions.dueDate, targetStartDateStr),
          lte(transactions.dueDate, lastPastDateStr),
          inArray(transactions.accountId, accountIds),
          ne(transactions.type, "credit_card_expense"),
        ),
      )
      .orderBy(asc(transactions.dueDate));
  }

  return buildPlanningCashFlow({
    todayDate,
    targetStartDateStr,
    targetEndDateStr,
    realCurrentBalance,
    hasAccounts,
    paidWindowTxs,
    postCompPaidTxs,
    pendingTxs: processedTxs,
  });
}
