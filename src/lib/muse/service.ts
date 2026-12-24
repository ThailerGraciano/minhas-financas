import { db } from "@/db";
import {
  accounts,
  categories,
  creditCards,
  marketItems,
  marketReceipts,
  marketReceiptTransactions,
  settings,
  subcategories,
  transactions,
} from "@/db/schema";
import { applyBalanceDelta, type DBTransaction } from "@/lib/balance-utils";
import {
  buildGlobalCompetencyCondition,
  calculateCreditCardDueDate,
  getCompetencyMonth,
  getInvoiceCondition,
  getTargetInvoiceMonth,
} from "@/lib/competency-utils";
import { getDefaultCompetencyMonth, getTodayInBrazil } from "@/lib/date-utils";
import { addMonths, format, parseISO } from "date-fns";
import { and, asc, desc, eq, gte, ilike, inArray, lte, ne, notInArray, or, type SQL } from "drizzle-orm";
import { buildMuseImportHash, MuseHttpError, roundCurrency, safeRevalidatePaths, toMoneyString } from "./http";
import {
  parseReceiptDate,
  type CategoriesQuery,
  type CreateMarketReceiptBody,
  type CreateTransactionBody,
  type ListMarketReceiptsQuery,
  type ListTransactionsQuery,
  type SummaryQuery,
  type UpdateTransactionBody,
} from "./schemas";

export interface MuseAccountDto {
  id: number;
  name: string;
  type: string;
  currentBalance: number;
  targetAmount: number | null;
}

export interface MuseCreditCardDto {
  id: number;
  name: string;
  creditLimit: number;
  closingDay: number;
  dueDay: number;
  invoiceMonth: string;
  invoiceTotal: number;
  invoicePaid: number;
  invoicePending: number;
  usedLimit: number;
  availableLimit: number;
}

export interface MuseSubcategoryDto {
  id: number;
  name: string;
  isPredictable: boolean;
  defaultConsumptionNature: string | null;
}

export interface MuseCategoryDto {
  id: number;
  name: string;
  type: string;
  icon: string;
  isPredictable: boolean;
  defaultConsumptionNature: string | null;
  subcategories: MuseSubcategoryDto[];
}

export interface MuseCardInvoiceSummaryDto {
  creditCardId: number;
  creditCardName: string;
  invoiceMonth: string;
  invoiceTotal: number;
  invoicePending: number;
  invoicePaid: number;
}

export interface MuseSummaryDto {
  competencyMonth: string;
  dateMode: "due_date" | "launch_date";
  closingDay: number;
  totalBalance: number;
  totalIncome: number;
  paidIncome: number;
  pendingIncome: number;
  totalExpense: number;
  paidExpense: number;
  pendingExpense: number;
  fixedExpense: number;
  variableExpense: number;
  installmentExpense: number;
  netBalance: number;
  transactionCount: number;
  cardInvoices: MuseCardInvoiceSummaryDto[];
}

export interface MuseTransactionDto {
  id: number;
  type: string;
  description: string;
  amount: number;
  status: string;
  launchDate: string;
  dueDate: string;
  competencyMonth: string;
  invoiceMonth: string | null;
  accountId: number | null;
  accountName: string | null;
  creditCardId: number | null;
  creditCardName: string | null;
  categoryId: number;
  categoryName: string | null;
  subcategoryId: number | null;
  subcategoryName: string | null;
  installmentCurrent: number | null;
  installmentTotal: number | null;
  parentTransactionId: number | null;
  installmentParentId: number | null;
  fixedTransactionId: string | null;
  observations: string | null;
  paidAt: string | null;
  marketReceiptIds: string[];
  hasMarketReceipt: boolean;
}

export interface MuseMarketItemDto {
  id: string;
  description: string;
  quantity: number;
  unit_measure: string;
  category: string;
  unit_price: number;
  original_price: number;
  discount_amount: number;
  net_price: number;
}

export interface MuseMarketReceiptDto {
  id: string;
  storeName: string;
  date: string;
  totalAmount: number;
  linkedTransactionIds: number[];
  items?: MuseMarketItemDto[];
}

export interface MuseLinkedTransactionSummaryDto {
  id: number;
  type: string;
  description: string;
  amount: number;
  status: string;
  launchDate: string;
  dueDate: string;
  competencyMonth: string;
  accountId: number | null;
  creditCardId: number | null;
}

export interface MuseMarketReceiptDetailDto {
  id: string;
  storeName: string;
  date: string;
  totalAmount: number;
  items: MuseMarketItemDto[];
  linkedTransactions: MuseLinkedTransactionSummaryDto[];
}

export interface MuseCreateTransactionResult {
  idempotentReplay: boolean;
  transaction: MuseTransactionDto;
  createdIds: number[];
}

export interface MuseCreateMarketReceiptResult {
  idempotentReplay: boolean;
  receiptId: string;
  storeName: string;
  date: string;
  totalAmount: number;
  itemsCount: number;
  linkedTransactionIds: number[];
  createdTransactionId: number | null;
  createdTransactionIds: number[];
}

interface TransactionRelationRow {
  id: number;
  type: string;
  description: string;
  amount: string;
  status: string;
  launchDate: string;
  dueDate: string;
  competencyMonth: string;
  invoiceMonth: string | null;
  accountId: number | null;
  creditCardId: number | null;
  categoryId: number;
  subcategoryId: number | null;
  installmentCurrent: number | null;
  installmentTotal: number | null;
  parentTransactionId: number | null;
  installmentParentId: number | null;
  fixedTransactionId: string | null;
  observations: string | null;
  paidAt: Date | null;
  account: { name: string } | null;
  creditCard: { name: string } | null;
  category: { name: string } | null;
  subcategory: { name: string } | null;
}

interface InsertTxInternalParams {
  type: "income" | "expense" | "transfer" | "credit_card_expense";
  description: string;
  amount: number;
  accountId: number | null;
  destinationAccountId: number | null;
  creditCardId: number | null;
  categoryId: number | null;
  subcategoryId: number | null;
  launchDate?: string;
  dueDate?: string;
  invoiceMonth?: string | null;
  status?: "pending" | "paid";
  observations?: string | null;
  installmentTotal?: number;
  currentInstallment?: number;
  isTotalAmount?: boolean;
  idempotencyKey?: string;
}

async function getClosingDay(userId: string): Promise<number> {
  const [userSettings] = await db
    .select({ closingDay: settings.closingDay })
    .from(settings)
    .where(eq(settings.userId, userId))
    .limit(1);
  return userSettings?.closingDay || 25;
}

async function assertOwnedAccount(tx: DBTransaction, userId: string, accountId: number, label: string) {
  const [account] = await tx
    .select({ id: accounts.id, name: accounts.name })
    .from(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
    .limit(1);

  if (!account) {
    throw new MuseHttpError(404, `${label} (ID ${accountId}) não encontrada.`);
  }
  return account;
}

async function assertOwnedCreditCard(tx: DBTransaction, userId: string, creditCardId: number) {
  const [card] = await tx
    .select()
    .from(creditCards)
    .where(and(eq(creditCards.id, creditCardId), eq(creditCards.userId, userId)))
    .limit(1);

  if (!card) {
    throw new MuseHttpError(404, `Cartão de crédito (ID ${creditCardId}) não encontrado.`);
  }
  return card;
}

async function resolveCategoryAndSubcategory(
  tx: DBTransaction,
  userId: string,
  type: "income" | "expense" | "transfer" | "credit_card_expense",
  categoryId: number | null,
  subcategoryId: number | null,
): Promise<{ categoryId: number; subcategoryId: number | null }> {
  if (type === "transfer" && !categoryId) {
    const [existingTransferCat] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.userId, userId), eq(categories.type, "transfer")))
      .limit(1);

    if (existingTransferCat) {
      if (subcategoryId) {
        const [ownedSub] = await tx
          .select({ id: subcategories.id })
          .from(subcategories)
          .where(
            and(
              eq(subcategories.id, subcategoryId),
              eq(subcategories.categoryId, existingTransferCat.id),
              eq(subcategories.userId, userId),
            ),
          )
          .limit(1);
        if (!ownedSub) {
          throw new MuseHttpError(404, `Subcategoria (ID ${subcategoryId}) não encontrada para esta categoria.`);
        }
        return { categoryId: existingTransferCat.id, subcategoryId: ownedSub.id };
      }
      return { categoryId: existingTransferCat.id, subcategoryId: null };
    }

    const [createdTransferCat] = await tx
      .insert(categories)
      .values({ userId, name: "Transferência", type: "transfer", icon: "arrow-right-left" })
      .returning({ id: categories.id });

    return { categoryId: createdTransferCat.id, subcategoryId: null };
  }

  if (!categoryId) {
    throw new MuseHttpError(422, "categoryId é obrigatório.");
  }

  const [ownedCategory] = await tx
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
    .limit(1);

  if (!ownedCategory) {
    throw new MuseHttpError(404, `Categoria (ID ${categoryId}) não encontrada.`);
  }

  if (subcategoryId !== null) {
    const [ownedSub] = await tx
      .select({ id: subcategories.id })
      .from(subcategories)
      .where(
        and(
          eq(subcategories.id, subcategoryId),
          eq(subcategories.categoryId, ownedCategory.id),
          eq(subcategories.userId, userId),
        ),
      )
      .limit(1);

    if (!ownedSub) {
      throw new MuseHttpError(
        404,
        `Subcategoria (ID ${subcategoryId}) não encontrada para a categoria ${ownedCategory.id}.`,
      );
    }

    return { categoryId: ownedCategory.id, subcategoryId: ownedSub.id };
  }

  if (type === "transfer") {
    return { categoryId: ownedCategory.id, subcategoryId: null };
  }

  const categorySubcategories = await tx
    .select({ id: subcategories.id, name: subcategories.name })
    .from(subcategories)
    .where(and(eq(subcategories.categoryId, ownedCategory.id), eq(subcategories.userId, userId)))
    .orderBy(asc(subcategories.id));

  const defaultGeneral = categorySubcategories.find((sub) => sub.name.trim().toLowerCase() === "geral");
  if (defaultGeneral) {
    return { categoryId: ownedCategory.id, subcategoryId: defaultGeneral.id };
  }

  if (categorySubcategories.length > 0) {
    return { categoryId: ownedCategory.id, subcategoryId: categorySubcategories[0].id };
  }

  const [createdGeneral] = await tx
    .insert(subcategories)
    .values({ userId, categoryId: ownedCategory.id, name: "Geral" })
    .returning({ id: subcategories.id });

  return { categoryId: ownedCategory.id, subcategoryId: createdGeneral.id };
}

function mapTransactionRowToDto(row: TransactionRelationRow, marketReceiptIds: string[]): MuseTransactionDto {
  return {
    id: row.id,
    type: row.type,
    description: row.description,
    amount: roundCurrency(Number(row.amount)),
    status: row.status,
    launchDate: row.launchDate,
    dueDate: row.dueDate,
    competencyMonth: row.competencyMonth,
    invoiceMonth: row.invoiceMonth,
    accountId: row.accountId,
    accountName: row.account?.name ?? null,
    creditCardId: row.creditCardId,
    creditCardName: row.creditCard?.name ?? null,
    categoryId: row.categoryId,
    categoryName: row.category?.name ?? null,
    subcategoryId: row.subcategoryId,
    subcategoryName: row.subcategory?.name ?? null,
    installmentCurrent: row.installmentCurrent,
    installmentTotal: row.installmentTotal,
    parentTransactionId: row.parentTransactionId,
    installmentParentId: row.installmentParentId,
    fixedTransactionId: row.fixedTransactionId,
    observations: row.observations,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    marketReceiptIds,
    hasMarketReceipt: marketReceiptIds.length > 0,
  };
}

async function fetchReceiptIdsByTransactionId(
  executor: typeof db | DBTransaction,
  transactionIds: number[],
): Promise<Map<number, string[]>> {
  const map = new Map<number, string[]>();
  if (transactionIds.length === 0) return map;

  const links = await executor
    .select({
      transactionId: marketReceiptTransactions.transactionId,
      receiptId: marketReceiptTransactions.receiptId,
    })
    .from(marketReceiptTransactions)
    .where(inArray(marketReceiptTransactions.transactionId, transactionIds));

  for (const link of links) {
    const existing = map.get(link.transactionId) ?? [];
    existing.push(link.receiptId);
    map.set(link.transactionId, existing);
  }
  return map;
}

async function getTransactionDtoByIdInExecutor(
  executor: typeof db | DBTransaction,
  userId: string,
  transactionId: number,
): Promise<MuseTransactionDto | null> {
  const row = await executor.query.transactions.findFirst({
    where: and(eq(transactions.id, transactionId), eq(transactions.userId, userId)),
    with: {
      account: { columns: { name: true } },
      creditCard: { columns: { name: true } },
      category: { columns: { name: true } },
      subcategory: { columns: { name: true } },
    },
  });

  if (!row) return null;

  const receiptMap = await fetchReceiptIdsByTransactionId(executor, [row.id]);
  return mapTransactionRowToDto(row, receiptMap.get(row.id) ?? []);
}

function getMarketCompetencyDateRange(competencyMonth: string, closingDay: number): { startDate: Date; endDate: Date } {
  const [year, month] = competencyMonth.split("-").map(Number);
  const startDate = new Date(year, month - 2, closingDay + 1, 0, 0, 0, 0);
  const endDate = new Date(year, month - 1, closingDay, 23, 59, 59, 999);
  return { startDate, endDate };
}

function mapMarketItemToDto(item: typeof marketItems.$inferSelect): MuseMarketItemDto {
  return {
    id: item.id,
    description: item.description,
    quantity: Number(item.quantity),
    unit_measure: item.unitMeasure,
    category: item.category || "Outros",
    unit_price: roundCurrency(Number(item.unitPrice)),
    original_price: roundCurrency(Number(item.originalPrice)),
    discount_amount: roundCurrency(Number(item.discountAmount)),
    net_price: roundCurrency(Number(item.netPrice)),
  };
}

export async function listAccountsForUser(
  userId: string,
): Promise<{ accounts: MuseAccountDto[]; totalBalance: number }> {
  const rows = await db
    .select({
      id: accounts.id,
      name: accounts.name,
      type: accounts.type,
      currentBalance: accounts.currentBalance,
      targetAmount: accounts.targetAmount,
    })
    .from(accounts)
    .where(eq(accounts.userId, userId))
    .orderBy(desc(accounts.currentBalance));

  const mapped: MuseAccountDto[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    currentBalance: roundCurrency(Number(row.currentBalance)),
    targetAmount: row.targetAmount !== null ? roundCurrency(Number(row.targetAmount)) : null,
  }));

  const totalBalance = roundCurrency(mapped.reduce((sum, acc) => sum + acc.currentBalance, 0));
  return { accounts: mapped, totalBalance };
}

export async function listCreditCardsForUser(
  userId: string,
  month?: string,
): Promise<{ competencyMonth: string; closingDay: number; creditCards: MuseCreditCardDto[] }> {
  const closingDay = await getClosingDay(userId);
  const competencyMonth = month ?? getDefaultCompetencyMonth(closingDay);

  const cards = await db.select().from(creditCards).where(eq(creditCards.userId, userId)).orderBy(asc(creditCards.name));

  const resultCards: MuseCreditCardDto[] = [];

  for (const card of cards) {
    const invoiceMonth = getTargetInvoiceMonth(competencyMonth, closingDay, card.dueDay);

    const [invoiceTxs, pendingCardTxs] = await Promise.all([
      db
        .select({
          amount: transactions.amount,
          status: transactions.status,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            eq(transactions.creditCardId, card.id),
            eq(transactions.type, "credit_card_expense"),
            ne(transactions.status, "ignored"),
            getInvoiceCondition(invoiceMonth, card.closingDay),
          ),
        ),
      db
        .select({ amount: transactions.amount })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            eq(transactions.creditCardId, card.id),
            eq(transactions.type, "credit_card_expense"),
            eq(transactions.status, "pending"),
          ),
        ),
    ]);

    let invoiceTotal = 0;
    let invoicePending = 0;
    for (const tx of invoiceTxs) {
      const amount = Number(tx.amount);
      invoiceTotal += amount;
      if (tx.status === "pending") {
        invoicePending += amount;
      }
    }

    const roundedInvoiceTotal = roundCurrency(invoiceTotal);
    const roundedInvoicePending = roundCurrency(invoicePending);
    const roundedInvoicePaid = roundCurrency(roundedInvoiceTotal - roundedInvoicePending);

    const pendingLimitSum = pendingCardTxs.reduce((sum, tx) => sum + Number(tx.amount), 0);
    const usedLimit = Math.max(0, roundCurrency(pendingLimitSum));
    const creditLimit = roundCurrency(Number(card.creditLimit));
    const availableLimit = roundCurrency(creditLimit - usedLimit);

    resultCards.push({
      id: card.id,
      name: card.name,
      creditLimit,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
      invoiceMonth,
      invoiceTotal: roundedInvoiceTotal,
      invoicePaid: roundedInvoicePaid,
      invoicePending: roundedInvoicePending,
      usedLimit,
      availableLimit,
    });
  }

  return {
    competencyMonth,
    closingDay,
    creditCards: resultCards,
  };
}

export async function listCategoriesForUser(
  userId: string,
  query: CategoriesQuery,
): Promise<{ categories: MuseCategoryDto[] }> {
  const whereClause = query.type
    ? and(eq(categories.userId, userId), eq(categories.type, query.type))
    : eq(categories.userId, userId);

  const rows = await db.query.categories.findMany({
    where: whereClause,
    with: {
      subcategories: {
        orderBy: (sub, { asc: ascOrder }) => [ascOrder(sub.name)],
      },
    },
    orderBy: (cat, { asc: ascOrder }) => [ascOrder(cat.name)],
  });

  return {
    categories: rows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      icon: row.icon,
      isPredictable: row.isPredictable,
      defaultConsumptionNature: row.defaultConsumptionNature,
      subcategories: row.subcategories.map((sub) => ({
        id: sub.id,
        name: sub.name,
        isPredictable: sub.isPredictable,
        defaultConsumptionNature: sub.defaultConsumptionNature,
      })),
    })),
  };
}

export async function getFinancialSummaryForUser(userId: string, query: SummaryQuery): Promise<MuseSummaryDto> {
  const closingDay = await getClosingDay(userId);
  const competencyMonth = query.month ?? getDefaultCompetencyMonth(closingDay);
  const dateMode = query.dateMode;

  const [allAccounts, allCards] = await Promise.all([
    db.select({ currentBalance: accounts.currentBalance }).from(accounts).where(eq(accounts.userId, userId)),
    db
      .select({
        id: creditCards.id,
        name: creditCards.name,
        dueDay: creditCards.dueDay,
        closingDay: creditCards.closingDay,
      })
      .from(creditCards)
      .where(eq(creditCards.userId, userId)),
  ]);

  const totalBalance = roundCurrency(allAccounts.reduce((sum, acc) => sum + Number(acc.currentBalance), 0));

  const condition = buildGlobalCompetencyCondition(competencyMonth, closingDay, userId, allCards, dateMode);
  const rows = await db
    .select({
      type: transactions.type,
      status: transactions.status,
      amount: transactions.amount,
      creditCardId: transactions.creditCardId,
      installmentTotal: transactions.installmentTotal,
      fixedTransactionId: transactions.fixedTransactionId,
      isFixed: transactions.isFixed,
    })
    .from(transactions)
    .where(and(condition, ne(transactions.status, "ignored")));

  let totalIncome = 0;
  let paidIncome = 0;
  let pendingIncome = 0;
  let totalExpense = 0;
  let paidExpense = 0;
  let pendingExpense = 0;
  let fixedExpense = 0;
  let variableExpense = 0;
  let installmentExpense = 0;

  for (const row of rows) {
    const val = Number(row.amount);
    if (row.type === "income") {
      totalIncome += val;
      if (row.status === "paid") paidIncome += val;
      else if (row.status === "pending") pendingIncome += val;
    } else if (row.type === "expense" || row.type === "credit_card_expense") {
      totalExpense += val;
      if (row.status === "paid") paidExpense += val;
      else if (row.status === "pending") pendingExpense += val;

      const isInstallment = Boolean(row.installmentTotal && row.installmentTotal > 1);
      const isFixed = Boolean(row.fixedTransactionId || row.isFixed);
      if (isInstallment) installmentExpense += val;
      else if (isFixed) fixedExpense += val;
      else variableExpense += val;
    }
  }

  const cardInvoices: MuseCardInvoiceSummaryDto[] = allCards.map((card) => {
    const invoiceMonth = getTargetInvoiceMonth(competencyMonth, closingDay, card.dueDay);
    const cardTxs = rows.filter((r) => r.creditCardId === card.id && r.type === "credit_card_expense");
    let invoiceTotal = 0;
    let invoicePending = 0;
    for (const tx of cardTxs) {
      const val = Number(tx.amount);
      invoiceTotal += val;
      if (tx.status === "pending") {
        invoicePending += val;
      }
    }
    const roundedTotal = roundCurrency(invoiceTotal);
    const roundedPending = roundCurrency(invoicePending);
    return {
      creditCardId: card.id,
      creditCardName: card.name,
      invoiceMonth,
      invoiceTotal: roundedTotal,
      invoicePending: roundedPending,
      invoicePaid: roundCurrency(roundedTotal - roundedPending),
    };
  });

  const roundedIncome = roundCurrency(totalIncome);
  const roundedExpense = roundCurrency(totalExpense);

  return {
    competencyMonth,
    dateMode,
    closingDay,
    totalBalance,
    totalIncome: roundedIncome,
    paidIncome: roundCurrency(paidIncome),
    pendingIncome: roundCurrency(pendingIncome),
    totalExpense: roundedExpense,
    paidExpense: roundCurrency(paidExpense),
    pendingExpense: roundCurrency(pendingExpense),
    fixedExpense: roundCurrency(fixedExpense),
    variableExpense: roundCurrency(variableExpense),
    installmentExpense: roundCurrency(installmentExpense),
    netBalance: roundCurrency(roundedIncome - roundedExpense),
    transactionCount: rows.length,
    cardInvoices,
  };
}

export async function listTransactionsForUser(
  userId: string,
  filters: ListTransactionsQuery,
): Promise<{ transactions: MuseTransactionDto[]; count: number; limit: number; offset: number }> {
  const conditions: SQL[] = [eq(transactions.userId, userId)];
  const dateMode = filters.dateMode;

  if (filters.month) {
    const [closingDay, userCards] = await Promise.all([
      getClosingDay(userId),
      db
        .select({ id: creditCards.id, dueDay: creditCards.dueDay, closingDay: creditCards.closingDay })
        .from(creditCards)
        .where(eq(creditCards.userId, userId)),
    ]);

    conditions.push(buildGlobalCompetencyCondition(filters.month, closingDay, userId, userCards, dateMode));
  }

  const targetDateColumn = dateMode === "launch_date" ? transactions.launchDate : transactions.dueDate;
  if (filters.from) {
    conditions.push(gte(targetDateColumn, filters.from));
  }
  if (filters.to) {
    conditions.push(lte(targetDateColumn, filters.to));
  }
  if (filters.type) {
    conditions.push(eq(transactions.type, filters.type));
  }
  if (filters.status) {
    conditions.push(eq(transactions.status, filters.status));
  } else {
    conditions.push(ne(transactions.status, "ignored"));
  }
  if (filters.accountId) {
    conditions.push(eq(transactions.accountId, filters.accountId));
  }
  if (filters.creditCardId) {
    conditions.push(eq(transactions.creditCardId, filters.creditCardId));
  }
  if (filters.categoryId) {
    conditions.push(eq(transactions.categoryId, filters.categoryId));
  }
  if (filters.query) {
    conditions.push(ilike(transactions.description, `%${filters.query}%`));
  }

  const rows = await db.query.transactions.findMany({
    where: and(...conditions),
    with: {
      account: { columns: { name: true } },
      creditCard: { columns: { name: true } },
      category: { columns: { name: true } },
      subcategory: { columns: { name: true } },
    },
    orderBy: (t, { desc: descOrder }) => [
      dateMode === "launch_date" ? descOrder(t.launchDate) : descOrder(t.dueDate),
      descOrder(t.id),
    ],
    limit: filters.limit,
    offset: filters.offset,
  });

  const receiptMap = await fetchReceiptIdsByTransactionId(
    db,
    rows.map((r) => r.id),
  );

  const mapped = rows.map((row) => mapTransactionRowToDto(row, receiptMap.get(row.id) ?? []));
  return {
    transactions: mapped,
    count: mapped.length,
    limit: filters.limit,
    offset: filters.offset,
  };
}

export async function getTransactionByIdForUser(userId: string, transactionId: number): Promise<MuseTransactionDto> {
  const dto = await getTransactionDtoByIdInExecutor(db, userId, transactionId);
  if (!dto) {
    throw new MuseHttpError(404, `Transação (ID ${transactionId}) não encontrada.`);
  }
  return dto;
}

async function insertTransactionInTx(
  tx: DBTransaction,
  userId: string,
  input: InsertTxInternalParams,
  closingDay: number,
): Promise<MuseCreateTransactionResult> {
  const importHash = input.idempotencyKey ? buildMuseImportHash(userId, input.idempotencyKey) : null;

  if (importHash) {
    const [existing] = await tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), eq(transactions.importHash, importHash)))
      .limit(1);

    if (existing) {
      const existingDto = await getTransactionDtoByIdInTxOrThrow(tx, userId, existing.id);
      return {
        idempotentReplay: true,
        transaction: existingDto,
        createdIds: [existing.id],
      };
    }
  }

  const todayStr = format(getTodayInBrazil(), "yyyy-MM-dd");
  let launchDate = input.launchDate ?? input.dueDate ?? todayStr;
  let dueDate = input.dueDate ?? input.launchDate ?? todayStr;
  let invoiceMonth: string | null = null;
  let competencyMonth: string;
  let accountId: number | null = input.accountId;
  let creditCardId: number | null = input.creditCardId;
  let status: "pending" | "paid";

  if (input.type === "credit_card_expense") {
    if (!creditCardId) {
      throw new MuseHttpError(422, "creditCardId é obrigatório para despesas no cartão de crédito.");
    }
    const card = await assertOwnedCreditCard(tx, userId, creditCardId);
    const calculatedDueDate = calculateCreditCardDueDate(parseISO(launchDate), card.closingDay, card.dueDay);
    dueDate = input.dueDate ?? format(calculatedDueDate, "yyyy-MM-dd");
    invoiceMonth = input.invoiceMonth ?? format(calculatedDueDate, "yyyy-MM");
    competencyMonth = invoiceMonth;
    accountId = null;
    status = input.status ?? "pending";
  } else {
    if (!accountId) {
      throw new MuseHttpError(422, "accountId é obrigatório.");
    }
    await assertOwnedAccount(tx, userId, accountId, "Conta");
    if (input.type === "transfer") {
      if (!input.destinationAccountId) {
        throw new MuseHttpError(422, "destinationAccountId é obrigatório para transferências.");
      }
      await assertOwnedAccount(tx, userId, input.destinationAccountId, "Conta de destino");
    }
    creditCardId = null;
    invoiceMonth = null;
    competencyMonth = getCompetencyMonth(parseISO(dueDate), closingDay);
    status = input.status ?? "paid";
    launchDate = input.launchDate ?? dueDate;
  }

  const resolvedCategory = await resolveCategoryAndSubcategory(
    tx,
    userId,
    input.type,
    input.categoryId,
    input.subcategoryId,
  );

  const isTransfer = input.type === "transfer" && input.destinationAccountId !== null;
  const totalInstallments = input.installmentTotal ?? 1;
  const currentInstallment = input.currentInstallment ?? 1;
  const basePaidAt = status === "paid" ? new Date() : null;
  const observations = input.observations ?? null;

  const createdIds: number[] = [];

  if (totalInstallments > 1) {
    let baseParcelAmount = roundCurrency(input.amount);
    let lastParcelAmount = roundCurrency(input.amount);

    if (input.isTotalAmount) {
      const total = roundCurrency(input.amount);
      baseParcelAmount = roundCurrency(total / totalInstallments);
      lastParcelAmount = roundCurrency(total - baseParcelAmount * (totalInstallments - 1));
    }

    const firstAmount = toMoneyString(currentInstallment === totalInstallments ? lastParcelAmount : baseParcelAmount);
    const baseDueDateObj = parseISO(dueDate);
    const baseLaunchDateObj = parseISO(launchDate);
    const baseCompetencyObj = parseISO(`${competencyMonth}-01`);

    let originParentId: number;
    let destParentId: number | null = null;

    if (isTransfer && input.destinationAccountId !== null) {
      const [originTx] = await tx
        .insert(transactions)
        .values({
          userId,
          type: input.type,
          accountId,
          creditCardId: null,
          categoryId: resolvedCategory.categoryId,
          subcategoryId: resolvedCategory.subcategoryId,
          amount: firstAmount,
          description: `${input.description} (${currentInstallment}/${totalInstallments}) (Saída)`,
          dueDate,
          launchDate,
          competencyMonth,
          invoiceMonth: null,
          status,
          paidAt: basePaidAt,
          isFixed: false,
          installmentCurrent: currentInstallment,
          installmentTotal: totalInstallments,
          observations,
          importHash,
        })
        .returning({ id: transactions.id });

      originParentId = originTx.id;
      createdIds.push(originTx.id);
      await applyBalanceDelta(tx, accountId, firstAmount, input.type, status, null, false, userId);

      const [destTx] = await tx
        .insert(transactions)
        .values({
          userId,
          type: input.type,
          accountId: input.destinationAccountId,
          creditCardId: null,
          categoryId: resolvedCategory.categoryId,
          subcategoryId: resolvedCategory.subcategoryId,
          amount: firstAmount,
          description: `${input.description} (${currentInstallment}/${totalInstallments}) (Entrada)`,
          dueDate,
          launchDate,
          competencyMonth,
          invoiceMonth: null,
          status,
          paidAt: basePaidAt,
          isFixed: false,
          installmentCurrent: currentInstallment,
          installmentTotal: totalInstallments,
          parentTransactionId: originTx.id,
          observations,
          importHash: null,
        })
        .returning({ id: transactions.id });

      destParentId = destTx.id;
      await applyBalanceDelta(
        tx,
        input.destinationAccountId,
        firstAmount,
        input.type,
        status,
        originTx.id,
        false,
        userId,
      );
    } else {
      const [parentTx] = await tx
        .insert(transactions)
        .values({
          userId,
          type: input.type,
          accountId,
          creditCardId,
          categoryId: resolvedCategory.categoryId,
          subcategoryId: resolvedCategory.subcategoryId,
          amount: firstAmount,
          description: `${input.description} (${currentInstallment}/${totalInstallments})`,
          dueDate,
          launchDate,
          competencyMonth,
          invoiceMonth,
          status,
          paidAt: basePaidAt,
          isFixed: false,
          installmentCurrent: currentInstallment,
          installmentTotal: totalInstallments,
          observations,
          importHash,
        })
        .returning({ id: transactions.id });

      originParentId = parentTx.id;
      createdIds.push(parentTx.id);
      await applyBalanceDelta(tx, accountId, firstAmount, input.type, status, null, false, userId);
    }

    for (let i = currentInstallment + 1; i <= totalInstallments; i++) {
      const offset = i - currentInstallment;
      const nextDueDate = format(addMonths(baseDueDateObj, offset), "yyyy-MM-dd");
      const nextLaunchDate = format(addMonths(baseLaunchDateObj, offset), "yyyy-MM-dd");
      const nextCompetencyMonth = format(addMonths(baseCompetencyObj, offset), "yyyy-MM");
      const nextInvoiceMonth = input.type === "credit_card_expense" ? nextCompetencyMonth : null;
      const parcelAmount = toMoneyString(i === totalInstallments ? lastParcelAmount : baseParcelAmount);

      if (isTransfer && input.destinationAccountId !== null) {
        const [originParcel] = await tx
          .insert(transactions)
          .values({
            userId,
            type: input.type,
            accountId,
            creditCardId: null,
            categoryId: resolvedCategory.categoryId,
            subcategoryId: resolvedCategory.subcategoryId,
            amount: parcelAmount,
            description: `${input.description} (${i}/${totalInstallments}) (Saída)`,
            dueDate: nextDueDate,
            launchDate: nextLaunchDate,
            competencyMonth: nextCompetencyMonth,
            invoiceMonth: null,
            status: "pending",
            paidAt: null,
            isFixed: false,
            installmentCurrent: i,
            installmentTotal: totalInstallments,
            installmentParentId: originParentId,
            observations,
            importHash: null,
          })
          .returning({ id: transactions.id });

        createdIds.push(originParcel.id);

        await tx.insert(transactions).values({
          userId,
          type: input.type,
          accountId: input.destinationAccountId,
          creditCardId: null,
          categoryId: resolvedCategory.categoryId,
          subcategoryId: resolvedCategory.subcategoryId,
          amount: parcelAmount,
          description: `${input.description} (${i}/${totalInstallments}) (Entrada)`,
          dueDate: nextDueDate,
          launchDate: nextLaunchDate,
          competencyMonth: nextCompetencyMonth,
          invoiceMonth: null,
          status: "pending",
          paidAt: null,
          isFixed: false,
          installmentCurrent: i,
          installmentTotal: totalInstallments,
          parentTransactionId: originParcel.id,
          installmentParentId: destParentId,
          observations,
          importHash: null,
        });
      } else {
        const [parcelTx] = await tx
          .insert(transactions)
          .values({
            userId,
            type: input.type,
            accountId,
            creditCardId,
            categoryId: resolvedCategory.categoryId,
            subcategoryId: resolvedCategory.subcategoryId,
            amount: parcelAmount,
            description: `${input.description} (${i}/${totalInstallments})`,
            dueDate: nextDueDate,
            launchDate: nextLaunchDate,
            competencyMonth: nextCompetencyMonth,
            invoiceMonth: nextInvoiceMonth,
            status: "pending",
            paidAt: null,
            isFixed: false,
            installmentCurrent: i,
            installmentTotal: totalInstallments,
            installmentParentId: originParentId,
            observations,
            importHash: null,
          })
          .returning({ id: transactions.id });

        createdIds.push(parcelTx.id);
      }
    }

    const primaryTransaction = await getTransactionDtoByIdInTxOrThrow(tx, userId, originParentId);
    return { idempotentReplay: false, transaction: primaryTransaction, createdIds };
  }

  const amountStr = toMoneyString(input.amount);

  if (isTransfer && input.destinationAccountId !== null) {
    const [originTx] = await tx
      .insert(transactions)
      .values({
        userId,
        type: input.type,
        accountId,
        creditCardId: null,
        categoryId: resolvedCategory.categoryId,
        subcategoryId: resolvedCategory.subcategoryId,
        amount: amountStr,
        description: `${input.description} (Saída)`,
        dueDate,
        launchDate,
        competencyMonth,
        invoiceMonth: null,
        status,
        paidAt: basePaidAt,
        isFixed: false,
        observations,
        importHash,
      })
      .returning({ id: transactions.id });

    await applyBalanceDelta(tx, accountId, amountStr, input.type, status, null, false, userId);

    await tx.insert(transactions).values({
      userId,
      type: input.type,
      accountId: input.destinationAccountId,
      creditCardId: null,
      categoryId: resolvedCategory.categoryId,
      subcategoryId: resolvedCategory.subcategoryId,
      amount: amountStr,
      description: `${input.description} (Entrada)`,
      dueDate,
      launchDate,
      competencyMonth,
      invoiceMonth: null,
      status,
      paidAt: basePaidAt,
      isFixed: false,
      parentTransactionId: originTx.id,
      observations,
      importHash: null,
    });

    await applyBalanceDelta(tx, input.destinationAccountId, amountStr, input.type, status, originTx.id, false, userId);

    createdIds.push(originTx.id);
    const primaryTransaction = await getTransactionDtoByIdInTxOrThrow(tx, userId, originTx.id);
    return { idempotentReplay: false, transaction: primaryTransaction, createdIds };
  }

  const [createdTx] = await tx
    .insert(transactions)
    .values({
      userId,
      type: input.type,
      accountId,
      creditCardId,
      categoryId: resolvedCategory.categoryId,
      subcategoryId: resolvedCategory.subcategoryId,
      amount: amountStr,
      description: input.description,
      dueDate,
      launchDate,
      competencyMonth,
      invoiceMonth,
      status,
      paidAt: basePaidAt,
      isFixed: false,
      observations,
      importHash,
    })
    .returning({ id: transactions.id });

  await applyBalanceDelta(tx, accountId, amountStr, input.type, status, null, false, userId);
  createdIds.push(createdTx.id);

  const primaryTransaction = await getTransactionDtoByIdInTxOrThrow(tx, userId, createdTx.id);
  return { idempotentReplay: false, transaction: primaryTransaction, createdIds };
}

async function getTransactionDtoByIdInTxOrThrow(
  tx: DBTransaction,
  userId: string,
  transactionId: number,
): Promise<MuseTransactionDto> {
  const dto = await getTransactionDtoByIdInExecutor(tx, userId, transactionId);
  if (!dto) {
    throw new MuseHttpError(500, "Falha ao carregar transação criada.");
  }
  return dto;
}

export async function createTransactionForUser(
  userId: string,
  input: CreateTransactionBody,
): Promise<MuseCreateTransactionResult> {
  const closingDay = await getClosingDay(userId);

  const result = await db.transaction(async (tx) => {
    return insertTransactionInTx(
      tx,
      userId,
      {
        type: input.type,
        description: input.description,
        amount: input.amount,
        accountId: input.accountId ?? null,
        destinationAccountId: input.destinationAccountId ?? null,
        creditCardId: input.creditCardId ?? null,
        categoryId: input.categoryId ?? null,
        subcategoryId: input.subcategoryId ?? null,
        launchDate: input.launchDate,
        dueDate: input.dueDate,
        invoiceMonth: input.invoiceMonth,
        status: input.status,
        observations: input.observations,
        installmentTotal: input.installmentTotal,
        currentInstallment: input.currentInstallment,
        isTotalAmount: input.isTotalAmount,
        idempotencyKey: input.idempotencyKey,
      },
      closingDay,
    );
  });

  if (!result.idempotentReplay) {
    safeRevalidatePaths(["/", "/transactions", "/planning", "/credit-cards", "/accounts"]);
  }

  return result;
}

export async function updateTransactionForUser(
  userId: string,
  transactionId: number,
  input: UpdateTransactionBody,
): Promise<MuseTransactionDto> {
  const closingDay = await getClosingDay(userId);

  const updatedDto = await db.transaction(async (tx) => {
    const [oldTx] = await tx
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
      .limit(1);

    if (!oldTx) {
      throw new MuseHttpError(404, `Transação (ID ${transactionId}) não encontrada.`);
    }

    if (input.categoryId !== undefined || input.subcategoryId !== undefined) {
      const targetCategoryId = input.categoryId ?? oldTx.categoryId;
      const [ownedCat] = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.id, targetCategoryId), eq(categories.userId, userId)))
        .limit(1);

      if (!ownedCat) {
        throw new MuseHttpError(404, `Categoria (ID ${targetCategoryId}) não encontrada.`);
      }

      if (input.subcategoryId !== undefined && input.subcategoryId !== null) {
        const [ownedSub] = await tx
          .select({ id: subcategories.id })
          .from(subcategories)
          .where(
            and(
              eq(subcategories.id, input.subcategoryId),
              eq(subcategories.categoryId, targetCategoryId),
              eq(subcategories.userId, userId),
            ),
          )
          .limit(1);

        if (!ownedSub) {
          throw new MuseHttpError(
            404,
            `Subcategoria (ID ${input.subcategoryId}) não encontrada para a categoria ${targetCategoryId}.`,
          );
        }
      }
    }

    if (oldTx.type === "credit_card_expense" && input.invoiceMonth === null) {
      throw new MuseHttpError(422, "invoiceMonth não pode ser nulo para despesas no cartão de crédito.");
    }

    if (input.creditCardId !== undefined && input.creditCardId !== null) {
      if (oldTx.type !== "credit_card_expense") {
        throw new MuseHttpError(422, "creditCardId só é permitido para despesas no cartão de crédito.");
      }
      await assertOwnedCreditCard(tx, userId, input.creditCardId);
    }

    const commonUpdate: Partial<typeof transactions.$inferInsert> = {};
    if (input.amount !== undefined) commonUpdate.amount = toMoneyString(input.amount);
    if (input.dueDate !== undefined) commonUpdate.dueDate = input.dueDate;
    if (input.launchDate !== undefined) commonUpdate.launchDate = input.launchDate;
    if (input.categoryId !== undefined) commonUpdate.categoryId = input.categoryId;
    if (input.subcategoryId !== undefined) commonUpdate.subcategoryId = input.subcategoryId;
    if (input.observations !== undefined) commonUpdate.observations = input.observations;

    if (input.status !== undefined) {
      commonUpdate.status = input.status;
      if (input.status === "paid" && oldTx.status !== "paid") {
        commonUpdate.paidAt = new Date();
      } else if (input.status === "pending") {
        commonUpdate.paidAt = null;
      }
    }

    if (oldTx.type === "credit_card_expense") {
      if (input.invoiceMonth !== undefined && input.invoiceMonth !== null) {
        commonUpdate.invoiceMonth = input.invoiceMonth;
        commonUpdate.competencyMonth = input.invoiceMonth;
      }
      if (input.creditCardId !== undefined) {
        commonUpdate.creditCardId = input.creditCardId;
      }
    } else {
      if (input.invoiceMonth !== undefined) {
        commonUpdate.invoiceMonth = null;
      }
      if (input.dueDate !== undefined) {
        commonUpdate.competencyMonth = getCompetencyMonth(parseISO(input.dueDate), closingDay);
      }
    }

    if (oldTx.type === "transfer") {
      const isDestinationTx = oldTx.parentTransactionId !== null;
      const otherTx = isDestinationTx
        ? await tx.query.transactions.findFirst({
            where: and(eq(transactions.id, oldTx.parentTransactionId!), eq(transactions.userId, userId)),
          })
        : await tx.query.transactions.findFirst({
            where: and(eq(transactions.parentTransactionId, oldTx.id), eq(transactions.userId, userId)),
          });

      const originOld = isDestinationTx ? otherTx : oldTx;
      const destOld = isDestinationTx ? oldTx : otherTx;

      if (input.accountId !== undefined && input.accountId !== null) {
        await assertOwnedAccount(tx, userId, input.accountId, "Conta de origem");
      }
      if (input.destinationAccountId !== undefined && input.destinationAccountId !== null) {
        await assertOwnedAccount(tx, userId, input.destinationAccountId, "Conta de destino");
      }

      const finalOriginAccountId = input.accountId !== undefined ? input.accountId : (originOld?.accountId ?? null);
      const finalDestAccountId =
        input.destinationAccountId !== undefined ? input.destinationAccountId : (destOld?.accountId ?? null);

      if (finalOriginAccountId && finalDestAccountId && finalOriginAccountId === finalDestAccountId) {
        throw new MuseHttpError(422, "A conta de destino deve ser diferente da conta de origem.");
      }

      if (originOld) {
        await applyBalanceDelta(
          tx,
          originOld.accountId,
          originOld.amount,
          originOld.type,
          originOld.status,
          originOld.parentTransactionId,
          true,
          userId,
        );
      }
      if (destOld) {
        await applyBalanceDelta(
          tx,
          destOld.accountId,
          destOld.amount,
          destOld.type,
          destOld.status,
          destOld.parentTransactionId,
          true,
          userId,
        );
      }

      const cleanedDesc = input.description
        ? input.description.replace(/\s*\(Saída\)|\s*\(Entrada\)/g, "").trim()
        : undefined;

      if (originOld) {
        const originUpdate: Partial<typeof transactions.$inferInsert> = { ...commonUpdate };
        if (cleanedDesc !== undefined) originUpdate.description = `${cleanedDesc} (Saída)`;
        if (input.accountId !== undefined) originUpdate.accountId = input.accountId;

        const [updatedOrigin] = await tx
          .update(transactions)
          .set(originUpdate)
          .where(and(eq(transactions.id, originOld.id), eq(transactions.userId, userId)))
          .returning();

        await applyBalanceDelta(
          tx,
          updatedOrigin.accountId,
          updatedOrigin.amount,
          updatedOrigin.type,
          updatedOrigin.status,
          updatedOrigin.parentTransactionId,
          false,
          userId,
        );
      }

      if (destOld) {
        const destUpdate: Partial<typeof transactions.$inferInsert> = { ...commonUpdate };
        if (cleanedDesc !== undefined) destUpdate.description = `${cleanedDesc} (Entrada)`;
        if (input.destinationAccountId !== undefined) destUpdate.accountId = input.destinationAccountId;

        const [updatedDest] = await tx
          .update(transactions)
          .set(destUpdate)
          .where(and(eq(transactions.id, destOld.id), eq(transactions.userId, userId)))
          .returning();

        await applyBalanceDelta(
          tx,
          updatedDest.accountId,
          updatedDest.amount,
          updatedDest.type,
          updatedDest.status,
          updatedDest.parentTransactionId,
          false,
          userId,
        );
      }
    } else {
      const nonTransferUpdate: Partial<typeof transactions.$inferInsert> = { ...commonUpdate };
      if (input.description !== undefined) nonTransferUpdate.description = input.description;

      if (input.accountId !== undefined) {
        if (oldTx.type === "credit_card_expense" && input.accountId !== null) {
          throw new MuseHttpError(422, "accountId não é permitido para despesas no cartão de crédito.");
        }
        if (input.accountId !== null) {
          await assertOwnedAccount(tx, userId, input.accountId, "Conta");
        }
        nonTransferUpdate.accountId = input.accountId;
      }

      await applyBalanceDelta(
        tx,
        oldTx.accountId,
        oldTx.amount,
        oldTx.type,
        oldTx.status,
        oldTx.parentTransactionId,
        true,
        userId,
      );

      const [updatedTx] = await tx
        .update(transactions)
        .set(nonTransferUpdate)
        .where(and(eq(transactions.id, oldTx.id), eq(transactions.userId, userId)))
        .returning();

      await applyBalanceDelta(
        tx,
        updatedTx.accountId,
        updatedTx.amount,
        updatedTx.type,
        updatedTx.status,
        updatedTx.parentTransactionId,
        false,
        userId,
      );
    }

    return getTransactionDtoByIdInTxOrThrow(tx, userId, oldTx.id);
  });

  safeRevalidatePaths(["/", "/transactions", "/planning", "/credit-cards", "/accounts"]);
  return updatedDto;
}

export async function deleteTransactionForUser(
  userId: string,
  transactionId: number,
  mode: "single" | "future",
): Promise<{ deletedIds: number[] }> {
  const deletedIds = await db.transaction(async (tx) => {
    const [targetTx] = await tx
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
      .limit(1);

    if (!targetTx) {
      throw new MuseHttpError(404, `Transação (ID ${transactionId}) não encontrada.`);
    }

    const rowsToDeleteMap = new Map<number, typeof transactions.$inferSelect>();

    if (mode === "future") {
      const parentId = targetTx.installmentParentId || targetTx.parentTransactionId || targetTx.id;
      const relatedRows = await tx
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, userId),
            gte(transactions.dueDate, targetTx.dueDate),
            or(
              eq(transactions.installmentParentId, parentId),
              eq(transactions.parentTransactionId, parentId),
              eq(transactions.id, parentId),
            ),
          ),
        );

      for (const row of relatedRows) {
        rowsToDeleteMap.set(row.id, row);
      }

      const candidateIds = Array.from(rowsToDeleteMap.keys());
      if (candidateIds.length > 0) {
        const linkedChildren = await tx
          .select()
          .from(transactions)
          .where(and(eq(transactions.userId, userId), inArray(transactions.parentTransactionId, candidateIds)));

        for (const child of linkedChildren) {
          rowsToDeleteMap.set(child.id, child);
        }
      }
    } else {
      rowsToDeleteMap.set(targetTx.id, targetTx);
      if (targetTx.type === "transfer") {
        const otherTx = targetTx.parentTransactionId
          ? await tx.query.transactions.findFirst({
              where: and(eq(transactions.id, targetTx.parentTransactionId), eq(transactions.userId, userId)),
            })
          : await tx.query.transactions.findFirst({
              where: and(eq(transactions.parentTransactionId, targetTx.id), eq(transactions.userId, userId)),
            });

        if (otherTx) {
          rowsToDeleteMap.set(otherTx.id, otherTx);
        }
      }
    }

    const sortedRowsToDelete = Array.from(rowsToDeleteMap.values()).sort((a, b) => b.id - a.id);
    const idsToDelete = sortedRowsToDelete.map((r) => r.id);

    // Detach remaining installments/children pointing to rows about to be deleted to satisfy self-referencing FKs
    await tx
      .update(transactions)
      .set({ installmentParentId: null })
      .where(
        and(
          eq(transactions.userId, userId),
          inArray(transactions.installmentParentId, idsToDelete),
          notInArray(transactions.id, idsToDelete),
        ),
      );

    await tx
      .update(transactions)
      .set({ parentTransactionId: null })
      .where(
        and(
          eq(transactions.userId, userId),
          inArray(transactions.parentTransactionId, idsToDelete),
          notInArray(transactions.id, idsToDelete),
        ),
      );

    // market_receipt_transactions has no ON DELETE CASCADE
    await tx.delete(marketReceiptTransactions).where(inArray(marketReceiptTransactions.transactionId, idsToDelete));

    for (const row of sortedRowsToDelete) {
      await applyBalanceDelta(tx, row.accountId, row.amount, row.type, row.status, row.parentTransactionId, true, userId);
      await tx.delete(transactions).where(and(eq(transactions.id, row.id), eq(transactions.userId, userId)));
    }

    return idsToDelete;
  });

  safeRevalidatePaths(["/", "/transactions", "/planning", "/credit-cards", "/accounts", "/market"]);
  return { deletedIds };
}

export async function createMarketReceiptForUser(
  userId: string,
  input: CreateMarketReceiptBody,
): Promise<MuseCreateMarketReceiptResult> {
  const { timestamp: receiptTimestamp, dateOnly } = parseReceiptDate(input.receipt.date);
  const itemsTotal = roundCurrency(input.receipt.items.reduce((acc, item) => acc + item.net_price, 0));
  const closingDay = await getClosingDay(userId);

  const existingTransactionIds = Array.from(
    new Set([...(input.transactionIds ?? []), ...(input.transactionId ? [input.transactionId] : [])]),
  );

  const result = await db.transaction(async (tx) => {
    // Mode 1: Link receipt to existing transaction(s)
    if (existingTransactionIds.length > 0) {
      const ownedTransactions = await tx
        .select({
          id: transactions.id,
          type: transactions.type,
        })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), inArray(transactions.id, existingTransactionIds)));

      const ownedIdSet = new Set(ownedTransactions.map((t) => t.id));
      const missingIds = existingTransactionIds.filter((id) => !ownedIdSet.has(id));
      if (missingIds.length > 0) {
        throw new MuseHttpError(404, `Transação(ões) não encontrada(s): ${missingIds.join(", ")}.`);
      }

      const invalidTypeIds = ownedTransactions
        .filter((t) => t.type !== "expense" && t.type !== "credit_card_expense")
        .map((t) => t.id);
      if (invalidTypeIds.length > 0) {
        throw new MuseHttpError(
          422,
          `Apenas despesas ('expense' ou 'credit_card_expense') podem ser vinculadas a um cupom de mercado. IDs inválidos: ${invalidTypeIds.join(", ")}.`,
        );
      }

      const [receipt] = await tx
        .insert(marketReceipts)
        .values({
          userId,
          storeName: input.receipt.storeName,
          date: receiptTimestamp,
          totalAmount: toMoneyString(itemsTotal),
        })
        .returning({ id: marketReceipts.id });

      await tx.insert(marketItems).values(
        input.receipt.items.map((item) => ({
          receiptId: receipt.id,
          description: item.description,
          quantity: item.quantity.toFixed(3),
          unitMeasure: item.unit_measure,
          category: item.category,
          unitPrice: toMoneyString(item.unit_price),
          originalPrice: toMoneyString(item.original_price),
          discountAmount: toMoneyString(item.discount_amount),
          netPrice: toMoneyString(item.net_price),
        })),
      );

      await tx.insert(marketReceiptTransactions).values(
        existingTransactionIds.map((transactionId) => ({
          receiptId: receipt.id,
          transactionId,
        })),
      );

      return {
        idempotentReplay: false,
        receiptId: receipt.id,
        storeName: input.receipt.storeName,
        date: dateOnly,
        totalAmount: itemsTotal,
        itemsCount: input.receipt.items.length,
        linkedTransactionIds: existingTransactionIds,
        createdTransactionId: null,
        createdTransactionIds: [],
      };
    }

    // Mode 2: Create a new transaction and link it to the receipt atomically
    if (input.transaction) {
      const txInput = input.transaction;
      const txAmount = txInput.amount !== undefined ? roundCurrency(txInput.amount) : itemsTotal;
      if (txAmount <= 0) {
        throw new MuseHttpError(422, "O valor da transação deve ser maior que zero.");
      }

      if (txInput.idempotencyKey) {
        const importHash = buildMuseImportHash(userId, txInput.idempotencyKey);
        const [existingTx] = await tx
          .select({ id: transactions.id })
          .from(transactions)
          .where(and(eq(transactions.userId, userId), eq(transactions.importHash, importHash)))
          .limit(1);

        if (existingTx) {
          const [existingLink] = await tx
            .select({ receiptId: marketReceiptTransactions.receiptId })
            .from(marketReceiptTransactions)
            .where(eq(marketReceiptTransactions.transactionId, existingTx.id))
            .limit(1);

          if (existingLink) {
            const [existingReceipt] = await tx
              .select()
              .from(marketReceipts)
              .where(and(eq(marketReceipts.id, existingLink.receiptId), eq(marketReceipts.userId, userId)))
              .limit(1);

            if (existingReceipt) {
              const [existingItems, allLinks] = await Promise.all([
                tx
                  .select({ id: marketItems.id })
                  .from(marketItems)
                  .where(eq(marketItems.receiptId, existingReceipt.id)),
                tx
                  .select({ transactionId: marketReceiptTransactions.transactionId })
                  .from(marketReceiptTransactions)
                  .where(eq(marketReceiptTransactions.receiptId, existingReceipt.id)),
              ]);

              const linkedIds = allLinks.map((l) => l.transactionId);
              return {
                idempotentReplay: true,
                receiptId: existingReceipt.id,
                storeName: existingReceipt.storeName,
                date: format(existingReceipt.date, "yyyy-MM-dd"),
                totalAmount: roundCurrency(Number(existingReceipt.totalAmount)),
                itemsCount: existingItems.length,
                linkedTransactionIds: linkedIds,
                createdTransactionId: existingTx.id,
                createdTransactionIds: linkedIds,
              };
            }
          }
        }
      }

      const txResult = await insertTransactionInTx(
        tx,
        userId,
        {
          type: txInput.type,
          description: txInput.description ?? input.receipt.storeName,
          amount: txAmount,
          accountId: txInput.accountId ?? null,
          destinationAccountId: null,
          creditCardId: txInput.creditCardId ?? null,
          categoryId: txInput.categoryId,
          subcategoryId: txInput.subcategoryId ?? null,
          launchDate: txInput.launchDate ?? dateOnly,
          dueDate: txInput.dueDate,
          invoiceMonth: txInput.invoiceMonth,
          status: txInput.status ?? (txInput.type === "credit_card_expense" ? "pending" : "paid"),
          observations: txInput.observations,
          installmentTotal: txInput.installmentTotal,
          currentInstallment: 1,
          isTotalAmount: txInput.isTotalAmount,
          idempotencyKey: txInput.idempotencyKey,
        },
        closingDay,
      );

      const [receipt] = await tx
        .insert(marketReceipts)
        .values({
          userId,
          storeName: input.receipt.storeName,
          date: receiptTimestamp,
          totalAmount: toMoneyString(itemsTotal),
        })
        .returning({ id: marketReceipts.id });

      await tx.insert(marketItems).values(
        input.receipt.items.map((item) => ({
          receiptId: receipt.id,
          description: item.description,
          quantity: item.quantity.toFixed(3),
          unitMeasure: item.unit_measure,
          category: item.category,
          unitPrice: toMoneyString(item.unit_price),
          originalPrice: toMoneyString(item.original_price),
          discountAmount: toMoneyString(item.discount_amount),
          netPrice: toMoneyString(item.net_price),
        })),
      );

      await tx.insert(marketReceiptTransactions).values(
        txResult.createdIds.map((transactionId) => ({
          receiptId: receipt.id,
          transactionId,
        })),
      );

      return {
        idempotentReplay: false,
        receiptId: receipt.id,
        storeName: input.receipt.storeName,
        date: dateOnly,
        totalAmount: itemsTotal,
        itemsCount: input.receipt.items.length,
        linkedTransactionIds: txResult.createdIds,
        createdTransactionId: txResult.transaction.id,
        createdTransactionIds: txResult.createdIds,
      };
    }

    // Mode 3: Explicitly allowed unlinked receipt
    const [receipt] = await tx
      .insert(marketReceipts)
      .values({
        userId,
        storeName: input.receipt.storeName,
        date: receiptTimestamp,
        totalAmount: toMoneyString(itemsTotal),
      })
      .returning({ id: marketReceipts.id });

    await tx.insert(marketItems).values(
      input.receipt.items.map((item) => ({
        receiptId: receipt.id,
        description: item.description,
        quantity: item.quantity.toFixed(3),
        unitMeasure: item.unit_measure,
        category: item.category,
        unitPrice: toMoneyString(item.unit_price),
        originalPrice: toMoneyString(item.original_price),
        discountAmount: toMoneyString(item.discount_amount),
        netPrice: toMoneyString(item.net_price),
      })),
    );

    return {
      idempotentReplay: false,
      receiptId: receipt.id,
      storeName: input.receipt.storeName,
      date: dateOnly,
      totalAmount: itemsTotal,
      itemsCount: input.receipt.items.length,
      linkedTransactionIds: [],
      createdTransactionId: null,
      createdTransactionIds: [],
    };
  });

  if (!result.idempotentReplay) {
    safeRevalidatePaths(["/market", "/transactions", "/", "/planning", "/credit-cards", "/accounts"]);
  }

  return result;
}

export async function listMarketReceiptsForUser(
  userId: string,
  filters: ListMarketReceiptsQuery,
): Promise<{
  receipts: MuseMarketReceiptDto[];
  summary: { receiptsCount: number; totalSpent: number };
}> {
  const conditions: SQL[] = [eq(marketReceipts.userId, userId)];

  if (filters.month) {
    const closingDay = await getClosingDay(userId);
    const { startDate, endDate } = getMarketCompetencyDateRange(filters.month, closingDay);
    conditions.push(gte(marketReceipts.date, startDate));
    conditions.push(lte(marketReceipts.date, endDate));
  }

  if (filters.from) {
    conditions.push(gte(marketReceipts.date, new Date(`${filters.from}T00:00:00.000Z`)));
  }

  if (filters.to) {
    conditions.push(lte(marketReceipts.date, new Date(`${filters.to}T23:59:59.999Z`)));
  }

  if (filters.storeName) {
    conditions.push(ilike(marketReceipts.storeName, `%${filters.storeName}%`));
  }

  const rows = await db
    .select()
    .from(marketReceipts)
    .where(and(...conditions))
    .orderBy(desc(marketReceipts.date))
    .limit(filters.limit);

  const receiptIds = rows.map((r) => r.id);
  const includeItems = filters.includeItems === "true";

  const [linkRows, itemRows] = await Promise.all([
    receiptIds.length > 0
      ? db
          .select({
            receiptId: marketReceiptTransactions.receiptId,
            transactionId: marketReceiptTransactions.transactionId,
          })
          .from(marketReceiptTransactions)
          .where(inArray(marketReceiptTransactions.receiptId, receiptIds))
      : Promise.resolve([]),
    includeItems && receiptIds.length > 0
      ? db.select().from(marketItems).where(inArray(marketItems.receiptId, receiptIds))
      : Promise.resolve([]),
  ]);

  const linksMap = new Map<string, number[]>();
  for (const link of linkRows) {
    const existing = linksMap.get(link.receiptId) ?? [];
    existing.push(link.transactionId);
    linksMap.set(link.receiptId, existing);
  }

  const itemsMap = new Map<string, MuseMarketItemDto[]>();
  if (includeItems) {
    for (const item of itemRows) {
      const existing = itemsMap.get(item.receiptId) ?? [];
      existing.push(mapMarketItemToDto(item));
      itemsMap.set(item.receiptId, existing);
    }
  }

  const mapped: MuseMarketReceiptDto[] = rows.map((row) => {
    const dto: MuseMarketReceiptDto = {
      id: row.id,
      storeName: row.storeName,
      date: format(row.date, "yyyy-MM-dd"),
      totalAmount: roundCurrency(Number(row.totalAmount)),
      linkedTransactionIds: linksMap.get(row.id) ?? [],
    };
    if (includeItems) {
      dto.items = itemsMap.get(row.id) ?? [];
    }
    return dto;
  });

  const totalSpent = roundCurrency(mapped.reduce((sum, r) => sum + r.totalAmount, 0));

  return {
    receipts: mapped,
    summary: {
      receiptsCount: mapped.length,
      totalSpent,
    },
  };
}

export async function getMarketReceiptByIdForUser(
  userId: string,
  receiptId: string,
): Promise<MuseMarketReceiptDetailDto> {
  const [receipt] = await db
    .select()
    .from(marketReceipts)
    .where(and(eq(marketReceipts.id, receiptId), eq(marketReceipts.userId, userId)))
    .limit(1);

  if (!receipt) {
    throw new MuseHttpError(404, `Cupom de mercado (ID ${receiptId}) não encontrado.`);
  }

  const [items, links] = await Promise.all([
    db.select().from(marketItems).where(eq(marketItems.receiptId, receipt.id)),
    db
      .select({ transactionId: marketReceiptTransactions.transactionId })
      .from(marketReceiptTransactions)
      .where(eq(marketReceiptTransactions.receiptId, receipt.id)),
  ]);

  const linkedIds = links.map((l) => l.transactionId);
  const linkedTxRows =
    linkedIds.length > 0
      ? await db
          .select({
            id: transactions.id,
            type: transactions.type,
            description: transactions.description,
            amount: transactions.amount,
            status: transactions.status,
            launchDate: transactions.launchDate,
            dueDate: transactions.dueDate,
            competencyMonth: transactions.competencyMonth,
            accountId: transactions.accountId,
            creditCardId: transactions.creditCardId,
          })
          .from(transactions)
          .where(and(eq(transactions.userId, userId), inArray(transactions.id, linkedIds)))
      : [];

  return {
    id: receipt.id,
    storeName: receipt.storeName,
    date: format(receipt.date, "yyyy-MM-dd"),
    totalAmount: roundCurrency(Number(receipt.totalAmount)),
    items: items.map(mapMarketItemToDto),
    linkedTransactions: linkedTxRows.map((t) => ({
      id: t.id,
      type: t.type,
      description: t.description,
      amount: roundCurrency(Number(t.amount)),
      status: t.status,
      launchDate: t.launchDate,
      dueDate: t.dueDate,
      competencyMonth: t.competencyMonth,
      accountId: t.accountId,
      creditCardId: t.creditCardId,
    })),
  };
}

export async function deleteMarketReceiptForUser(
  userId: string,
  receiptId: string,
): Promise<{ deletedReceiptId: string; unlinkedTransactionIds: number[] }> {
  const result = await db.transaction(async (tx) => {
    const [receipt] = await tx
      .select({ id: marketReceipts.id })
      .from(marketReceipts)
      .where(and(eq(marketReceipts.id, receiptId), eq(marketReceipts.userId, userId)))
      .limit(1);

    if (!receipt) {
      throw new MuseHttpError(404, `Cupom de mercado (ID ${receiptId}) não encontrado.`);
    }

    const links = await tx
      .select({ transactionId: marketReceiptTransactions.transactionId })
      .from(marketReceiptTransactions)
      .where(eq(marketReceiptTransactions.receiptId, receipt.id));

    const unlinkedTransactionIds = links.map((l) => l.transactionId);

    // market_receipt_transactions and market_items have no ON DELETE CASCADE
    await tx.delete(marketReceiptTransactions).where(eq(marketReceiptTransactions.receiptId, receipt.id));
    await tx.delete(marketItems).where(eq(marketItems.receiptId, receipt.id));
    await tx.delete(marketReceipts).where(and(eq(marketReceipts.id, receipt.id), eq(marketReceipts.userId, userId)));

    return { deletedReceiptId: receipt.id, unlinkedTransactionIds };
  });

  safeRevalidatePaths(["/market", "/transactions"]);
  return result;
}
