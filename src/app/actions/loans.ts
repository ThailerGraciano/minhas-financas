"use server";

import { auth } from "@/auth";
import { db } from "@/db";
import {
  accounts,
  categories,
  fixedTransactions,
  loans,
  marketReceiptTransactions,
  settings,
  transactions,
} from "@/db/schema";
import { applyBalanceDelta } from "@/lib/balance-utils";
import { getCompetencyMonth } from "@/lib/competency-utils";
import {
  getFixedOverride,
  getFixedOverridesMapSimple,
  isFixedActiveForMonth,
  resolveFixedOccurrence,
} from "@/lib/fixed-transactions";
import {
  formatCentsForDb,
  formatLoanInstallmentDescription,
  hasExactCentPrecision,
  replanLoanSchema,
  sortReplanRowsChronologically,
  toCents,
  validateReplanRows,
  type ReplanLoanInput,
} from "@/lib/loan-replan";
import { addMonths, format, parseISO } from "date-fns";
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";

type Transaction = typeof transactions.$inferSelect;

export type CreateLoanInput = {
  name: string;
  type: "bank" | "personal";
  totalAmount: number;
  interestRate: number; // default 0
  installments: number;
  date: string; // Data inicial, YYYY-MM-DD
  firstInstallmentDate?: string; // Data da 1ª cobrança, YYYY-MM-DD
  alreadyReceived?: boolean;

  // Se bank
  bankIncomeAccountId?: number; // Onde cai o dinheiro
  bankExpenseAccountId?: number; // Se debitado em conta
  bankCreditCardId?: number; // Se pago no cartão
  categoryId?: number;
  subcategoryId?: number | null;
  firstInvoiceMonth?: string; // Se pago no cartão, qual a primeira fatura (YYYY-MM)

  // Se personal
  reserveAccountId?: number; // De onde sai
  checkingAccountId?: number; // Para onde vai
};

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function getTransferCategoryId(tx: DbTransaction, userId: string) {
  const [cat] = await tx
    .select()
    .from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.type, "transfer")))
    .limit(1);
  if (cat) return cat.id;

  const [newCat] = await tx
    .insert(categories)
    .values({ userId, name: "Transferência", type: "transfer", icon: "arrow-right-left" })
    .returning();
  return newCat.id;
}

export async function createLoan(input: CreateLoanInput) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const userId = session.user.id;

  const userSettings = await db.query.settings.findFirst({
    where: eq(settings.userId, userId),
  });
  const closingDay = userSettings?.closingDay || 1;

  await db.transaction(async (tx) => {
    // 1. Inserir registro matriz
    const [loan] = await tx
      .insert(loans)
      .values({
        userId,
        name: input.name,
        type: input.type,
        totalAmount: input.totalAmount.toString(),
        interestRate: input.interestRate.toString(),
        installments: input.installments,
      })
      .returning();

    const principal = input.totalAmount;
    const rate = input.interestRate / 100;
    const parsedDate = parseISO(input.date);
    const parsedFirstInstallmentDate = input.firstInstallmentDate
      ? parseISO(input.firstInstallmentDate)
      : addMonths(parsedDate, 1);

    if (input.type === "bank") {
      if (!input.categoryId) {
        throw new Error("Missing required fields for bank loan");
      }
      if (!input.alreadyReceived && !input.bankIncomeAccountId) {
        throw new Error("Missing bankIncomeAccountId for bank loan");
      }

      const competencyMonth = getCompetencyMonth(parsedDate, closingDay);

      // Entrada na conta destino (apenas se não foi recebido previamente)
      if (!input.alreadyReceived && input.bankIncomeAccountId) {
        await tx
          .insert(transactions)
          .values({
            userId,
            loanId: loan.id,
            type: "income",
            status: "paid",
            amount: principal.toString(),
            description: `Empréstimo: ${input.name}`,
            dueDate: input.date,
            launchDate: input.date,
            competencyMonth,
            accountId: input.bankIncomeAccountId,
            categoryId: input.categoryId,
            subcategoryId: input.subcategoryId || null,
            paidAt: new Date(),
          })
          .returning();

        await applyBalanceDelta(tx, input.bankIncomeAccountId, principal, "income", "paid");
      }

      const installmentBase = principal / input.installments;
      const installmentValue = rate > 0 ? installmentBase * (1 + rate) : installmentBase;
      const isCreditCard = !!input.bankCreditCardId;

      let parentId: number | null = null;

      for (let i = 1; i <= input.installments; i++) {
        const currentDate = addMonths(parsedFirstInstallmentDate, i - 1);
        const dateStr = format(currentDate, "yyyy-MM-dd");
        const currentCompetency = getCompetencyMonth(currentDate, closingDay);

        let invoiceMonth = null;
        if (isCreditCard && input.firstInvoiceMonth) {
          const firstInvDate = parseISO(`${input.firstInvoiceMonth}-01`);
          invoiceMonth = format(addMonths(firstInvDate, i - 1), "yyyy-MM");
        }

        const [expenseTx]: Transaction[] = await tx
          .insert(transactions)
          .values({
            userId,
            loanId: loan.id,
            type: isCreditCard ? "credit_card_expense" : "expense",
            status: "pending",
            amount: installmentValue.toString(),
            description: `Parcela ${i}/${input.installments} - ${input.name}`,
            dueDate: dateStr,
            launchDate: dateStr,
            competencyMonth: isCreditCard && invoiceMonth ? invoiceMonth : currentCompetency,
            accountId: isCreditCard ? null : input.bankExpenseAccountId,
            creditCardId: isCreditCard ? input.bankCreditCardId : null,
            categoryId: input.categoryId,
            subcategoryId: input.subcategoryId || null,
            installmentCurrent: i,
            installmentTotal: input.installments,
            invoiceMonth,
            installmentParentId: parentId,
          })
          .returning();

        if (i === 1) {
          parentId = expenseTx.id;
        }
      }
    } else if (input.type === "personal") {
      if (!input.reserveAccountId || !input.checkingAccountId) {
        throw new Error("Missing required fields for personal loan");
      }

      const competencyMonth = getCompetencyMonth(parsedDate, closingDay);
      const transferCategoryId = await getTransferCategoryId(tx, userId);

      // Apenas realiza a transferência inicial se NÃO foi recebido previamente
      if (!input.alreadyReceived) {
        // Saída da Reserva
        const [transferOut] = await tx
          .insert(transactions)
          .values({
            userId,
            loanId: loan.id,
            type: "transfer",
            status: "paid",
            amount: principal.toString(),
            description: `Empréstimo concedido: ${input.name} (Saída)`,
            dueDate: input.date,
            launchDate: input.date,
            competencyMonth,
            accountId: input.reserveAccountId,
            categoryId: transferCategoryId,
            paidAt: new Date(),
          })
          .returning();

        await applyBalanceDelta(tx, input.reserveAccountId, principal, "transfer", "paid", null);

        // Entrada na Corrente
        await tx
          .insert(transactions)
          .values({
            userId,
            loanId: loan.id,
            type: "transfer",
            status: "paid",
            amount: principal.toString(),
            description: `Empréstimo concedido: ${input.name} (Entrada)`,
            dueDate: input.date,
            launchDate: input.date,
            competencyMonth,
            accountId: input.checkingAccountId,
            categoryId: transferCategoryId,
            parentTransactionId: transferOut.id,
            paidAt: new Date(),
          })
          .returning();

        await applyBalanceDelta(tx, input.checkingAccountId, principal, "transfer", "paid", transferOut.id);
      }

      const installmentBase = principal / input.installments;
      const installmentValue = rate > 0 ? installmentBase * (1 + rate) : installmentBase;

      let devOutParentId: number | null = null;
      let devInParentId: number | null = null;

      for (let i = 1; i <= input.installments; i++) {
        // Devoluções começam a partir da data da 1ª cobrança
        const currentDate = addMonths(parsedFirstInstallmentDate, i - 1);
        const dateStr = format(currentDate, "yyyy-MM-dd");
        const currentCompetency = getCompetencyMonth(currentDate, closingDay);

        const [devOut]: Transaction[] = await tx
          .insert(transactions)
          .values({
            userId,
            loanId: loan.id,
            type: "transfer",
            status: "pending",
            amount: installmentValue.toString(),
            description: `Devolução ${i}/${input.installments} - ${input.name} (Saída)`,
            dueDate: dateStr,
            launchDate: dateStr,
            competencyMonth: currentCompetency,
            accountId: input.checkingAccountId,
            categoryId: transferCategoryId,
            installmentCurrent: i,
            installmentTotal: input.installments,
            installmentParentId: devOutParentId,
          })
          .returning();

        const [devIn]: Transaction[] = await tx
          .insert(transactions)
          .values({
            userId,
            loanId: loan.id,
            type: "transfer",
            status: "pending",
            amount: installmentValue.toString(),
            description: `Devolução ${i}/${input.installments} - ${input.name} (Entrada)`,
            dueDate: dateStr,
            launchDate: dateStr,
            competencyMonth: currentCompetency,
            accountId: input.reserveAccountId,
            categoryId: transferCategoryId,
            parentTransactionId: devOut.id,
            installmentCurrent: i,
            installmentTotal: input.installments,
            installmentParentId: devInParentId,
          })
          .returning();

        if (i === 1) {
          devOutParentId = devOut.id;
          devInParentId = devIn.id;
        }
      }
    }
  });

  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  revalidatePath("/loans");
}

export type DeleteLoanPaidAction = "revert_and_delete" | "keep";

export async function deleteLoan(loanId: string, paidAction: DeleteLoanPaidAction = "revert_and_delete") {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const userId = session.user.id;

  await db.transaction(async (tx) => {
    const [existingLoan] = await tx
      .select()
      .from(loans)
      .where(and(eq(loans.id, loanId), eq(loans.userId, userId)))
      .limit(1);

    if (!existingLoan) {
      throw new Error("Empréstimo não encontrado");
    }

    const loanTxs = await tx
      .select()
      .from(transactions)
      .where(and(eq(transactions.loanId, loanId), eq(transactions.userId, userId)));

    if (loanTxs.length > 0) {
      if (paidAction === "revert_and_delete") {
        // 1. Estornar o saldo de todas as transações pagas vinculadas ao empréstimo
        for (const item of loanTxs) {
          if (item.status === "paid") {
            await applyBalanceDelta(
              tx,
              item.accountId,
              item.amount,
              item.type,
              item.status,
              item.parentTransactionId,
              true,
              userId,
            );
          }
        }

        const allIds = loanTxs.map((t) => t.id);

        // 2. Remover auto-referências (parentTransactionId / installmentParentId) antes de excluir
        await tx
          .update(transactions)
          .set({ parentTransactionId: null, installmentParentId: null })
          .where(and(eq(transactions.userId, userId), inArray(transactions.id, allIds)));

        await tx
          .update(transactions)
          .set({ installmentParentId: null })
          .where(and(eq(transactions.userId, userId), inArray(transactions.installmentParentId, allIds)));

        await tx
          .update(transactions)
          .set({ parentTransactionId: null })
          .where(and(eq(transactions.userId, userId), inArray(transactions.parentTransactionId, allIds)));

        await tx
          .delete(marketReceiptTransactions)
          .where(inArray(marketReceiptTransactions.transactionId, allIds));

        // 3. Excluir todas as transações do empréstimo
        await tx
          .delete(transactions)
          .where(and(eq(transactions.userId, userId), inArray(transactions.id, allIds)));
      } else {
        // paidAction === "keep"
        // Transações pagas (e pares de transferências pagas) são mantidas
        const initialPaidIds = new Set(loanTxs.filter((t) => t.status === "paid").map((t) => t.id));
        for (const t of loanTxs) {
          if (initialPaidIds.has(t.id) && t.parentTransactionId) {
            initialPaidIds.add(t.parentTransactionId);
          }
          if (t.parentTransactionId && initialPaidIds.has(t.parentTransactionId)) {
            initialPaidIds.add(t.id);
          }
        }

        const keptIds = Array.from(initialPaidIds);
        const deleteIds = loanTxs.filter((t) => !initialPaidIds.has(t.id)).map((t) => t.id);

        // 1. Desvincular transações pagas do loanId ANTES de deletar o loan (devido ao onDelete: cascade)
        if (keptIds.length > 0) {
          await tx
            .update(transactions)
            .set({ loanId: null })
            .where(and(eq(transactions.userId, userId), inArray(transactions.id, keptIds)));
        }

        // 2. Limpar referências de transações que apontem para as que serão excluídas
        if (deleteIds.length > 0) {
          await tx
            .update(transactions)
            .set({ parentTransactionId: null, installmentParentId: null })
            .where(and(eq(transactions.userId, userId), inArray(transactions.id, deleteIds)));

          await tx
            .update(transactions)
            .set({ installmentParentId: null })
            .where(and(eq(transactions.userId, userId), inArray(transactions.installmentParentId, deleteIds)));

          await tx
            .update(transactions)
            .set({ parentTransactionId: null })
            .where(and(eq(transactions.userId, userId), inArray(transactions.parentTransactionId, deleteIds)));

          await tx
            .delete(marketReceiptTransactions)
            .where(inArray(marketReceiptTransactions.transactionId, deleteIds));

          // 3. Excluir apenas as transações não pagas
          await tx
            .delete(transactions)
            .where(and(eq(transactions.userId, userId), inArray(transactions.id, deleteIds)));
        }
      }
    }

    // 4. Excluir o contrato do empréstimo
    await tx.delete(loans).where(and(eq(loans.id, loanId), eq(loans.userId, userId)));
  });

  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  revalidatePath("/loans");
}

export type OriginAccountProgressionMonth = {
  month: string;
  startingBalance: number;
  loanReimbursements: number;
  otherIncomes: number;
  otherOutflows: number;
  netMonth: number;
  projectedBalance: number;
  loanItems: Array<{ description: string; amount: number }>;
  otherItems: Array<{ description: string; amount: number }>;
};

export type LoanOriginAccount = {
  accountId: number;
  accountName: string;
  accountType: string;
  currentBalance: number;
  totalOwed: number;
  totalPaid: number;
  otherRevenuesTotal: number;
  finalProjectedBalance: number;
  loansCount: number;
  associatedLoans: Array<{ id: string; name: string; remaining: number }>;
  monthlyProgression: OriginAccountProgressionMonth[];
};

export type EnrichedLoanOriginAccountSummary = {
  id: number;
  name: string;
  type: string;
  currentBalance: number;
  totalOwed: number;
  finalProjectedBalance: number;
};

export async function getLoansPageData() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const userId = session.user.id;

  const userSettings = await db.query.settings.findFirst({
    where: eq(settings.userId, userId),
  });
  const closingDay = userSettings?.closingDay || 1;

  const userLoans = await db.select().from(loans).where(eq(loans.userId, userId)).orderBy(loans.createdAt);

  if (userLoans.length === 0) {
    return {
      loans: [],
      bankDebtTotal: 0,
      personalDebtTotal: 0,
      amortizationData: [],
      closingDay,
      originAccounts: [],
    };
  }

  const loanIds = userLoans.map((l) => l.id);

  // Fetch all transactions linked to loans
  const allLoanTransactions = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.userId, userId), inArray(transactions.loanId, loanIds)));

  // For bank loans: expense/credit_card_expense transactions
  // For personal loans: transfer transactions that are "saída" (no parentTransactionId = origin transfer out)
  const loanTransactions = allLoanTransactions.filter(
    (tx) => tx.type !== "income" && tx.parentTransactionId === null && tx.installmentTotal !== null,
  );

  const loanDataMap = new Map<
    string,
    {
      totalToPay: number;
      totalPaid: number;
      isCreditCard: boolean;
      pendingByMonth: Map<string, number>;
      installments: Array<{
        id: number;
        amount: number;
        date: string;
        competencyMonth: string;
        status: string;
        installmentCurrent: number | null;
        installmentTotal: number | null;
      }>;
    }
  >();

  for (const loan of userLoans) {
    loanDataMap.set(loan.id, {
      totalToPay: 0,
      totalPaid: 0,
      isCreditCard: false,
      pendingByMonth: new Map(),
      installments: [],
    });
  }

  for (const tx of loanTransactions) {
    if (!tx.loanId) continue;
    const data = loanDataMap.get(tx.loanId);
    if (!data) continue;

    const amount = Number(tx.amount);
    data.totalToPay += amount;
    if (tx.type === "credit_card_expense") {
      data.isCreditCard = true;
    }

    data.installments.push({
      id: tx.id,
      amount,
      date: tx.dueDate,
      competencyMonth: tx.competencyMonth,
      status: tx.status,
      installmentCurrent: tx.installmentCurrent,
      installmentTotal: tx.installmentTotal,
    });

    if (tx.status === "paid") {
      data.totalPaid += amount;
    } else {
      // Group pending amounts by competencyMonth for amortization
      const month = tx.competencyMonth;
      data.pendingByMonth.set(month, (data.pendingByMonth.get(month) || 0) + amount);
    }
  }

  // Map personal loans to their origin account (the account that lent the money)
  const loanOriginAccountIdMap = new Map<string, number>();
  for (const loan of userLoans) {
    if (loan.type === "personal") {
      // Find devIn transaction (the return transfer leg entering into the reserve account)
      const devInTx = allLoanTransactions.find(
        (tx) => tx.loanId === loan.id && tx.type === "transfer" && tx.parentTransactionId !== null,
      );
      if (devInTx?.accountId) {
        loanOriginAccountIdMap.set(loan.id, devInTx.accountId);
      } else {
        // Fallback: check initial transfer out from the reserve account
        const transferOutTx = allLoanTransactions.find(
          (tx) =>
            tx.loanId === loan.id &&
            tx.type === "transfer" &&
            tx.parentTransactionId === null &&
            tx.installmentTotal === null,
        );
        if (transferOutTx?.accountId) {
          loanOriginAccountIdMap.set(loan.id, transferOutTx.accountId);
        }
      }
    }
  }

  const distinctOriginAccountIds = Array.from(new Set(Array.from(loanOriginAccountIdMap.values())));
  const originAccounts: LoanOriginAccount[] = [];
  const loanOriginSummaryMap = new Map<string, EnrichedLoanOriginAccountSummary>();

  if (distinctOriginAccountIds.length > 0) {
    const originAccountsList = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), inArray(accounts.id, distinctOriginAccountIds)));

    const pendingOriginTxs = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          inArray(transactions.accountId, distinctOriginAccountIds),
          eq(transactions.status, "pending"),
        ),
      );

    const allAccountFixedTxs = await db
      .select({
        competencyMonth: transactions.competencyMonth,
        fixedTransactionId: transactions.fixedTransactionId,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          inArray(transactions.accountId, distinctOriginAccountIds),
          isNotNull(transactions.fixedTransactionId),
        ),
      );

    const materializedFixed = new Set<string>();
    for (const t of allAccountFixedTxs) {
      if (t.fixedTransactionId && t.competencyMonth) {
        materializedFixed.add(`${t.competencyMonth}-${t.fixedTransactionId}`);
      }
    }

    const activeFixedInflows = await db
      .select()
      .from(fixedTransactions)
      .where(
        and(
          eq(fixedTransactions.userId, userId),
          eq(fixedTransactions.active, true),
          or(
            and(eq(fixedTransactions.type, "income"), inArray(fixedTransactions.accountId, distinctOriginAccountIds)),
            and(
              eq(fixedTransactions.type, "transfer"),
              inArray(fixedTransactions.destinationAccountId, distinctOriginAccountIds),
            ),
          ),
        ),
      );

    const activeFixedOutflows = await db
      .select()
      .from(fixedTransactions)
      .where(
        and(
          eq(fixedTransactions.userId, userId),
          eq(fixedTransactions.active, true),
          or(
            and(eq(fixedTransactions.type, "expense"), inArray(fixedTransactions.accountId, distinctOriginAccountIds)),
            and(eq(fixedTransactions.type, "transfer"), inArray(fixedTransactions.accountId, distinctOriginAccountIds)),
          ),
        ),
      );

    const allFixedIds = Array.from(
      new Set([...activeFixedInflows.map((f) => f.id), ...activeFixedOutflows.map((f) => f.id)]),
    );
    const fixedOverridesMap = await getFixedOverridesMapSimple(userId, allFixedIds);

    const today = new Date();
    const currentCompetencyMonth = getCompetencyMonth(today, closingDay);

    for (const acc of originAccountsList) {
      const currentBalance = Number(acc.currentBalance);
      const loansForAcc = userLoans.filter((l) => loanOriginAccountIdMap.get(l.id) === acc.id);
      const loanIdsForAcc = new Set(loansForAcc.map((l) => l.id));

      const pendingLoanReturns = pendingOriginTxs.filter(
        (t) => t.loanId && loanIdsForAcc.has(t.loanId) && t.type === "transfer" && t.parentTransactionId !== null,
      );
      const totalOwed = pendingLoanReturns.reduce((sum, t) => sum + Number(t.amount), 0);

      const paidLoanReturns = allLoanTransactions.filter(
        (t) =>
          t.loanId &&
          loanIdsForAcc.has(t.loanId) &&
          t.type === "transfer" &&
          t.parentTransactionId !== null &&
          t.status === "paid",
      );
      const totalPaid = paidLoanReturns.reduce((sum, t) => sum + Number(t.amount), 0);

      const otherPendingTxs = pendingOriginTxs.filter((t) => !t.loanId || !loanIdsForAcc.has(t.loanId));

      const returnMonths = pendingLoanReturns.map((t) => t.competencyMonth).filter(Boolean);
      let minMonth = currentCompetencyMonth;
      let maxMonth = currentCompetencyMonth;
      for (const m of returnMonths) {
        if (m < minMonth) minMonth = m;
        if (m > maxMonth) maxMonth = m;
      }

      // Check for overdue pending non-loan transactions before minMonth
      let runningBalance = currentBalance;
      const overduePendingTxs = otherPendingTxs.filter((t) => t.competencyMonth < minMonth);
      for (const t of overduePendingTxs) {
        const amt = Number(t.amount);
        if (t.type === "income" || (t.type === "transfer" && t.parentTransactionId !== null)) {
          runningBalance += amt;
        } else if (t.type === "expense" || (t.type === "transfer" && t.parentTransactionId === null)) {
          runningBalance -= amt;
        }
      }

      let cursorDate = parseISO(`${minMonth}-01`);
      const endDate = parseISO(`${maxMonth}-01`);
      const monthlyProgression: OriginAccountProgressionMonth[] = [];
      let otherRevenuesTotal = 0;

      while (cursorDate <= endDate) {
        const monthStr = format(cursorDate, "yyyy-MM");

        // 1. Loan reimbursements in monthStr
        const monthLoanTxs = pendingLoanReturns.filter((t) => t.competencyMonth === monthStr);
        const loanAmt = monthLoanTxs.reduce((sum, t) => sum + Number(t.amount), 0);
        const loanItems = monthLoanTxs.map((t) => ({
          description: t.description,
          amount: Number(t.amount),
        }));

        // 2. Other incomes in monthStr
        let monthOtherIncomes = 0;
        const otherItems: Array<{ description: string; amount: number }> = [];

        // Real pending inflows
        const monthPendingInflows = otherPendingTxs.filter(
          (t) =>
            t.competencyMonth === monthStr &&
            (t.type === "income" || (t.type === "transfer" && t.parentTransactionId !== null)),
        );
        for (const t of monthPendingInflows) {
          const amt = Number(t.amount);
          monthOtherIncomes += amt;
          otherItems.push({
            description: t.description,
            amount: amt,
          });
        }

        // Virtual fixed inflows
        for (const ft of activeFixedInflows) {
          if (ft.accountId === acc.id || ft.destinationAccountId === acc.id) {
            const ftStartMonth = ft.startDate.substring(0, 7);
            if (
              monthStr >= ftStartMonth &&
              isFixedActiveForMonth(ft, monthStr) &&
              !materializedFixed.has(`${monthStr}-${ft.id}`)
            ) {
              const override = getFixedOverride(fixedOverridesMap, ft.id, monthStr);
              const resolved = resolveFixedOccurrence(ft, override);
              if (resolved) {
                const amt = Number(resolved.amount);
                monthOtherIncomes += amt;
                otherItems.push({
                  description: `${resolved.description} (Fixo)`,
                  amount: amt,
                });
              }
            }
          }
        }

        // 3. Other outflows in monthStr
        let monthOtherOutflows = 0;
        const monthPendingOutflows = otherPendingTxs.filter(
          (t) =>
            t.competencyMonth === monthStr &&
            (t.type === "expense" || (t.type === "transfer" && t.parentTransactionId === null)),
        );
        for (const t of monthPendingOutflows) {
          const amt = Number(t.amount);
          monthOtherOutflows += amt;
          otherItems.push({
            description: t.description,
            amount: -amt,
          });
        }

        for (const ft of activeFixedOutflows) {
          if (ft.accountId === acc.id) {
            const ftStartMonth = ft.startDate.substring(0, 7);
            if (
              monthStr >= ftStartMonth &&
              isFixedActiveForMonth(ft, monthStr) &&
              !materializedFixed.has(`${monthStr}-${ft.id}`)
            ) {
              const override = getFixedOverride(fixedOverridesMap, ft.id, monthStr);
              const resolved = resolveFixedOccurrence(ft, override);
              if (resolved) {
                const amt = Number(resolved.amount);
                monthOtherOutflows += amt;
                otherItems.push({
                  description: `${resolved.description} (Fixo)`,
                  amount: -amt,
                });
              }
            }
          }
        }

        const netMonth = loanAmt + monthOtherIncomes - monthOtherOutflows;
        const startBal = runningBalance;
        runningBalance += netMonth;
        otherRevenuesTotal += monthOtherIncomes - monthOtherOutflows;

        monthlyProgression.push({
          month: monthStr,
          startingBalance: Math.round(startBal * 100) / 100,
          loanReimbursements: Math.round(loanAmt * 100) / 100,
          otherIncomes: Math.round(monthOtherIncomes * 100) / 100,
          otherOutflows: Math.round(monthOtherOutflows * 100) / 100,
          netMonth: Math.round(netMonth * 100) / 100,
          projectedBalance: Math.round(runningBalance * 100) / 100,
          loanItems,
          otherItems,
        });

        cursorDate = addMonths(cursorDate, 1);
      }

      const finalProjectedBalance = Math.round(runningBalance * 100) / 100;

      originAccounts.push({
        accountId: acc.id,
        accountName: acc.name,
        accountType: acc.type,
        currentBalance: Math.round(currentBalance * 100) / 100,
        totalOwed: Math.round(totalOwed * 100) / 100,
        totalPaid: Math.round(totalPaid * 100) / 100,
        otherRevenuesTotal: Math.round(otherRevenuesTotal * 100) / 100,
        finalProjectedBalance,
        loansCount: loansForAcc.length,
        associatedLoans: loansForAcc.map((l) => {
          const lData = loanDataMap.get(l.id);
          const rem = (lData?.totalToPay ?? 0) - (lData?.totalPaid ?? 0);
          return { id: l.id, name: l.name, remaining: Math.round(rem * 100) / 100 };
        }),
        monthlyProgression,
      });

      for (const l of loansForAcc) {
        loanOriginSummaryMap.set(l.id, {
          id: acc.id,
          name: acc.name,
          type: acc.type,
          currentBalance: Math.round(currentBalance * 100) / 100,
          totalOwed: Math.round(totalOwed * 100) / 100,
          finalProjectedBalance,
        });
      }
    }
  }

  let bankDebtTotal = 0;
  let personalDebtTotal = 0;

  const enrichedLoans = userLoans.map((loan) => {
    const data = loanDataMap.get(loan.id)!;
    const totalToPay = Math.round(data.totalToPay * 100) / 100;
    const totalPaid = Math.round(data.totalPaid * 100) / 100;
    const remaining = Math.round((totalToPay - totalPaid) * 100) / 100;
    const progressPercent = totalToPay > 0 ? Math.round((totalPaid / totalToPay) * 100) : 0;

    // Ordenar parcelas pelo número
    data.installments.sort((a, b) => (a.installmentCurrent || 0) - (b.installmentCurrent || 0));

    if (loan.type === "bank") {
      bankDebtTotal += remaining;
    } else {
      personalDebtTotal += remaining;
    }

    const loanAllTxs = allLoanTransactions.filter((t) => t.loanId === loan.id);
    const hasPaidTransactions = loanAllTxs.some((t) => t.status === "paid");
    const hasInitialDisbursementPaid = loanAllTxs.some((t) => t.installmentTotal === null && t.status === "paid");
    const paidInstallmentsCount = data.installments.filter((i) => i.status === "paid").length;
    const pendingInstallmentsCount = data.installments.filter((i) => i.status !== "paid").length;

    return {
      id: loan.id,
      name: loan.name,
      type: loan.type,
      isCreditCard: data.isCreditCard,
      totalAmount: Number(loan.totalAmount),
      interestRate: Number(loan.interestRate),
      installments: loan.installments,
      createdAt: loan.createdAt,
      totalToPay,
      totalPaid,
      remaining,
      progressPercent,
      installmentList: data.installments,
      originAccount: loanOriginSummaryMap.get(loan.id) ?? null,
      hasPaidTransactions,
      hasInitialDisbursementPaid,
      paidInstallmentsCount,
      pendingInstallmentsCount,
    };
  });

  // Build amortization chart data: aggregate all pending amounts by month
  // showing the remaining debt going down to zero
  const allPendingByMonth = new Map<string, { bank: number; personal: number }>();

  for (const loan of userLoans) {
    const data = loanDataMap.get(loan.id)!;
    for (const [month, amount] of data.pendingByMonth) {
      const entry = allPendingByMonth.get(month) || { bank: 0, personal: 0 };
      if (loan.type === "bank") {
        entry.bank += amount;
      } else {
        entry.personal += amount;
      }
      allPendingByMonth.set(month, entry);
    }
  }

  // Sort months and compute running balance (debt goes down as months pass)
  const sortedMonths = Array.from(allPendingByMonth.keys()).sort();

  let runningBank = bankDebtTotal;
  let runningPersonal = personalDebtTotal;

  const amortizationData = sortedMonths.map((month) => {
    const entry = allPendingByMonth.get(month)!;
    // The chart starts at full debt and subtracts payments each month
    const bankBefore = runningBank;
    const personalBefore = runningPersonal;

    runningBank -= entry.bank;
    runningPersonal -= entry.personal;

    return {
      month,
      "Dívida Externa": Math.max(0, Math.round(bankBefore * 100) / 100),
      "Dívida Interna": Math.max(0, Math.round(personalBefore * 100) / 100),
    };
  });

  // Add the final zero point
  if (sortedMonths.length > 0) {
    const lastMonth = sortedMonths[sortedMonths.length - 1];
    const lastDate = parseISO(`${lastMonth}-01`);
    const finalMonth = format(addMonths(lastDate, 1), "yyyy-MM");
    amortizationData.push({
      month: finalMonth,
      "Dívida Externa": Math.max(0, Math.round(runningBank * 100) / 100),
      "Dívida Interna": Math.max(0, Math.round(runningPersonal * 100) / 100),
    });
  }

  return {
    loans: enrichedLoans,
    bankDebtTotal: Math.round(bankDebtTotal * 100) / 100,
    personalDebtTotal: Math.round(personalDebtTotal * 100) / 100,
    amortizationData,
    closingDay,
    originAccounts,
  };
}

export async function updateInstallmentDate(transactionId: number, date: string, competencyMonth: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  const userId = session.user.id;

  const [tx] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
    .limit(1);

  if (!tx) return;

  const updateFields = {
    dueDate: date,
    launchDate: date,
    competencyMonth,
    ...(tx.type === "credit_card_expense" ? { invoiceMonth: competencyMonth } : {}),
  };

  // Atualizar a própria transação
  await db
    .update(transactions)
    .set(updateFields)
    .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)));

  // Se a transação for a perna "out" de um personal loan, precisamos atualizar a perna "in"
  // E também o inverso. Mas a UI mostra a perna "out" que foi buscada.
  // Procuramos qualquer transação que tenha essa transação como parent (ou vice-versa)

  // Buscar se tem filhas
  await db
    .update(transactions)
    .set({ dueDate: date, launchDate: date, competencyMonth })
    .where(and(eq(transactions.parentTransactionId, transactionId), eq(transactions.userId, userId)));

  // Atualizar a mãe caso seja filha, mantendo a consistência do dia
  if (tx.parentTransactionId) {
    await db
      .update(transactions)
      .set({ dueDate: date, launchDate: date, competencyMonth })
      .where(and(eq(transactions.id, tx.parentTransactionId), eq(transactions.userId, userId)));
  }

  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  revalidatePath("/loans");
}

export type ReplanLoanResult =
  | { success: true; installmentsCount: number }
  | { success: false; error: string };

export async function replanLoanInstallments(input: ReplanLoanInput): Promise<ReplanLoanResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Não autorizado." };
  }
  const userId = session.user.id;

  const parsed = replanLoanSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos para replanejamento.",
    };
  }

  if (parsed.data.installments.some((item) => !hasExactCentPrecision(item.amount))) {
    return {
      success: false,
      error: "Os valores das parcelas devem ter no máximo 2 casas decimais.",
    };
  }

  try {
    const result = await db.transaction(async (tx): Promise<ReplanLoanResult> => {
      const [existingLoan] = await tx
        .select()
        .from(loans)
        .where(and(eq(loans.id, parsed.data.loanId), eq(loans.userId, userId)))
        .limit(1);

      if (!existingLoan) {
        return { success: false, error: "Empréstimo não encontrado." };
      }

      const [userSettings] = await tx
        .select()
        .from(settings)
        .where(eq(settings.userId, userId))
        .limit(1);
      const closingDay = userSettings?.closingDay || 1;

      const loanTxs = await tx
        .select()
        .from(transactions)
        .where(and(eq(transactions.loanId, existingLoan.id), eq(transactions.userId, userId)));

      const primaryInstallments = loanTxs.filter(
        (t) => t.type !== "income" && t.parentTransactionId === null && t.installmentTotal !== null,
      );

      const sortBySchedule = (a: Transaction, b: Transaction) =>
        (a.installmentCurrent ?? 0) - (b.installmentCurrent ?? 0) ||
        a.dueDate.localeCompare(b.dueDate) ||
        a.id - b.id;

      const paidPrimary = primaryInstallments.filter((t) => t.status === "paid").sort(sortBySchedule);
      const pendingPrimary = primaryInstallments.filter((t) => t.status !== "paid").sort(sortBySchedule);

      if (pendingPrimary.length === 0) {
        return {
          success: false,
          error: "Este empréstimo não possui parcelas pendentes para replanejar.",
        };
      }

      const expectedTotalCents = pendingPrimary.reduce((sum, t) => sum + toCents(Number(t.amount)), 0);
      const draftRows = parsed.data.installments.map((item) => ({
        amountCents: toCents(item.amount),
        date: item.date,
      }));

      const validation = validateReplanRows(draftRows, expectedTotalCents);
      if (!validation.valid) {
        return {
          success: false,
          error: validation.errorMessage ?? "A distribuição das parcelas é inválida.",
        };
      }

      const templateTx = pendingPrimary[0] ?? paidPrimary[0];
      const isCreditCard = existingLoan.type === "bank" && templateTx.type === "credit_card_expense";
      const expenseAccountId = existingLoan.type === "bank" && !isCreditCard ? templateTx.accountId : null;
      const creditCardId = existingLoan.type === "bank" && isCreditCard ? templateTx.creditCardId : null;
      const categoryId = templateTx.categoryId;
      const subcategoryId = templateTx.subcategoryId;

      let checkingAccountId: number | null = null;
      let reserveAccountId: number | null = null;
      let transferCategoryId: number = categoryId;

      if (existingLoan.type === "personal") {
        checkingAccountId = templateTx.accountId;
        reserveAccountId =
          loanTxs.find((t) => t.parentTransactionId === templateTx.id)?.accountId ??
          loanTxs.find((t) => t.type === "transfer" && t.parentTransactionId !== null && t.installmentTotal !== null)
            ?.accountId ??
          loanTxs.find((t) => t.type === "transfer" && t.parentTransactionId === null && t.installmentTotal === null)
            ?.accountId ??
          null;

        if (!checkingAccountId || !reserveAccountId) {
          return {
            success: false,
            error: "Não foi possível identificar as contas vinculadas ao empréstimo pessoal.",
          };
        }

        transferCategoryId = templateTx.categoryId || (await getTransferCategoryId(tx, userId));
      }

      const paidPrimaryIds = new Set(paidPrimary.map((t) => t.id));
      const paidChildByParentId = new Map<number, Transaction>();
      for (const item of loanTxs) {
        if (item.parentTransactionId !== null && paidPrimaryIds.has(item.parentTransactionId)) {
          paidChildByParentId.set(item.parentTransactionId, item);
        }
      }

      const pendingPrimaryIds = new Set(pendingPrimary.map((t) => t.id));
      const pairedPendingChildren = loanTxs.filter(
        (t) => t.parentTransactionId !== null && pendingPrimaryIds.has(t.parentTransactionId),
      );

      if (pairedPendingChildren.some((t) => t.status === "paid")) {
        return {
          success: false,
          error:
            "Existem transferências vinculadas já pagas para parcelas pendentes. Verifique o extrato antes de replanejar.",
        };
      }

      const deleteIds = [
        ...pendingPrimary.map((t) => t.id),
        ...pairedPendingChildren.map((t) => t.id),
      ];

      // Limpar auto-referências e vínculos de mercado antes de excluir parcelas pendentes
      await tx
        .update(transactions)
        .set({ parentTransactionId: null, installmentParentId: null })
        .where(and(eq(transactions.userId, userId), inArray(transactions.id, deleteIds)));

      await tx
        .update(transactions)
        .set({ installmentParentId: null })
        .where(and(eq(transactions.userId, userId), inArray(transactions.installmentParentId, deleteIds)));

      await tx
        .update(transactions)
        .set({ parentTransactionId: null })
        .where(and(eq(transactions.userId, userId), inArray(transactions.parentTransactionId, deleteIds)));

      await tx
        .delete(marketReceiptTransactions)
        .where(inArray(marketReceiptTransactions.transactionId, deleteIds));

      await tx
        .delete(transactions)
        .where(and(eq(transactions.userId, userId), inArray(transactions.id, deleteIds)));

      const sortedNew = sortReplanRowsChronologically(draftRows);
      const newTotalInstallments = paidPrimary.length + sortedNew.length;

      let rootOutId: number | null = null;
      let rootInId: number | null = null;

      // Renumerar parcelas já pagas preservando valores, datas, status e saldos
      for (let idx = 0; idx < paidPrimary.length; idx++) {
        const paidTx = paidPrimary[idx];
        const num = idx + 1;
        const parentForPaid = idx === 0 ? null : rootOutId;

        await tx
          .update(transactions)
          .set({
            installmentCurrent: num,
            installmentTotal: newTotalInstallments,
            installmentParentId: parentForPaid,
            description: formatLoanInstallmentDescription(
              existingLoan.name,
              existingLoan.type,
              num,
              newTotalInstallments,
              existingLoan.type === "personal" ? "out" : undefined,
            ),
          })
          .where(and(eq(transactions.id, paidTx.id), eq(transactions.userId, userId)));

        if (idx === 0) {
          rootOutId = paidTx.id;
        }

        if (existingLoan.type === "personal") {
          const paidChild = paidChildByParentId.get(paidTx.id);
          if (paidChild) {
            const inParentForPaid = rootInId === null ? null : rootInId;
            await tx
              .update(transactions)
              .set({
                installmentCurrent: num,
                installmentTotal: newTotalInstallments,
                installmentParentId: inParentForPaid,
                description: formatLoanInstallmentDescription(
                  existingLoan.name,
                  existingLoan.type,
                  num,
                  newTotalInstallments,
                  "in",
                ),
              })
              .where(and(eq(transactions.id, paidChild.id), eq(transactions.userId, userId)));

            if (rootInId === null) {
              rootInId = paidChild.id;
            }
          }
        }
      }

      // Inserir as novas parcelas pendentes replanejadas
      for (let idx = 0; idx < sortedNew.length; idx++) {
        const item = sortedNew[idx];
        const num = paidPrimary.length + idx + 1;
        const amountStr = formatCentsForDb(item.amountCents);
        const parsedDate = parseISO(item.date);

        if (existingLoan.type === "bank") {
          const invoiceMonth = isCreditCard ? item.date.slice(0, 7) : null;
          const competencyMonth =
            isCreditCard && invoiceMonth ? invoiceMonth : getCompetencyMonth(parsedDate, closingDay);

          const [inserted] = await tx
            .insert(transactions)
            .values({
              userId,
              loanId: existingLoan.id,
              type: isCreditCard ? "credit_card_expense" : "expense",
              status: "pending",
              amount: amountStr,
              description: formatLoanInstallmentDescription(
                existingLoan.name,
                existingLoan.type,
                num,
                newTotalInstallments,
              ),
              dueDate: item.date,
              launchDate: item.date,
              competencyMonth,
              accountId: expenseAccountId,
              creditCardId,
              categoryId,
              subcategoryId,
              installmentCurrent: num,
              installmentTotal: newTotalInstallments,
              invoiceMonth,
              installmentParentId: rootOutId,
            })
            .returning();

          if (rootOutId === null) {
            rootOutId = inserted.id;
          }
        } else if (existingLoan.type === "personal" && checkingAccountId && reserveAccountId) {
          const competencyMonth = getCompetencyMonth(parsedDate, closingDay);

          const [devOut] = await tx
            .insert(transactions)
            .values({
              userId,
              loanId: existingLoan.id,
              type: "transfer",
              status: "pending",
              amount: amountStr,
              description: formatLoanInstallmentDescription(
                existingLoan.name,
                existingLoan.type,
                num,
                newTotalInstallments,
                "out",
              ),
              dueDate: item.date,
              launchDate: item.date,
              competencyMonth,
              accountId: checkingAccountId,
              categoryId: transferCategoryId,
              installmentCurrent: num,
              installmentTotal: newTotalInstallments,
              installmentParentId: rootOutId,
            })
            .returning();

          const [devIn] = await tx
            .insert(transactions)
            .values({
              userId,
              loanId: existingLoan.id,
              type: "transfer",
              status: "pending",
              amount: amountStr,
              description: formatLoanInstallmentDescription(
                existingLoan.name,
                existingLoan.type,
                num,
                newTotalInstallments,
                "in",
              ),
              dueDate: item.date,
              launchDate: item.date,
              competencyMonth,
              accountId: reserveAccountId,
              categoryId: transferCategoryId,
              parentTransactionId: devOut.id,
              installmentCurrent: num,
              installmentTotal: newTotalInstallments,
              installmentParentId: rootInId,
            })
            .returning();

          if (rootOutId === null) {
            rootOutId = devOut.id;
          }
          if (rootInId === null) {
            rootInId = devIn.id;
          }
        }
      }

      await tx
        .update(loans)
        .set({ installments: newTotalInstallments })
        .where(and(eq(loans.id, existingLoan.id), eq(loans.userId, userId)));

      return { success: true, installmentsCount: newTotalInstallments };
    });

    if (!result.success) {
      return result;
    }

    revalidatePath("/");
    revalidatePath("/transactions");
    revalidatePath("/dashboard");
    revalidatePath("/loans");
    revalidatePath("/planning");
    revalidatePath("/credit-cards");

    return result;
  } catch (error) {
    console.error("Erro ao replanejar empréstimo:", error);
    return {
      success: false,
      error: "Erro inesperado ao replanejar as parcelas do empréstimo.",
    };
  }
}
