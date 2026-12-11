"use server";

import { auth } from "@/auth";
import { db } from "@/db";
import {
  accounts,
  budgets,
  categories,
  creditCards,
  fixedTransactionOverrides,
  fixedTransactions,
  marketReceiptTransactions,
  openFinanceAccountLinks,
  openFinanceConnections,
  openFinanceStagedTransactions,
  settings,
  subcategories,
  transactions,
} from "@/db/schema";
import { applyBalanceDelta } from "@/lib/balance-utils";
import { calculateCreditCardDueDate, getCompetencyMonth } from "@/lib/competency-utils";
import {
  findPossibleDuplicate,
  type ExistingManualTransactionCandidate,
  type PossibleDuplicateMatch,
} from "@/lib/open-finance/duplicate-detector";
import {
  classifyPluggyTransaction,
  extractCreditCardSettings,
  normalizeDateOnly,
  type MappedPluggyTransaction,
} from "@/lib/open-finance/mapper";
import {
  getPluggyClient,
  getPluggyEnvDiagnostics,
  isPluggyConfigured,
  shouldIncludePluggySandbox,
  type PluggyEnvDiagnostics,
} from "@/lib/open-finance/pluggy-client";
import {
  recalculatePendingStagedDatesForLink,
  registerPluggyConnection,
  syncPluggyConnection,
  type SyncConnectionResult,
} from "@/lib/open-finance/sync-service";
import { addDays, endOfMonth, format, parseISO, subDays } from "date-fns";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, like, lt, lte, ne, not, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export interface OpenFinanceAccountLinkView {
  id: string;
  connectionId: string;
  externalAccountId: string;
  externalAccountName: string;
  externalAccountType: string;
  externalAccountSubtype: string | null;
  externalAccountNumber: string | null;
  currencyCode: string;
  lastKnownBalance: string | null;
  localAccountId: number | null;
  localCreditCardId: number | null;
  syncEnabled: boolean;
  syncBalance: boolean;
  lastSyncedAt: string | null;
}

export interface OpenFinanceConnectionView {
  id: string;
  provider: string;
  externalItemId: string;
  connectorId: number | null;
  institutionName: string;
  institutionImageUrl: string | null;
  institutionPrimaryColor: string | null;
  status: string;
  executionStatus: string | null;
  lastErrorMessage: string | null;
  consentExpiresAt: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  accountLinks: OpenFinanceAccountLinkView[];
}

export interface LocalAccountOption {
  id: number;
  name: string;
  type: string;
  currentBalance: string;
  targetAmount: string | null;
}

export interface LocalCreditCardOption {
  id: number;
  name: string;
  creditLimit: string;
  closingDay: number;
  dueDay: number;
}

export interface UserCategoryItem {
  id: number;
  name: string;
  type: string;
  icon: string;
}

export interface UserSubcategoryItem {
  id: number;
  categoryId: number;
  name: string;
}

export interface StagedTransactionView {
  id: string;
  connectionId: string;
  accountLinkId: string;
  externalTransactionId: string;
  importHash: string;
  rawDescription: string;
  editedDescription: string;
  type: "income" | "expense" | "credit_card_expense";
  amount: string;
  launchDate: string;
  dueDate: string;
  competencyMonth: string;
  invoiceMonth: string | null;
  txStatus: "paid" | "pending";
  pluggyCategory: string | null;
  suggestedCategoryId: number | null;
  suggestedSubcategoryId: number | null;
  installmentCurrent: number | null;
  installmentTotal: number | null;
  reviewStatus: "pending" | "approved" | "ignored";
  approvedTransactionId: number | null;
  institutionName: string;
  externalAccountName: string;
  externalAccountType: string;
  localAccountId: number | null;
  localCreditCardId: number | null;
  localTargetName: string | null;
  possibleDuplicate: PossibleDuplicateMatch | null;
}

export interface RollbackCandidateView {
  kind: "credit_card" | "account";
  id: number;
  name: string;
  pluggyTxCount: number;
  manualTxCount: number;
  fixedTxCount: number;
  canSafelyDelete: boolean;
  isLinkedToOpenFinance: boolean;
}

export interface ImportedPluggyTransactionView {
  id: number;
  type: string;
  amount: string;
  description: string;
  launchDate: string;
  dueDate: string;
  competencyMonth: string;
  invoiceMonth: string | null;
  status: string;
  installmentCurrent: number | null;
  installmentTotal: number | null;
  observations: string | null;
  accountName: string | null;
  creditCardName: string | null;
  categoryName: string;
  importHash: string | null;
}

export interface OpenFinanceOverviewData {
  loadError: string | null;
  diagnostics: PluggyEnvDiagnostics;
  tablesReady: boolean;
  missingTables: string[];
  isConfigured: boolean;
  includeSandbox: boolean;
  connections: OpenFinanceConnectionView[];
  localAccounts: LocalAccountOption[];
  localCreditCards: LocalCreditCardOption[];
  userCategories: UserCategoryItem[];
  userSubcategories: UserSubcategoryItem[];
  stagedTransactions: StagedTransactionView[];
  stagedCounts: {
    pending: number;
    approved: number;
    ignored: number;
  };
  rollbackCandidates: RollbackCandidateView[];
  autoCreatedOpenFinanceCategoriesCount: number;
  importedTransactions: ImportedPluggyTransactionView[];
  totalImportedTransactions: number;
}

export interface LinkedTargetSummary {
  linkIds: string[];
  connectionIds: string[];
  institutionNames: string[];
  externalAccountNames: string[];
  pendingCount: number;
}

export interface OpenFinanceLinksSummary {
  isConfigured: boolean;
  tablesReady: boolean;
  byAccountId: Record<number, LinkedTargetSummary>;
  byCreditCardId: Record<number, LinkedTargetSummary>;
}

export interface ScopedOpenFinanceReviewData {
  targetKind: "account" | "credit_card";
  targetId: number;
  targetName: string;
  isConfigured: boolean;
  tablesReady: boolean;
  links: Array<{
    id: string;
    connectionId: string;
    institutionName: string;
    externalAccountName: string;
    externalAccountType: string;
    lastSyncedAt: string | null;
  }>;
  userCategories: UserCategoryItem[];
  userSubcategories: UserSubcategoryItem[];
  stagedTransactions: StagedTransactionView[];
  stagedCounts: {
    pending: number;
    approved: number;
    ignored: number;
  };
}

export interface PluggyConnectorSample {
  id: number;
  name: string;
  isOpenFinance: boolean;
  isSandbox: boolean;
  healthStatus: string;
}

export type PluggyApiTestResult =
  | {
      success: true;
      latencyMs: number;
      connectTokenOk: true;
      totalConnectors: number;
      openFinanceConnectors: number;
      sandboxConnectors: number;
      sampleConnectors: PluggyConnectorSample[];
    }
  | {
      success: false;
      latencyMs: number;
      error: string;
    };

export interface LivePluggyReservedBalance {
  name: string;
  amount: number;
  currencyCode: string;
}

export interface LivePluggyAccountPreview {
  id: string;
  name: string;
  marketingName: string | null;
  type: string;
  subtype: string;
  number: string;
  balance: number;
  currencyCode: string;
  creditLimit: number | null;
  availableCreditLimit: number | null;
  balanceCloseDate: string | null;
  balanceDueDate: string | null;
  overdraftUsedLimit: number | null;
  reservedBalances: LivePluggyReservedBalance[];
}

export interface LivePluggyBillPreview {
  accountId: string;
  accountName: string;
  id: string;
  dueDate: string;
  billClosingDate: string | null;
  totalAmount: number;
  minimumPaymentAmount: number | null;
  paymentsCount: number;
}

export interface LivePluggyLoanItem {
  id: string;
  productName: string;
  type: string | null;
  contractAmount: number | null;
  outstandingBalance: number | null;
  totalInstallments: number | null;
  paidInstallments: number | null;
}

export interface LivePluggyInvestmentItem {
  id: string;
  name: string;
  type: string;
  subtype: string | null;
  balance: number;
  amountProfit: number | null;
}

export interface LivePluggyTransactionPreview {
  externalId: string;
  accountName: string;
  date: string;
  description: string;
  rawType: string;
  rawAmount: number;
  pluggyCategory: string | null;
  status: string;
  installments: string | null;
  mappedAction: "already_imported" | "will_import" | "will_skip";
  skipReason?: string;
  mappedType?: string;
  mappedCategoryName?: string;
  mappedCompetencyMonth?: string;
  mappedInvoiceMonth?: string | null;
}

export interface LivePluggyInspectionData {
  inspectedAt: string;
  daysBack: number;
  item: {
    id: string;
    status: string;
    executionStatus: string;
    connectorName: string;
    connectorId: number;
    isOpenFinance: boolean;
    isSandbox: boolean;
    healthStatus: string;
    consentExpiresAt: string | null;
    lastUpdatedAt: string | null;
    nextAutoSyncAt: string | null;
    errorMessage: string | null;
    hasResourcesPendingAuthorization: boolean | null;
  };
  accounts: LivePluggyAccountPreview[];
  bills: {
    items: LivePluggyBillPreview[];
    errors: string[];
  };
  loans: {
    available: boolean;
    error?: string;
    items: LivePluggyLoanItem[];
  };
  investments: {
    available: boolean;
    error?: string;
    items: LivePluggyInvestmentItem[];
  };
  transactionsPreview: LivePluggyTransactionPreview[];
}

const REQUIRED_OPEN_FINANCE_TABLES = [
  "open_finance_connections",
  "open_finance_account_links",
  "open_finance_staged_transactions",
] as const;

const connectItemSchema = z.object({
  itemId: z.string().trim().min(1, "Informe o Item ID da conexão Pluggy."),
  syncImmediately: z.boolean().optional().default(true),
});

const connectionIdSchema = z.string().uuid("ID de conexão inválido.");

const updateMappingSchema = z.object({
  linkId: z.string().uuid("ID do vínculo inválido."),
  localAccountId: z.number().int().positive().nullable(),
  localCreditCardId: z.number().int().positive().nullable(),
  syncEnabled: z.boolean(),
  syncBalance: z.boolean(),
});

const rollbackSchema = z.object({
  deletePluggyTransactions: z.boolean(),
  deleteAccountIds: z.array(z.number().int().positive()),
  deleteCreditCardIds: z.array(z.number().int().positive()),
  deleteEmptyOpenFinanceCategories: z.boolean().optional().default(true),
});

function buildPluggyTransactionFilter() {
  return or(
    like(transactions.importHash, "pluggy:%"),
    like(transactions.observations, "Importado via Open Finance (Pluggy)%"),
  )!;
}

function buildNonPluggyTransactionFilter() {
  return and(
    or(isNull(transactions.importHash), not(like(transactions.importHash, "pluggy:%"))),
    or(isNull(transactions.observations), not(like(transactions.observations, "Importado via Open Finance (Pluggy)%"))),
  )!;
}

function isLikelyAutoCreatedPluggyName(name: string, connectionNames: readonly string[]): boolean {
  const normalized = name.trim().toLowerCase();
  if (normalized.startsWith("meupluggy -") || normalized.startsWith("pluggy -")) {
    return true;
  }
  for (const connName of connectionNames) {
    const prefix = `${connName.trim().toLowerCase()} -`;
    if (prefix.length > 2 && normalized.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

const updateStagedDraftSchema = z.object({
  id: z.string().uuid("ID do lançamento em revisão inválido."),
  editedDescription: z.string().trim().min(1, "Descrição não pode ficar vazia.").max(255).optional(),
  suggestedCategoryId: z.number().int().positive().nullable().optional(),
  suggestedSubcategoryId: z.number().int().positive().nullable().optional(),
  type: z.enum(["income", "expense", "credit_card_expense"]).optional(),
  invoiceMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Fatura inválida")
    .nullable()
    .optional(),
  txStatus: z.enum(["paid", "pending"]).optional(),
});

const approveStagedItemSchema = z.object({
  id: z.string().uuid(),
  description: z.string().trim().min(1, "Descrição é obrigatória.").max(255),
  categoryId: z.number().int().positive("Selecione uma categoria antes de aprovar."),
  subcategoryId: z.number().int().positive().nullable(),
  type: z.enum(["income", "expense", "credit_card_expense"]),
  invoiceMonth: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Fatura inválida")
    .nullable(),
  txStatus: z.enum(["paid", "pending"]),
});

const approveStagedListSchema = z.array(approveStagedItemSchema).min(1, "Selecione ao menos um item para aprovar.");

const stagedIdsSchema = z.array(z.string().uuid()).min(1, "Selecione ao menos um item.");

const ignoreBeforeSchema = z.object({
  cutoffDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data de corte inválida (AAAA-MM-DD)."),
  connectionId: z.string().uuid().optional(),
});

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === "object" && err !== null) {
    const record = err as Record<string, unknown>;
    const message = typeof record.message === "string" ? record.message : null;
    const codeDescription = typeof record.codeDescription === "string" ? record.codeDescription : null;
    if (message && codeDescription) {
      return `${codeDescription}: ${message}`;
    }
    if (message) {
      return message;
    }
  }
  return fallback;
}

function toIsoStringSafe(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function revalidateFinancePaths() {
  revalidatePath("/import");
  revalidatePath("/open-finance");
  revalidatePath("/accounts");
  revalidatePath("/credit-cards");
  revalidatePath("/categories");
  revalidatePath("/transactions");
  revalidatePath("/planning");
  revalidatePath("/");
}

async function checkOpenFinanceTables(): Promise<{
  tablesReady: boolean;
  missingTables: string[];
  existingTables: Set<string>;
  error?: string;
}> {
  try {
    const rows = await db.execute<{ tablename: string }>(sql`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename IN (
          'open_finance_connections',
          'open_finance_account_links',
          'open_finance_staged_transactions'
        )
    `);

    const existingTables = new Set(Array.from(rows).map((r) => r.tablename));
    const missingTables = REQUIRED_OPEN_FINANCE_TABLES.filter((tbl) => !existingTables.has(tbl));
    return {
      tablesReady: missingTables.length === 0,
      missingTables,
      existingTables,
    };
  } catch (error) {
    console.error("Error checking Open Finance tables:", error);
    return {
      tablesReady: false,
      missingTables: [...REQUIRED_OPEN_FINANCE_TABLES],
      existingTables: new Set<string>(),
      error: extractErrorMessage(error, "Falha ao verificar tabelas do Open Finance no banco."),
    };
  }
}

const scopedTargetSchema = z.object({
  kind: z.enum(["account", "credit_card"]),
  id: z.number().int().positive(),
});

const syncScopedTargetSchema = z.object({
  kind: z.enum(["account", "credit_card"]),
  id: z.number().int().positive(),
  daysBack: z.number().int().min(1).max(365).optional(),
});

async function buildStagedTransactionViews(params: {
  userId: string;
  stagedRows: Array<typeof openFinanceStagedTransactions.$inferSelect>;
  institutionByConnectionId: Map<string, string>;
  linkById: Map<
    string,
    {
      localAccountId: number | null;
      localCreditCardId: number | null;
      externalAccountName: string;
      externalAccountType: string;
    }
  >;
  localAccountNameById: Map<number, string>;
  localCardNameById: Map<number, string>;
}): Promise<StagedTransactionView[]> {
  const { userId, stagedRows, institutionByConnectionId, linkById, localAccountNameById, localCardNameById } = params;

  const pendingRows = stagedRows.filter((row) => row.reviewStatus === "pending");
  let manualCandidates: ExistingManualTransactionCandidate[] = [];

  if (pendingRows.length > 0) {
    let minDateStr = pendingRows[0].launchDate;
    let maxDateStr = pendingRows[0].launchDate;
    for (const row of pendingRows) {
      if (row.launchDate < minDateStr) minDateStr = row.launchDate;
      if (row.launchDate > maxDateStr) maxDateStr = row.launchDate;
    }
    const minWindowDate = format(subDays(parseISO(minDateStr), 5), "yyyy-MM-dd");
    const maxWindowDate = format(addDays(parseISO(maxDateStr), 5), "yyyy-MM-dd");

    manualCandidates = await db
      .select({
        id: transactions.id,
        type: transactions.type,
        amount: transactions.amount,
        description: transactions.description,
        launchDate: transactions.launchDate,
        dueDate: transactions.dueDate,
        accountId: transactions.accountId,
        creditCardId: transactions.creditCardId,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          ne(transactions.status, "ignored"),
          buildNonPluggyTransactionFilter(),
          gte(transactions.launchDate, minWindowDate),
          lte(transactions.launchDate, maxWindowDate),
        ),
      );
  }

  return stagedRows.map((row) => {
    const link = linkById.get(row.accountLinkId);
    const localAccountId = link?.localAccountId ?? null;
    const localCreditCardId = link?.localCreditCardId ?? null;
    const localTargetName =
      localCreditCardId !== null
        ? (localCardNameById.get(localCreditCardId) ?? null)
        : localAccountId !== null
          ? (localAccountNameById.get(localAccountId) ?? null)
          : null;

    const possibleDuplicate =
      row.reviewStatus === "pending"
        ? findPossibleDuplicate(
            {
              type: row.type,
              amount: row.amount,
              launchDate: row.launchDate,
              dueDate: row.dueDate,
              localAccountId,
              localCreditCardId,
            },
            manualCandidates,
          )
        : null;

    const normalizedType: "income" | "expense" | "credit_card_expense" =
      row.type === "income" || row.type === "credit_card_expense" ? row.type : "expense";
    const normalizedTxStatus: "paid" | "pending" = row.txStatus === "pending" ? "pending" : "paid";
    const normalizedReviewStatus: "pending" | "approved" | "ignored" =
      row.reviewStatus === "approved" || row.reviewStatus === "ignored" ? row.reviewStatus : "pending";

    return {
      id: row.id,
      connectionId: row.connectionId,
      accountLinkId: row.accountLinkId,
      externalTransactionId: row.externalTransactionId,
      importHash: row.importHash,
      rawDescription: row.rawDescription,
      editedDescription: row.editedDescription,
      type: normalizedType,
      amount: row.amount,
      launchDate: row.launchDate,
      dueDate: row.dueDate,
      competencyMonth: row.competencyMonth,
      invoiceMonth: row.invoiceMonth,
      txStatus: normalizedTxStatus,
      pluggyCategory: row.pluggyCategory,
      suggestedCategoryId: row.suggestedCategoryId,
      suggestedSubcategoryId: row.suggestedSubcategoryId,
      installmentCurrent: row.installmentCurrent,
      installmentTotal: row.installmentTotal,
      reviewStatus: normalizedReviewStatus,
      approvedTransactionId: row.approvedTransactionId,
      institutionName: institutionByConnectionId.get(row.connectionId) ?? "Instituição",
      externalAccountName: link?.externalAccountName ?? "Conta externa",
      externalAccountType: link?.externalAccountType ?? "BANK",
      localAccountId,
      localCreditCardId,
      localTargetName,
      possibleDuplicate,
    };
  });
}

export async function getOpenFinanceOverview(): Promise<OpenFinanceOverviewData> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new Error("Unauthorized");
  }

  const diagnostics = getPluggyEnvDiagnostics();
  const errors: string[] = [];

  const tableCheck = await checkOpenFinanceTables();
  if (tableCheck.error) {
    errors.push(tableCheck.error);
  }
  const { tablesReady, missingTables, existingTables } = tableCheck;
  const hasCoreOpenFinanceTables =
    existingTables.has("open_finance_connections") && existingTables.has("open_finance_account_links");
  const hasStagingTable = existingTables.has("open_finance_staged_transactions");

  let connections: OpenFinanceConnectionView[] = [];
  if (hasCoreOpenFinanceTables) {
    try {
      const rawConnections = await db.query.openFinanceConnections.findMany({
        where: eq(openFinanceConnections.userId, userId),
        with: {
          accountLinks: {
            orderBy: [
              asc(openFinanceAccountLinks.externalAccountType),
              asc(openFinanceAccountLinks.externalAccountName),
            ],
          },
        },
        orderBy: [desc(openFinanceConnections.createdAt)],
      });

      connections = rawConnections.map((conn) => ({
        id: conn.id,
        provider: conn.provider,
        externalItemId: conn.externalItemId,
        connectorId: conn.connectorId,
        institutionName: conn.institutionName,
        institutionImageUrl: conn.institutionImageUrl,
        institutionPrimaryColor: conn.institutionPrimaryColor,
        status: conn.status,
        executionStatus: conn.executionStatus,
        lastErrorMessage: conn.lastErrorMessage,
        consentExpiresAt: conn.consentExpiresAt ? conn.consentExpiresAt.toISOString() : null,
        lastSyncedAt: conn.lastSyncedAt ? conn.lastSyncedAt.toISOString() : null,
        createdAt: conn.createdAt.toISOString(),
        accountLinks: conn.accountLinks.map((link) => ({
          id: link.id,
          connectionId: link.connectionId,
          externalAccountId: link.externalAccountId,
          externalAccountName: link.externalAccountName,
          externalAccountType: link.externalAccountType,
          externalAccountSubtype: link.externalAccountSubtype,
          externalAccountNumber: link.externalAccountNumber,
          currencyCode: link.currencyCode,
          lastKnownBalance: link.lastKnownBalance,
          localAccountId: link.localAccountId,
          localCreditCardId: link.localCreditCardId,
          syncEnabled: link.syncEnabled,
          syncBalance: link.syncBalance,
          lastSyncedAt: link.lastSyncedAt ? link.lastSyncedAt.toISOString() : null,
        })),
      }));
    } catch (error) {
      console.error("Error loading Open Finance connections:", error);
      errors.push(`Conexões: ${extractErrorMessage(error, "erro ao carregar")}`);
    }
  }

  let localAccounts: LocalAccountOption[] = [];
  try {
    localAccounts = await db
      .select({
        id: accounts.id,
        name: accounts.name,
        type: accounts.type,
        currentBalance: accounts.currentBalance,
        targetAmount: accounts.targetAmount,
      })
      .from(accounts)
      .where(eq(accounts.userId, userId))
      .orderBy(asc(accounts.name));
  } catch (error) {
    console.error("Error loading local accounts:", error);
    errors.push(`Contas locais: ${extractErrorMessage(error, "erro ao carregar")}`);
  }

  let localCreditCards: LocalCreditCardOption[] = [];
  try {
    localCreditCards = await db
      .select({
        id: creditCards.id,
        name: creditCards.name,
        creditLimit: creditCards.creditLimit,
        closingDay: creditCards.closingDay,
        dueDay: creditCards.dueDay,
      })
      .from(creditCards)
      .where(eq(creditCards.userId, userId))
      .orderBy(asc(creditCards.name));
  } catch (error) {
    console.error("Error loading local credit cards:", error);
    errors.push(`Cartões locais: ${extractErrorMessage(error, "erro ao carregar")}`);
  }

  let userCategories: UserCategoryItem[] = [];
  let userSubcategories: UserSubcategoryItem[] = [];
  try {
    [userCategories, userSubcategories] = await Promise.all([
      db
        .select({
          id: categories.id,
          name: categories.name,
          type: categories.type,
          icon: categories.icon,
        })
        .from(categories)
        .where(eq(categories.userId, userId))
        .orderBy(asc(categories.name)),
      db
        .select({
          id: subcategories.id,
          categoryId: subcategories.categoryId,
          name: subcategories.name,
        })
        .from(subcategories)
        .where(eq(subcategories.userId, userId))
        .orderBy(asc(subcategories.name)),
    ]);
  } catch (error) {
    console.error("Error loading categories:", error);
    errors.push(`Categorias: ${extractErrorMessage(error, "erro ao carregar")}`);
  }

  let importedTransactions: ImportedPluggyTransactionView[] = [];
  let totalImportedTransactions = 0;
  try {
    const [importedRows, importedCountResult] = await Promise.all([
      db
        .select({
          id: transactions.id,
          type: transactions.type,
          amount: transactions.amount,
          description: transactions.description,
          launchDate: transactions.launchDate,
          dueDate: transactions.dueDate,
          competencyMonth: transactions.competencyMonth,
          invoiceMonth: transactions.invoiceMonth,
          status: transactions.status,
          installmentCurrent: transactions.installmentCurrent,
          installmentTotal: transactions.installmentTotal,
          observations: transactions.observations,
          importHash: transactions.importHash,
          accountName: accounts.name,
          creditCardName: creditCards.name,
          categoryName: categories.name,
        })
        .from(transactions)
        .leftJoin(accounts, eq(transactions.accountId, accounts.id))
        .leftJoin(creditCards, eq(transactions.creditCardId, creditCards.id))
        .leftJoin(categories, eq(transactions.categoryId, categories.id))
        .where(and(eq(transactions.userId, userId), buildPluggyTransactionFilter()))
        .orderBy(desc(transactions.launchDate), desc(transactions.id))
        .limit(200),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), buildPluggyTransactionFilter())),
    ]);

    importedTransactions = importedRows.map((row) => ({
      id: row.id,
      type: row.type,
      amount: row.amount,
      description: row.description,
      launchDate: row.launchDate,
      dueDate: row.dueDate,
      competencyMonth: row.competencyMonth,
      invoiceMonth: row.invoiceMonth,
      status: row.status,
      installmentCurrent: row.installmentCurrent,
      installmentTotal: row.installmentTotal,
      observations: row.observations,
      accountName: row.accountName ?? null,
      creditCardName: row.creditCardName ?? null,
      categoryName: row.categoryName ?? "Sem categoria",
      importHash: row.importHash,
    }));
    totalImportedTransactions = importedCountResult[0]?.count ?? 0;
  } catch (error) {
    console.error("Error loading imported Pluggy transactions:", error);
    errors.push(`Transações importadas: ${extractErrorMessage(error, "erro ao carregar")}`);
  }

  // Carrega fila de revisão (staging) e detecta possíveis duplicatas contra lançamentos manuais
  const stagedCounts = { pending: 0, approved: 0, ignored: 0 };
  let stagedTransactions: StagedTransactionView[] = [];
  if (hasStagingTable && hasCoreOpenFinanceTables) {
    try {
      const [stagedRows, countRows] = await Promise.all([
        db
          .select()
          .from(openFinanceStagedTransactions)
          .where(eq(openFinanceStagedTransactions.userId, userId))
          .orderBy(desc(openFinanceStagedTransactions.launchDate), desc(openFinanceStagedTransactions.createdAt))
          .limit(300),
        db
          .select({
            reviewStatus: openFinanceStagedTransactions.reviewStatus,
            count: sql<number>`count(*)::int`,
          })
          .from(openFinanceStagedTransactions)
          .where(eq(openFinanceStagedTransactions.userId, userId))
          .groupBy(openFinanceStagedTransactions.reviewStatus),
      ]);

      for (const c of countRows) {
        if (c.reviewStatus === "pending") stagedCounts.pending = c.count;
        else if (c.reviewStatus === "approved") stagedCounts.approved = c.count;
        else if (c.reviewStatus === "ignored") stagedCounts.ignored = c.count;
      }

      const institutionByConnectionId = new Map(connections.map((c) => [c.id, c.institutionName]));
      const linkById = new Map<string, OpenFinanceAccountLinkView>();
      for (const conn of connections) {
        for (const link of conn.accountLinks) {
          linkById.set(link.id, link);
        }
      }
      const localAccountNameById = new Map(localAccounts.map((a) => [a.id, a.name]));
      const localCardNameById = new Map(localCreditCards.map((c) => [c.id, c.name]));

      stagedTransactions = await buildStagedTransactionViews({
        userId,
        stagedRows,
        institutionByConnectionId,
        linkById,
        localAccountNameById,
        localCardNameById,
      });
    } catch (error) {
      console.error("Error loading Open Finance staged transactions:", error);
      errors.push(`Fila de revisão: ${extractErrorMessage(error, "erro ao carregar")}`);
    }
  }

  // Identifica contas e cartões locais elegíveis para rollback (vinculados ao Open Finance ou que receberam tx Pluggy)
  let rollbackCandidates: RollbackCandidateView[] = [];
  try {
    const linkedAccountIds = new Set<number>();
    const linkedCardIds = new Set<number>();
    for (const conn of connections) {
      for (const link of conn.accountLinks) {
        if (link.localAccountId !== null) linkedAccountIds.add(link.localAccountId);
        if (link.localCreditCardId !== null) linkedCardIds.add(link.localCreditCardId);
      }
    }

    const connectionNames = connections.map((c) => c.institutionName);

    const [txStatsByAccount, txStatsByCard, fixedAll, overrideAll] = await Promise.all([
      db
        .select({
          accountId: transactions.accountId,
          pluggyCount: sql<number>`count(*) filter (where ${transactions.importHash} like 'pluggy:%' or ${transactions.observations} like 'Importado via Open Finance (Pluggy)%')::int`,
          manualCount: sql<number>`count(*) filter (where (${transactions.importHash} is null or ${transactions.importHash} not like 'pluggy:%') and (${transactions.observations} is null or ${transactions.observations} not like 'Importado via Open Finance (Pluggy)%'))::int`,
        })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), sql`${transactions.accountId} is not null`))
        .groupBy(transactions.accountId),
      db
        .select({
          creditCardId: transactions.creditCardId,
          pluggyCount: sql<number>`count(*) filter (where ${transactions.importHash} like 'pluggy:%' or ${transactions.observations} like 'Importado via Open Finance (Pluggy)%')::int`,
          manualCount: sql<number>`count(*) filter (where (${transactions.importHash} is null or ${transactions.importHash} not like 'pluggy:%') and (${transactions.observations} is null or ${transactions.observations} not like 'Importado via Open Finance (Pluggy)%'))::int`,
        })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), sql`${transactions.creditCardId} is not null`))
        .groupBy(transactions.creditCardId),
      db
        .select({
          accountId: fixedTransactions.accountId,
          destinationAccountId: fixedTransactions.destinationAccountId,
          creditCardId: fixedTransactions.creditCardId,
        })
        .from(fixedTransactions)
        .where(eq(fixedTransactions.userId, userId)),
      db
        .select({
          accountId: fixedTransactionOverrides.accountId,
          destinationAccountId: fixedTransactionOverrides.destinationAccountId,
          creditCardId: fixedTransactionOverrides.creditCardId,
        })
        .from(fixedTransactionOverrides)
        .where(eq(fixedTransactionOverrides.userId, userId)),
    ]);

    const accStatsMap = new Map<number, { pluggy: number; manual: number }>();
    for (const r of txStatsByAccount) {
      if (r.accountId !== null) {
        accStatsMap.set(r.accountId, { pluggy: r.pluggyCount, manual: r.manualCount });
      }
    }
    const cardStatsMap = new Map<number, { pluggy: number; manual: number }>();
    for (const r of txStatsByCard) {
      if (r.creditCardId !== null) {
        cardStatsMap.set(r.creditCardId, { pluggy: r.pluggyCount, manual: r.manualCount });
      }
    }

    const fixedCountByAccount = new Map<number, number>();
    const fixedCountByCard = new Map<number, number>();
    for (const f of [...fixedAll, ...overrideAll]) {
      if (f.accountId !== null) {
        fixedCountByAccount.set(f.accountId, (fixedCountByAccount.get(f.accountId) ?? 0) + 1);
      }
      if (f.destinationAccountId !== null) {
        fixedCountByAccount.set(f.destinationAccountId, (fixedCountByAccount.get(f.destinationAccountId) ?? 0) + 1);
      }
      if (f.creditCardId !== null) {
        fixedCountByCard.set(f.creditCardId, (fixedCountByCard.get(f.creditCardId) ?? 0) + 1);
      }
    }

    const candidates: RollbackCandidateView[] = [];
    for (const card of localCreditCards) {
      const stats = cardStatsMap.get(card.id) ?? { pluggy: 0, manual: 0 };
      const isLinked = linkedCardIds.has(card.id);
      const fixedTxCount = fixedCountByCard.get(card.id) ?? 0;
      const matchesAutoName =
        stats.manual === 0 && fixedTxCount === 0 && isLikelyAutoCreatedPluggyName(card.name, connectionNames);

      if (!isLinked && stats.pluggy === 0 && !matchesAutoName) continue;

      candidates.push({
        kind: "credit_card",
        id: card.id,
        name: card.name,
        pluggyTxCount: stats.pluggy,
        manualTxCount: stats.manual,
        fixedTxCount,
        canSafelyDelete: stats.manual === 0 && fixedTxCount === 0,
        isLinkedToOpenFinance: isLinked,
      });
    }

    for (const acc of localAccounts) {
      const stats = accStatsMap.get(acc.id) ?? { pluggy: 0, manual: 0 };
      const isLinked = linkedAccountIds.has(acc.id);
      const fixedTxCount = fixedCountByAccount.get(acc.id) ?? 0;
      const matchesAutoName =
        stats.manual === 0 && fixedTxCount === 0 && isLikelyAutoCreatedPluggyName(acc.name, connectionNames);

      if (!isLinked && stats.pluggy === 0 && !matchesAutoName) continue;

      candidates.push({
        kind: "account",
        id: acc.id,
        name: acc.name,
        pluggyTxCount: stats.pluggy,
        manualTxCount: stats.manual,
        fixedTxCount,
        canSafelyDelete: stats.manual === 0 && fixedTxCount === 0,
        isLinkedToOpenFinance: isLinked,
      });
    }

    rollbackCandidates = candidates;
  } catch (error) {
    console.error("Error computing rollback candidates:", error);
  }

  const autoCreatedOpenFinanceCategoriesCount = userCategories.filter(
    (c) => c.name.trim().toLowerCase() === "open finance",
  ).length;

  return {
    loadError: errors.length > 0 ? errors.join(" | ") : null,
    diagnostics,
    tablesReady,
    missingTables,
    isConfigured: isPluggyConfigured(),
    includeSandbox: shouldIncludePluggySandbox(),
    connections,
    localAccounts,
    localCreditCards,
    userCategories,
    userSubcategories,
    stagedTransactions,
    stagedCounts,
    rollbackCandidates,
    autoCreatedOpenFinanceCategoriesCount,
    importedTransactions,
    totalImportedTransactions,
  };
}

export async function ensureOpenFinanceTables(): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Não autorizado." };
    }

    await db.transaction(async (tx) => {
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "open_finance_connections" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "provider" varchar(50) DEFAULT 'pluggy' NOT NULL,
          "external_item_id" varchar(255) NOT NULL,
          "connector_id" integer,
          "institution_name" varchar(255) NOT NULL,
          "institution_image_url" varchar(500),
          "institution_primary_color" varchar(32),
          "status" varchar(64) DEFAULT 'UPDATED' NOT NULL,
          "execution_status" varchar(64),
          "last_error_message" varchar(500),
          "consent_expires_at" timestamp,
          "last_synced_at" timestamp,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        )
      `);
      await tx.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "open_finance_conn_user_item_idx"
        ON "open_finance_connections" ("user_id", "external_item_id")
      `);
      await tx.execute(sql`
        CREATE INDEX IF NOT EXISTS "open_finance_conn_external_item_idx"
        ON "open_finance_connections" ("external_item_id")
      `);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "open_finance_account_links" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "connection_id" uuid NOT NULL REFERENCES "open_finance_connections"("id") ON DELETE CASCADE,
          "external_account_id" varchar(255) NOT NULL,
          "external_account_name" varchar(255) NOT NULL,
          "external_account_type" varchar(50) NOT NULL,
          "external_account_subtype" varchar(64),
          "external_account_number" varchar(120),
          "currency_code" varchar(10) DEFAULT 'BRL' NOT NULL,
          "last_known_balance" numeric(12, 2),
          "local_account_id" integer REFERENCES "accounts"("id") ON DELETE SET NULL,
          "local_credit_card_id" integer REFERENCES "credit_cards"("id") ON DELETE SET NULL,
          "sync_enabled" boolean DEFAULT true NOT NULL,
          "sync_balance" boolean DEFAULT true NOT NULL,
          "last_synced_at" timestamp,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        )
      `);
      await tx.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "open_finance_links_user_ext_acc_idx"
        ON "open_finance_account_links" ("user_id", "external_account_id")
      `);
      await tx.execute(sql`
        CREATE INDEX IF NOT EXISTS "open_finance_links_conn_idx"
        ON "open_finance_account_links" ("connection_id")
      `);
      await tx.execute(sql`
        CREATE TABLE IF NOT EXISTS "open_finance_staged_transactions" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "connection_id" uuid NOT NULL REFERENCES "open_finance_connections"("id") ON DELETE CASCADE,
          "account_link_id" uuid NOT NULL REFERENCES "open_finance_account_links"("id") ON DELETE CASCADE,
          "external_transaction_id" varchar(255) NOT NULL,
          "import_hash" varchar(255) NOT NULL,
          "raw_description" varchar(255) NOT NULL,
          "edited_description" varchar(255) NOT NULL,
          "type" varchar(50) NOT NULL,
          "amount" numeric(12, 2) NOT NULL,
          "launch_date" date NOT NULL,
          "due_date" date NOT NULL,
          "competency_month" varchar(7) NOT NULL,
          "invoice_month" varchar(7),
          "tx_status" varchar(32) DEFAULT 'paid' NOT NULL,
          "pluggy_category" varchar(255),
          "suggested_category_id" integer REFERENCES "categories"("id") ON DELETE SET NULL,
          "suggested_subcategory_id" integer REFERENCES "subcategories"("id") ON DELETE SET NULL,
          "installment_current" integer,
          "installment_total" integer,
          "review_status" varchar(32) DEFAULT 'pending' NOT NULL,
          "approved_transaction_id" integer REFERENCES "transactions"("id") ON DELETE SET NULL,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        )
      `);
      await tx.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "open_finance_staged_user_ext_tx_idx"
        ON "open_finance_staged_transactions" ("user_id", "external_transaction_id")
      `);
      await tx.execute(sql`
        CREATE INDEX IF NOT EXISTS "open_finance_staged_user_status_idx"
        ON "open_finance_staged_transactions" ("user_id", "review_status", "launch_date")
      `);
      await tx.execute(sql`
        CREATE INDEX IF NOT EXISTS "open_finance_staged_link_idx"
        ON "open_finance_staged_transactions" ("account_link_id")
      `);
    });

    revalidateFinancePaths();
    return { success: true };
  } catch (error) {
    console.error("Error ensuring Open Finance tables:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Erro ao criar tabelas do Open Finance no banco."),
    };
  }
}

export async function rollbackPluggyImportedData(input: {
  deletePluggyTransactions: boolean;
  deleteAccountIds: number[];
  deleteCreditCardIds: number[];
  deleteEmptyOpenFinanceCategories?: boolean;
}): Promise<
  | {
      success: true;
      deletedTransactionsCount: number;
      deletedCardsCount: number;
      deletedAccountsCount: number;
      deletedCategoriesCount: number;
      skippedProtectedNames: string[];
    }
  | { success: false; error: string }
> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const parsed = rollbackSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || "Parâmetros inválidos para rollback." };
    }

    const { existingTables } = await checkOpenFinanceTables();
    const hasLinksTable = existingTables.has("open_finance_account_links");
    const hasConnectionsTable = existingTables.has("open_finance_connections");
    const hasStagingTable = existingTables.has("open_finance_staged_transactions");

    const deleteAccountSet = new Set(parsed.data.deleteAccountIds);
    const deleteCardSet = new Set(parsed.data.deleteCreditCardIds);

    let deletedTransactionsCount = 0;
    let deletedCardsCount = 0;
    let deletedAccountsCount = 0;
    let deletedCategoriesCount = 0;
    const skippedProtectedNames: string[] = [];

    await db.transaction(async (tx) => {
      const approvedTxIdSet = new Set<number>();
      if (hasStagingTable) {
        const approvedRows = await tx
          .select({ approvedTransactionId: openFinanceStagedTransactions.approvedTransactionId })
          .from(openFinanceStagedTransactions)
          .where(
            and(
              eq(openFinanceStagedTransactions.userId, userId),
              isNotNull(openFinanceStagedTransactions.approvedTransactionId),
            ),
          );
        for (const row of approvedRows) {
          if (row.approvedTransactionId !== null) {
            approvedTxIdSet.add(row.approvedTransactionId);
          }
        }
      }

      if (parsed.data.deletePluggyTransactions) {
        const pluggyTxs = await tx
          .select({
            id: transactions.id,
            accountId: transactions.accountId,
            amount: transactions.amount,
            type: transactions.type,
            status: transactions.status,
            parentTransactionId: transactions.parentTransactionId,
          })
          .from(transactions)
          .where(and(eq(transactions.userId, userId), buildPluggyTransactionFilter()));

        if (pluggyTxs.length > 0) {
          for (const ptx of pluggyTxs) {
            // Apenas lançamentos aprovados pela nova fila aplicaram delta de saldo;
            // a importação legada antiga não aplicava delta ao inserir transações.
            if (
              approvedTxIdSet.has(ptx.id) &&
              ptx.accountId !== null &&
              !deleteAccountSet.has(ptx.accountId) &&
              ptx.status === "paid"
            ) {
              await applyBalanceDelta(
                tx,
                ptx.accountId,
                ptx.amount,
                ptx.type,
                ptx.status,
                ptx.parentTransactionId,
                true,
                userId,
              );
            }
          }

          const pluggyTxIds = pluggyTxs.map((t) => t.id);
          for (let i = 0; i < pluggyTxIds.length; i += 200) {
            const chunk = pluggyTxIds.slice(i, i + 200);
            await tx.delete(marketReceiptTransactions).where(inArray(marketReceiptTransactions.transactionId, chunk));
          }

          if (hasStagingTable) {
            await tx
              .update(openFinanceStagedTransactions)
              .set({ approvedTransactionId: null })
              .where(eq(openFinanceStagedTransactions.userId, userId));
          }

          const deleted = await tx
            .delete(transactions)
            .where(and(eq(transactions.userId, userId), buildPluggyTransactionFilter()))
            .returning({ id: transactions.id });

          deletedTransactionsCount = deleted.length;
        }
      }

      for (const cardId of deleteCardSet) {
        const [card] = await tx
          .select({ id: creditCards.id, name: creditCards.name })
          .from(creditCards)
          .where(and(eq(creditCards.id, cardId), eq(creditCards.userId, userId)))
          .limit(1);

        if (!card) continue;

        const [remainingTx, remainingFixed, remainingOverride] = await Promise.all([
          tx
            .select({ id: transactions.id })
            .from(transactions)
            .where(and(eq(transactions.userId, userId), eq(transactions.creditCardId, card.id)))
            .limit(1),
          tx
            .select({ id: fixedTransactions.id })
            .from(fixedTransactions)
            .where(and(eq(fixedTransactions.userId, userId), eq(fixedTransactions.creditCardId, card.id)))
            .limit(1),
          tx
            .select({ id: fixedTransactionOverrides.id })
            .from(fixedTransactionOverrides)
            .where(
              and(eq(fixedTransactionOverrides.userId, userId), eq(fixedTransactionOverrides.creditCardId, card.id)),
            )
            .limit(1),
        ]);

        if (remainingTx.length > 0 || remainingFixed.length > 0 || remainingOverride.length > 0) {
          skippedProtectedNames.push(card.name);
          continue;
        }

        if (hasLinksTable) {
          await tx
            .update(openFinanceAccountLinks)
            .set({ localCreditCardId: null, updatedAt: new Date() })
            .where(and(eq(openFinanceAccountLinks.userId, userId), eq(openFinanceAccountLinks.localCreditCardId, card.id)));
        }

        await tx.delete(creditCards).where(and(eq(creditCards.id, card.id), eq(creditCards.userId, userId)));
        deletedCardsCount += 1;
      }

      for (const accountId of deleteAccountSet) {
        const [account] = await tx
          .select({ id: accounts.id, name: accounts.name })
          .from(accounts)
          .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
          .limit(1);

        if (!account) continue;

        const [remainingTx, remainingFixed, remainingOverride] = await Promise.all([
          tx
            .select({ id: transactions.id })
            .from(transactions)
            .where(and(eq(transactions.userId, userId), eq(transactions.accountId, account.id)))
            .limit(1),
          tx
            .select({ id: fixedTransactions.id })
            .from(fixedTransactions)
            .where(
              and(
                eq(fixedTransactions.userId, userId),
                or(
                  eq(fixedTransactions.accountId, account.id),
                  eq(fixedTransactions.destinationAccountId, account.id),
                ),
              ),
            )
            .limit(1),
          tx
            .select({ id: fixedTransactionOverrides.id })
            .from(fixedTransactionOverrides)
            .where(
              and(
                eq(fixedTransactionOverrides.userId, userId),
                or(
                  eq(fixedTransactionOverrides.accountId, account.id),
                  eq(fixedTransactionOverrides.destinationAccountId, account.id),
                ),
              ),
            )
            .limit(1),
        ]);

        if (remainingTx.length > 0 || remainingFixed.length > 0 || remainingOverride.length > 0) {
          skippedProtectedNames.push(account.name);
          continue;
        }

        if (hasLinksTable) {
          await tx
            .update(openFinanceAccountLinks)
            .set({ localAccountId: null, updatedAt: new Date() })
            .where(and(eq(openFinanceAccountLinks.userId, userId), eq(openFinanceAccountLinks.localAccountId, account.id)));
        }

        await tx.delete(accounts).where(and(eq(accounts.id, account.id), eq(accounts.userId, userId)));
        deletedAccountsCount += 1;
      }

      if (hasStagingTable) {
        await tx.delete(openFinanceStagedTransactions).where(eq(openFinanceStagedTransactions.userId, userId));
      }
      if (hasLinksTable) {
        await tx
          .update(openFinanceAccountLinks)
          .set({ lastSyncedAt: null, updatedAt: new Date() })
          .where(eq(openFinanceAccountLinks.userId, userId));
      }
      if (hasConnectionsTable) {
        await tx
          .update(openFinanceConnections)
          .set({ lastSyncedAt: null, updatedAt: new Date() })
          .where(eq(openFinanceConnections.userId, userId));
      }

      if (parsed.data.deleteEmptyOpenFinanceCategories) {
        const autoCategories = await tx
          .select({ id: categories.id, name: categories.name })
          .from(categories)
          .where(and(eq(categories.userId, userId), sql`lower(trim(${categories.name})) = 'open finance'`));

        for (const cat of autoCategories) {
          const [txRef, fixedRef, overrideRef, budgetRef, subRef] = await Promise.all([
            tx
              .select({ id: transactions.id })
              .from(transactions)
              .where(and(eq(transactions.userId, userId), eq(transactions.categoryId, cat.id)))
              .limit(1),
            tx
              .select({ id: fixedTransactions.id })
              .from(fixedTransactions)
              .where(and(eq(fixedTransactions.userId, userId), eq(fixedTransactions.categoryId, cat.id)))
              .limit(1),
            tx
              .select({ id: fixedTransactionOverrides.id })
              .from(fixedTransactionOverrides)
              .where(and(eq(fixedTransactionOverrides.userId, userId), eq(fixedTransactionOverrides.categoryId, cat.id)))
              .limit(1),
            tx
              .select({ id: budgets.id })
              .from(budgets)
              .where(and(eq(budgets.userId, userId), eq(budgets.categoryId, cat.id)))
              .limit(1),
            tx
              .select({ id: subcategories.id })
              .from(subcategories)
              .where(and(eq(subcategories.userId, userId), eq(subcategories.categoryId, cat.id)))
              .limit(1),
          ]);

          if (
            txRef.length === 0 &&
            fixedRef.length === 0 &&
            overrideRef.length === 0 &&
            budgetRef.length === 0 &&
            subRef.length === 0
          ) {
            await tx.delete(categories).where(and(eq(categories.id, cat.id), eq(categories.userId, userId)));
            deletedCategoriesCount += 1;
          }
        }
      }
    });

    revalidateFinancePaths();

    return {
      success: true,
      deletedTransactionsCount,
      deletedCardsCount,
      deletedAccountsCount,
      deletedCategoriesCount,
      skippedProtectedNames,
    };
  } catch (error) {
    console.error("Error rolling back Pluggy imported data:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Falha ao reverter importação do Open Finance."),
    };
  }
}

export async function updateStagedTransactionDraft(input: {
  id: string;
  editedDescription?: string;
  suggestedCategoryId?: number | null;
  suggestedSubcategoryId?: number | null;
  type?: "income" | "expense" | "credit_card_expense";
  invoiceMonth?: string | null;
  txStatus?: "paid" | "pending";
}): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const parsed = updateStagedDraftSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || "Dados inválidos." };
    }

    const [existing] = await db
      .select()
      .from(openFinanceStagedTransactions)
      .where(and(eq(openFinanceStagedTransactions.id, parsed.data.id), eq(openFinanceStagedTransactions.userId, userId)))
      .limit(1);

    if (!existing) {
      return { success: false, error: "Lançamento em revisão não encontrado." };
    }

    if (existing.reviewStatus === "approved") {
      return { success: false, error: "Este lançamento já foi aprovado e importado." };
    }

    const updateSet: Partial<typeof openFinanceStagedTransactions.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (parsed.data.editedDescription !== undefined) {
      updateSet.editedDescription = parsed.data.editedDescription;
    }
    if (parsed.data.suggestedCategoryId !== undefined) {
      updateSet.suggestedCategoryId = parsed.data.suggestedCategoryId;
    }
    if (parsed.data.suggestedSubcategoryId !== undefined) {
      updateSet.suggestedSubcategoryId = parsed.data.suggestedSubcategoryId;
    }
    if (parsed.data.type !== undefined) {
      updateSet.type = parsed.data.type;
    }
    if (parsed.data.invoiceMonth !== undefined) {
      updateSet.invoiceMonth = parsed.data.invoiceMonth;
    }
    if (parsed.data.txStatus !== undefined) {
      updateSet.txStatus = parsed.data.txStatus;
    }

    await db
      .update(openFinanceStagedTransactions)
      .set(updateSet)
      .where(and(eq(openFinanceStagedTransactions.id, existing.id), eq(openFinanceStagedTransactions.userId, userId)));

    revalidatePath("/import");
    return { success: true };
  } catch (error) {
    console.error("Error updating staged transaction draft:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Erro ao salvar edição do lançamento."),
    };
  }
}

export async function approveStagedTransactions(
  items: Array<{
    id: string;
    description: string;
    categoryId: number;
    subcategoryId: number | null;
    type: "income" | "expense" | "credit_card_expense";
    invoiceMonth: string | null;
    txStatus: "paid" | "pending";
  }>,
): Promise<{ success: true; approvedCount: number; skippedAlreadyExistsCount: number } | { success: false; error: string }> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const parsed = approveStagedListSchema.safeParse(items);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || "Itens inválidos para aprovação." };
    }

    const itemIds = parsed.data.map((i) => i.id);

    const [stagedRows, linksRows, appSettingsRows, userCategories, userSubcategories, userCards] = await Promise.all([
      db
        .select()
        .from(openFinanceStagedTransactions)
        .where(and(eq(openFinanceStagedTransactions.userId, userId), inArray(openFinanceStagedTransactions.id, itemIds))),
      db.select().from(openFinanceAccountLinks).where(eq(openFinanceAccountLinks.userId, userId)),
      db.select().from(settings).where(eq(settings.userId, userId)).limit(1),
      db.select().from(categories).where(eq(categories.userId, userId)),
      db.select().from(subcategories).where(eq(subcategories.userId, userId)),
      db.select().from(creditCards).where(eq(creditCards.userId, userId)),
    ]);

    const stagedById = new Map(stagedRows.map((row) => [row.id, row]));
    const linkById = new Map(linksRows.map((link) => [link.id, link]));
    const categoryById = new Map(userCategories.map((cat) => [cat.id, cat]));
    const subcategoryById = new Map(userSubcategories.map((sub) => [sub.id, sub]));
    const cardById = new Map(userCards.map((card) => [card.id, card]));
    const globalClosingDay = appSettingsRows[0]?.closingDay ?? 25;

    for (const item of parsed.data) {
      const staged = stagedById.get(item.id);
      if (!staged) {
        return { success: false, error: "Um dos lançamentos selecionados não foi encontrado." };
      }
      if (staged.reviewStatus === "approved") {
        continue;
      }

      const link = linkById.get(staged.accountLinkId);
      if (!link) {
        return { success: false, error: "Vínculo de conta do Open Finance não encontrado." };
      }

      if (item.type === "credit_card_expense") {
        if (link.localCreditCardId === null || !cardById.has(link.localCreditCardId)) {
          return {
            success: false,
            error: `Aponte "${link.externalAccountName}" para um cartão de crédito seu antes de aprovar.`,
          };
        }
      } else {
        if (link.localAccountId === null) {
          return {
            success: false,
            error: `Aponte "${link.externalAccountName}" para uma conta bancária sua antes de aprovar.`,
          };
        }
      }

      const cat = categoryById.get(item.categoryId);
      if (!cat) {
        return { success: false, error: `Categoria inválida para "${item.description}".` };
      }
      const expectedCatType = item.type === "income" ? "income" : "expense";
      if (cat.type !== expectedCatType) {
        return {
          success: false,
          error: `A categoria "${cat.name}" não corresponde ao tipo de lançamento "${item.description}".`,
        };
      }

      if (item.subcategoryId !== null) {
        const sub = subcategoryById.get(item.subcategoryId);
        if (!sub || sub.categoryId !== item.categoryId) {
          return { success: false, error: `Subcategoria inválida para "${item.description}".` };
        }
      }
    }

    let approvedCount = 0;
    let skippedAlreadyExistsCount = 0;
    const touchedCreditCardIds = new Set<number>();
    const now = new Date();

    await db.transaction(async (tx) => {
      for (const item of parsed.data) {
        const staged = stagedById.get(item.id);
        if (!staged || staged.reviewStatus === "approved") {
          continue;
        }

        const link = linkById.get(staged.accountLinkId)!;
        let finalDueDate = staged.launchDate;
        let finalInvoiceMonth: string | null = null;
        let finalAccountId: number | null = null;
        let finalCreditCardId: number | null = null;

        if (item.type === "credit_card_expense") {
          const card = cardById.get(link.localCreditCardId!)!;
          finalCreditCardId = card.id;
          touchedCreditCardIds.add(card.id);
          finalInvoiceMonth =
            item.invoiceMonth ||
            staged.invoiceMonth ||
            format(calculateCreditCardDueDate(parseISO(staged.launchDate), card.closingDay, card.dueDay), "yyyy-MM");

          const invoiceBaseDate = parseISO(`${finalInvoiceMonth}-01`);
          const clampedDueDay = Math.min(card.dueDay, endOfMonth(invoiceBaseDate).getDate());
          finalDueDate = `${finalInvoiceMonth}-${String(clampedDueDay).padStart(2, "0")}`;
        } else {
          finalAccountId = link.localAccountId;
          finalDueDate = staged.launchDate;
        }

        const finalCompetencyMonth = getCompetencyMonth(parseISO(finalDueDate), globalClosingDay);
        const paidAt = item.txStatus === "paid" ? new Date(`${staged.launchDate}T12:00:00.000Z`) : null;

        const obsParts = ["Importado via Open Finance (Pluggy)"];
        if (staged.pluggyCategory) {
          obsParts.push(`Categoria Pluggy: ${staged.pluggyCategory}`);
        }
        const observations = obsParts.join(" • ").slice(0, 500);

        const [insertedTx] = await tx
          .insert(transactions)
          .values({
            userId,
            type: item.type,
            accountId: finalAccountId,
            creditCardId: finalCreditCardId,
            categoryId: item.categoryId,
            subcategoryId: item.subcategoryId,
            amount: staged.amount,
            description: item.description,
            dueDate: finalDueDate,
            launchDate: staged.launchDate,
            competencyMonth: finalCompetencyMonth,
            status: item.txStatus,
            isFixed: false,
            installmentCurrent: staged.installmentCurrent,
            installmentTotal: staged.installmentTotal,
            observations,
            paidAt,
            importHash: staged.importHash,
            invoiceMonth: finalInvoiceMonth,
          })
          .onConflictDoNothing({ target: transactions.importHash })
          .returning({ id: transactions.id });

        let resolvedTransactionId: number | null = insertedTx?.id ?? null;

        if (insertedTx) {
          approvedCount += 1;
          if (finalAccountId !== null && item.txStatus === "paid") {
            await applyBalanceDelta(tx, finalAccountId, staged.amount, item.type, item.txStatus, null, false, userId);
          }
        } else {
          skippedAlreadyExistsCount += 1;
          const [existingTx] = await tx
            .select({ id: transactions.id })
            .from(transactions)
            .where(and(eq(transactions.userId, userId), eq(transactions.importHash, staged.importHash)))
            .limit(1);
          resolvedTransactionId = existingTx?.id ?? null;
        }

        await tx
          .update(openFinanceStagedTransactions)
          .set({
            editedDescription: item.description,
            suggestedCategoryId: item.categoryId,
            suggestedSubcategoryId: item.subcategoryId,
            type: item.type,
            dueDate: finalDueDate,
            competencyMonth: finalCompetencyMonth,
            invoiceMonth: finalInvoiceMonth,
            txStatus: item.txStatus,
            reviewStatus: "approved",
            approvedTransactionId: resolvedTransactionId,
            updatedAt: now,
          })
          .where(and(eq(openFinanceStagedTransactions.id, staged.id), eq(openFinanceStagedTransactions.userId, userId)));
      }
    });

    revalidateFinancePaths();
    for (const cardId of touchedCreditCardIds) {
      revalidatePath(`/credit-cards/${cardId}`);
    }

    return {
      success: true,
      approvedCount,
      skippedAlreadyExistsCount,
    };
  } catch (error) {
    console.error("Error approving staged transactions:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Falha ao aprovar lançamentos."),
    };
  }
}

export async function ignoreStagedTransactions(
  ids: string[],
): Promise<{ success: true; count: number } | { success: false; error: string }> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const parsed = stagedIdsSchema.safeParse(ids);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || "IDs inválidos." };
    }

    const updated = await db
      .update(openFinanceStagedTransactions)
      .set({ reviewStatus: "ignored", updatedAt: new Date() })
      .where(
        and(
          eq(openFinanceStagedTransactions.userId, userId),
          inArray(openFinanceStagedTransactions.id, parsed.data),
          ne(openFinanceStagedTransactions.reviewStatus, "approved"),
        ),
      )
      .returning({ id: openFinanceStagedTransactions.id });

    revalidatePath("/import");
    return { success: true, count: updated.length };
  } catch (error) {
    console.error("Error ignoring staged transactions:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Erro ao ignorar lançamentos."),
    };
  }
}

export async function ignoreStagedBeforeDate(input: {
  cutoffDate: string;
  connectionId?: string;
}): Promise<{ success: true; count: number } | { success: false; error: string }> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const parsed = ignoreBeforeSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || "Data inválida." };
    }

    const conditions = [
      eq(openFinanceStagedTransactions.userId, userId),
      eq(openFinanceStagedTransactions.reviewStatus, "pending"),
      lt(openFinanceStagedTransactions.launchDate, parsed.data.cutoffDate),
    ];

    if (parsed.data.connectionId) {
      conditions.push(eq(openFinanceStagedTransactions.connectionId, parsed.data.connectionId));
    }

    const updated = await db
      .update(openFinanceStagedTransactions)
      .set({ reviewStatus: "ignored", updatedAt: new Date() })
      .where(and(...conditions))
      .returning({ id: openFinanceStagedTransactions.id });

    revalidatePath("/import");
    return { success: true, count: updated.length };
  } catch (error) {
    console.error("Error ignoring staged transactions before date:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Erro ao ignorar lançamentos antigos."),
    };
  }
}

export async function restoreStagedTransactions(
  ids: string[],
): Promise<{ success: true; count: number } | { success: false; error: string }> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const parsed = stagedIdsSchema.safeParse(ids);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || "IDs inválidos." };
    }

    const updated = await db
      .update(openFinanceStagedTransactions)
      .set({ reviewStatus: "pending", updatedAt: new Date() })
      .where(
        and(
          eq(openFinanceStagedTransactions.userId, userId),
          inArray(openFinanceStagedTransactions.id, parsed.data),
          eq(openFinanceStagedTransactions.reviewStatus, "ignored"),
        ),
      )
      .returning({ id: openFinanceStagedTransactions.id });

    revalidatePath("/import");
    return { success: true, count: updated.length };
  } catch (error) {
    console.error("Error restoring staged transactions:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Erro ao restaurar lançamentos."),
    };
  }
}

export async function testPluggyApiConnection(includeSandboxOverride?: boolean): Promise<PluggyApiTestResult> {
  const startedAt = Date.now();
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, latencyMs: Date.now() - startedAt, error: "Não autorizado." };
    }

    if (!isPluggyConfigured()) {
      return {
        success: false,
        latencyMs: Date.now() - startedAt,
        error: "PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET não estão configurados no ambiente.",
      };
    }

    const pluggy = getPluggyClient();
    const sandbox = includeSandboxOverride ?? shouldIncludePluggySandbox();

    const [connectorsPage, connectToken] = await Promise.all([
      pluggy.fetchConnectors({ countries: ["BR"], sandbox }),
      pluggy.createConnectToken(undefined, { clientUserId: userId }),
    ]);

    if (!connectToken.accessToken) {
      throw new Error("Pluggy não retornou um accessToken válido.");
    }

    const connectors = connectorsPage.results;
    const openFinanceConnectors = connectors.filter((c) => c.isOpenFinance).length;
    const sandboxConnectors = connectors.filter((c) => c.isSandbox).length;

    const sampleConnectors: PluggyConnectorSample[] = connectors.slice(0, 12).map((c) => ({
      id: c.id,
      name: c.name,
      isOpenFinance: c.isOpenFinance,
      isSandbox: c.isSandbox,
      healthStatus: c.health?.status || "ONLINE",
    }));

    return {
      success: true,
      latencyMs: Date.now() - startedAt,
      connectTokenOk: true,
      totalConnectors: connectorsPage.total || connectors.length,
      openFinanceConnectors,
      sandboxConnectors,
      sampleConnectors,
    };
  } catch (error) {
    console.error("Error testing Pluggy API connection:", error);
    return {
      success: false,
      latencyMs: Date.now() - startedAt,
      error: extractErrorMessage(error, "Falha ao comunicar com a API da Pluggy."),
    };
  }
}

export async function inspectPluggyItemLive(
  connectionId: string,
  daysBack: number = 30,
): Promise<{ success: true; data: LivePluggyInspectionData } | { success: false; error: string }> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const parsedId = connectionIdSchema.safeParse(connectionId);
    if (!parsedId.success) {
      return { success: false, error: "ID de conexão inválido." };
    }

    const safeDaysBack = Math.min(Math.max(Math.trunc(daysBack) || 30, 1), 365);

    const [connection] = await db
      .select()
      .from(openFinanceConnections)
      .where(and(eq(openFinanceConnections.id, parsedId.data), eq(openFinanceConnections.userId, userId)))
      .limit(1);

    if (!connection) {
      return { success: false, error: "Conexão Open Finance não encontrada." };
    }

    const pluggy = getPluggyClient();
    const [item, accountsPage, links, appSettingsRows, userCategories, userCards] = await Promise.all([
      pluggy.fetchItem(connection.externalItemId),
      pluggy.fetchAccounts(connection.externalItemId),
      db
        .select()
        .from(openFinanceAccountLinks)
        .where(and(eq(openFinanceAccountLinks.connectionId, connection.id), eq(openFinanceAccountLinks.userId, userId))),
      db.select().from(settings).where(eq(settings.userId, userId)).limit(1),
      db
        .select({ id: categories.id, name: categories.name, type: categories.type })
        .from(categories)
        .where(eq(categories.userId, userId)),
      db.select().from(creditCards).where(eq(creditCards.userId, userId)),
    ]);

    const globalClosingDay = appSettingsRows[0]?.closingDay ?? 25;
    const linkByExtAccountId = new Map(links.map((l) => [l.externalAccountId, l]));
    const cardById = new Map(userCards.map((c) => [c.id, c]));
    const categoryNameById = new Map(userCategories.map((c) => [c.id, c.name]));

    const accountsPreview: LivePluggyAccountPreview[] = accountsPage.results.map((acc) => ({
      id: acc.id,
      name: acc.name,
      marketingName: acc.marketingName ?? null,
      type: acc.type,
      subtype: acc.subtype,
      number: acc.number,
      balance: acc.balance,
      currencyCode: acc.currencyCode,
      creditLimit: acc.creditData?.creditLimit ?? null,
      availableCreditLimit: acc.creditData?.availableCreditLimit ?? null,
      balanceCloseDate: normalizeDateOnly(acc.creditData?.balanceCloseDate ?? "") ?? null,
      balanceDueDate: normalizeDateOnly(acc.creditData?.balanceDueDate ?? "") ?? null,
      overdraftUsedLimit: acc.bankData?.overdraftUsedLimit ?? null,
      reservedBalances: (acc.bankData?.reservedBalances ?? []).map((res) => ({
        name: res.name || "Reserva",
        amount: res.availableAmounts.reduce((sum, entry) => sum + entry.amount, 0),
        currencyCode: res.availableAmounts[0]?.currencyCode || acc.currencyCode,
      })),
    }));

    const billItems: LivePluggyBillPreview[] = [];
    const billErrors: string[] = [];
    for (const acc of accountsPage.results.filter((a) => a.type === "CREDIT")) {
      try {
        const billsPage = await pluggy.fetchCreditCardBills(acc.id);
        for (const bill of billsPage.results.slice(0, 6)) {
          billItems.push({
            accountId: acc.id,
            accountName: acc.name,
            id: bill.id,
            dueDate: normalizeDateOnly(bill.dueDate) ?? String(bill.dueDate),
            billClosingDate: bill.billClosingDate ? normalizeDateOnly(bill.billClosingDate) : null,
            totalAmount: bill.totalAmount,
            minimumPaymentAmount: bill.minimumPaymentAmount ?? null,
            paymentsCount: bill.payments.length,
          });
        }
      } catch (err) {
        billErrors.push(`${acc.name}: ${extractErrorMessage(err, "Faturas indisponíveis")}`);
      }
    }

    let loansSummary: LivePluggyInspectionData["loans"] = { available: true, items: [] };
    try {
      const loansPage = await pluggy.fetchLoans(connection.externalItemId);
      loansSummary = {
        available: true,
        items: loansPage.results.slice(0, 20).map((loan) => ({
          id: loan.id,
          productName: loan.productName,
          type: loan.type ?? null,
          contractAmount: loan.contractAmount ?? null,
          outstandingBalance: loan.payments?.contractOutstandingBalance ?? null,
          totalInstallments: loan.installments?.totalNumberOfInstallments ?? null,
          paidInstallments: loan.installments?.paidInstallments ?? null,
        })),
      };
    } catch (err) {
      loansSummary = {
        available: false,
        error: extractErrorMessage(err, "Produto de empréstimos não disponível para esta conexão/plano."),
        items: [],
      };
    }

    let investmentsSummary: LivePluggyInspectionData["investments"] = { available: true, items: [] };
    try {
      const investmentsPage = await pluggy.fetchInvestments(connection.externalItemId);
      investmentsSummary = {
        available: true,
        items: investmentsPage.results.slice(0, 20).map((inv) => ({
          id: inv.id,
          name: inv.name,
          type: inv.type,
          subtype: inv.subtype ?? null,
          balance: inv.balance,
          amountProfit: inv.amountProfit ?? null,
        })),
      };
    } catch (err) {
      investmentsSummary = {
        available: false,
        error: extractErrorMessage(err, "Produto de investimentos não disponível para esta conexão/plano."),
        items: [],
      };
    }

    const dateFrom = format(subDays(new Date(), safeDaysBack), "yyyy-MM-dd");
    const candidatePreviews: Array<{
      externalId: string;
      accountName: string;
      date: string;
      description: string;
      rawType: string;
      rawAmount: number;
      pluggyCategory: string | null;
      status: string;
      installments: string | null;
      classified: ReturnType<typeof classifyPluggyTransaction>;
      mappedTx?: MappedPluggyTransaction;
    }> = [];

    for (const acc of accountsPage.results.filter((a) => a.type === "BANK" || a.type === "CREDIT")) {
      const pluggyTxs = await pluggy.fetchAllTransactions(acc.id, { dateFrom });
      const link = linkByExtAccountId.get(acc.id);
      const linkedCard =
        link?.localCreditCardId !== null && link?.localCreditCardId !== undefined
          ? cardById.get(link.localCreditCardId)
          : undefined;
      const fallbackCardSettings = extractCreditCardSettings(acc.creditData);
      const cardClosingDay = linkedCard?.closingDay ?? fallbackCardSettings.closingDay;
      const cardDueDay = linkedCard?.dueDay ?? fallbackCardSettings.dueDay;
      const externalAccountType = acc.type === "CREDIT" ? "CREDIT" : "BANK";

      for (const rawTx of pluggyTxs.slice(0, 40)) {
        const classified = classifyPluggyTransaction({
          tx: rawTx,
          userId,
          externalAccountType,
          localAccountId: link?.localAccountId ?? null,
          localCreditCardId: link?.localCreditCardId ?? null,
          cardClosingDay,
          cardDueDay,
          globalClosingDay,
          userCategories,
          fallbackExpenseCategoryId: 0,
          fallbackIncomeCategoryId: 0,
        });

        const instCur = rawTx.creditCardMetadata?.installmentNumber;
        const instTot = rawTx.creditCardMetadata?.totalInstallments;
        const installments =
          typeof instCur === "number" && typeof instTot === "number" && instTot > 1
            ? `${instCur}/${instTot}`
            : null;

        candidatePreviews.push({
          externalId: rawTx.id,
          accountName: acc.name,
          date: normalizeDateOnly(rawTx.date) ?? String(rawTx.date),
          description: rawTx.description || rawTx.descriptionRaw || "—",
          rawType: rawTx.type,
          rawAmount: rawTx.amount,
          pluggyCategory: rawTx.category ?? null,
          status: rawTx.status || "POSTED",
          installments,
          classified,
          mappedTx: classified.action === "import" ? classified.transaction : undefined,
        });
      }
    }

    const importHashes = candidatePreviews
      .map((entry) => entry.mappedTx?.importHash)
      .filter((hash): hash is string => Boolean(hash));

    const existingHashSet = new Set<string>();
    if (importHashes.length > 0) {
      for (let i = 0; i < importHashes.length; i += 200) {
        const chunk = importHashes.slice(i, i + 200);
        const found = await db
          .select({ importHash: transactions.importHash })
          .from(transactions)
          .where(and(eq(transactions.userId, userId), inArray(transactions.importHash, chunk)));

        for (const row of found) {
          if (row.importHash) {
            existingHashSet.add(row.importHash);
          }
        }
      }
    }

    const transactionsPreview: LivePluggyTransactionPreview[] = candidatePreviews.map((entry) => {
      if (entry.classified.action === "skip") {
        return {
          externalId: entry.externalId,
          accountName: entry.accountName,
          date: entry.date,
          description: entry.description,
          rawType: entry.rawType,
          rawAmount: entry.rawAmount,
          pluggyCategory: entry.pluggyCategory,
          status: entry.status,
          installments: entry.installments,
          mappedAction: "will_skip",
          skipReason: entry.classified.reason,
        };
      }

      const mapped = entry.classified.transaction;
      const alreadyImported = existingHashSet.has(mapped.importHash);
      const mappedCategoryName =
        mapped.categoryId === 0
          ? "Sem correspondência automática (escolher na fila)"
          : (categoryNameById.get(mapped.categoryId) ?? "Categoria");

      return {
        externalId: entry.externalId,
        accountName: entry.accountName,
        date: entry.date,
        description: entry.description,
        rawType: entry.rawType,
        rawAmount: entry.rawAmount,
        pluggyCategory: entry.pluggyCategory,
        status: entry.status,
        installments: entry.installments,
        mappedAction: alreadyImported ? "already_imported" : "will_import",
        mappedType: mapped.type,
        mappedCategoryName,
        mappedCompetencyMonth: mapped.competencyMonth,
        mappedInvoiceMonth: mapped.invoiceMonth,
      };
    });

    return {
      success: true,
      data: {
        inspectedAt: new Date().toISOString(),
        daysBack: safeDaysBack,
        item: {
          id: item.id,
          status: item.status,
          executionStatus: item.executionStatus,
          connectorName: item.connector?.name || connection.institutionName,
          connectorId: item.connector?.id ?? connection.connectorId ?? 0,
          isOpenFinance: Boolean(item.connector?.isOpenFinance),
          isSandbox: Boolean(item.connector?.isSandbox),
          healthStatus: item.connector?.health?.status || "ONLINE",
          consentExpiresAt: toIsoStringSafe(item.consentExpiresAt),
          lastUpdatedAt: toIsoStringSafe(item.lastUpdatedAt),
          nextAutoSyncAt: toIsoStringSafe(item.nextAutoSyncAt),
          errorMessage: item.error?.message ?? null,
          hasResourcesPendingAuthorization: item.hasResourcesPendingAuthorization ?? null,
        },
        accounts: accountsPreview,
        bills: {
          items: billItems,
          errors: billErrors,
        },
        loans: loansSummary,
        investments: investmentsSummary,
        transactionsPreview,
      },
    };
  } catch (error) {
    console.error("Error inspecting Pluggy item live:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Falha ao consultar detalhes ao vivo na API da Pluggy."),
    };
  }
}

export async function connectPluggyItem(input: {
  itemId: string;
  syncImmediately?: boolean;
}): Promise<
  | {
      success: true;
      connectionId: string;
      institutionName: string;
      syncSummary?: SyncConnectionResult;
    }
  | { success: false; error: string }
> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    if (!isPluggyConfigured()) {
      return {
        success: false,
        error: "Credenciais do Pluggy não configuradas (PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET).",
      };
    }

    const parsed = connectItemSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || "Dados inválidos." };
    }

    const connection = await registerPluggyConnection(userId, parsed.data.itemId);
    let syncSummary: SyncConnectionResult | undefined;

    if (parsed.data.syncImmediately) {
      syncSummary = await syncPluggyConnection(userId, connection.id);
    }

    revalidateFinancePaths();

    return {
      success: true,
      connectionId: connection.id,
      institutionName: connection.institutionName,
      syncSummary,
    };
  } catch (error) {
    console.error("Error connecting Pluggy item:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Erro ao conectar instituição via Pluggy."),
    };
  }
}

export async function syncOpenFinanceConnection(
  connectionId: string,
  daysBack?: number,
): Promise<{ success: true; summary: SyncConnectionResult } | { success: false; error: string }> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const parsedId = connectionIdSchema.safeParse(connectionId);
    if (!parsedId.success) {
      return { success: false, error: "ID de conexão inválido." };
    }

    const summary = await syncPluggyConnection(userId, parsedId.data, { daysBack });
    revalidateFinancePaths();

    return { success: true, summary };
  } catch (error) {
    console.error("Error syncing Open Finance connection:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Falha ao sincronizar conexão."),
    };
  }
}

export async function syncAllOpenFinanceConnections(daysBack?: number): Promise<
  | {
      success: true;
      totalConnections: number;
      syncedConnections: number;
      totalStagedNew: number;
      totalSkippedExisting: number;
      errors: { connectionId: string; institutionName: string; message: string }[];
    }
  | { success: false; error: string }
> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const connections = await db
      .select()
      .from(openFinanceConnections)
      .where(eq(openFinanceConnections.userId, userId))
      .orderBy(desc(openFinanceConnections.createdAt));

    const activeConnections = connections.filter((conn) => conn.status !== "DELETED");

    let syncedConnections = 0;
    let totalStagedNew = 0;
    let totalSkippedExisting = 0;
    const errors: { connectionId: string; institutionName: string; message: string }[] = [];

    for (const conn of activeConnections) {
      try {
        const result = await syncPluggyConnection(userId, conn.id, { daysBack });
        syncedConnections += 1;
        totalStagedNew += result.stagedNewCount;
        totalSkippedExisting += result.skippedExistingCount;
      } catch (err) {
        errors.push({
          connectionId: conn.id,
          institutionName: conn.institutionName,
          message: extractErrorMessage(err, "Erro ao sincronizar"),
        });
      }
    }

    revalidateFinancePaths();

    return {
      success: true,
      totalConnections: activeConnections.length,
      syncedConnections,
      totalStagedNew,
      totalSkippedExisting,
      errors,
    };
  } catch (error) {
    console.error("Error syncing all Open Finance connections:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Falha ao sincronizar conexões."),
    };
  }
}

export async function updateAccountLinkMapping(input: {
  linkId: string;
  localAccountId: number | null;
  localCreditCardId: number | null;
  syncEnabled: boolean;
  syncBalance: boolean;
}): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const parsed = updateMappingSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || "Dados de vínculo inválidos." };
    }

    const [link] = await db
      .select()
      .from(openFinanceAccountLinks)
      .where(and(eq(openFinanceAccountLinks.id, parsed.data.linkId), eq(openFinanceAccountLinks.userId, userId)))
      .limit(1);

    if (!link) {
      return { success: false, error: "Vínculo de conta não encontrado." };
    }

    let nextLocalAccountId: number | null = null;
    let nextLocalCreditCardId: number | null = null;
    let mappedCard: { id: number; closingDay: number; dueDay: number } | null = null;

    if (link.externalAccountType === "BANK") {
      if (parsed.data.localAccountId !== null) {
        const [ownedAccount] = await db
          .select({ id: accounts.id })
          .from(accounts)
          .where(and(eq(accounts.id, parsed.data.localAccountId), eq(accounts.userId, userId)))
          .limit(1);
        if (!ownedAccount) {
          return { success: false, error: "Conta local não encontrada." };
        }
        nextLocalAccountId = ownedAccount.id;
      }
    } else if (link.externalAccountType === "CREDIT") {
      if (parsed.data.localCreditCardId !== null) {
        const [ownedCard] = await db
          .select({
            id: creditCards.id,
            closingDay: creditCards.closingDay,
            dueDay: creditCards.dueDay,
          })
          .from(creditCards)
          .where(and(eq(creditCards.id, parsed.data.localCreditCardId), eq(creditCards.userId, userId)))
          .limit(1);
        if (!ownedCard) {
          return { success: false, error: "Cartão local não encontrado." };
        }
        nextLocalCreditCardId = ownedCard.id;
        mappedCard = ownedCard;
      }
    }

    await db
      .update(openFinanceAccountLinks)
      .set({
        localAccountId: nextLocalAccountId,
        localCreditCardId: nextLocalCreditCardId,
        syncEnabled: parsed.data.syncEnabled,
        syncBalance: parsed.data.syncBalance,
        updatedAt: new Date(),
      })
      .where(and(eq(openFinanceAccountLinks.id, link.id), eq(openFinanceAccountLinks.userId, userId)));

    if (mappedCard) {
      const { existingTables } = await checkOpenFinanceTables();
      if (existingTables.has("open_finance_staged_transactions")) {
        await recalculatePendingStagedDatesForLink(userId, link.id, mappedCard.closingDay, mappedCard.dueDay);
      }
    }

    revalidateFinancePaths();

    return { success: true };
  } catch (error) {
    console.error("Error updating account link mapping:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Erro ao atualizar vínculo da conta."),
    };
  }
}

export async function disconnectOpenFinanceConnection(
  connectionId: string,
  deleteRemoteItem: boolean = false,
): Promise<{ success: true } | { success: false; error: string }> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    const parsedId = connectionIdSchema.safeParse(connectionId);
    if (!parsedId.success) {
      return { success: false, error: "ID de conexão inválido." };
    }

    const [connection] = await db
      .select()
      .from(openFinanceConnections)
      .where(and(eq(openFinanceConnections.id, parsedId.data), eq(openFinanceConnections.userId, userId)))
      .limit(1);

    if (!connection) {
      return { success: false, error: "Conexão não encontrada." };
    }

    if (deleteRemoteItem && isPluggyConfigured()) {
      try {
        await getPluggyClient().deleteItem(connection.externalItemId);
      } catch (remoteErr) {
        console.warn("Could not delete remote Pluggy item (continuing local removal):", remoteErr);
      }
    }

    await db
      .delete(openFinanceConnections)
      .where(and(eq(openFinanceConnections.id, connection.id), eq(openFinanceConnections.userId, userId)));

    revalidateFinancePaths();

    return { success: true };
  } catch (error) {
    console.error("Error disconnecting Open Finance connection:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Erro ao desconectar instituição."),
    };
  }
}

export async function getOpenFinanceLinksSummary(): Promise<OpenFinanceLinksSummary> {
  const session = await auth();
  const userId = session?.user?.id;
  const configured = isPluggyConfigured();

  if (!userId) {
    return {
      isConfigured: configured,
      tablesReady: false,
      byAccountId: {},
      byCreditCardId: {},
    };
  }

  const { tablesReady, existingTables } = await checkOpenFinanceTables();
  const hasCore =
    existingTables.has("open_finance_connections") && existingTables.has("open_finance_account_links");
  const hasStaging = existingTables.has("open_finance_staged_transactions");

  if (!hasCore) {
    return {
      isConfigured: configured,
      tablesReady: false,
      byAccountId: {},
      byCreditCardId: {},
    };
  }

  try {
    const [links, conns, pendingByLinkRows] = await Promise.all([
      db
        .select()
        .from(openFinanceAccountLinks)
        .where(eq(openFinanceAccountLinks.userId, userId)),
      db
        .select({
          id: openFinanceConnections.id,
          institutionName: openFinanceConnections.institutionName,
        })
        .from(openFinanceConnections)
        .where(eq(openFinanceConnections.userId, userId)),
      hasStaging
        ? db
            .select({
              accountLinkId: openFinanceStagedTransactions.accountLinkId,
              count: sql<number>`count(*)::int`,
            })
            .from(openFinanceStagedTransactions)
            .where(
              and(
                eq(openFinanceStagedTransactions.userId, userId),
                eq(openFinanceStagedTransactions.reviewStatus, "pending"),
              ),
            )
            .groupBy(openFinanceStagedTransactions.accountLinkId)
        : Promise.resolve([] as Array<{ accountLinkId: string; count: number }>),
    ]);

    const institutionByConnId = new Map(conns.map((c) => [c.id, c.institutionName]));
    const pendingByLinkId = new Map(pendingByLinkRows.map((r) => [r.accountLinkId, r.count]));

    interface MutableSummary {
      linkIds: Set<string>;
      connectionIds: Set<string>;
      institutionNames: Set<string>;
      externalAccountNames: Set<string>;
      pendingCount: number;
    }

    const accountBuckets = new Map<number, MutableSummary>();
    const cardBuckets = new Map<number, MutableSummary>();

    const getOrCreate = (map: Map<number, MutableSummary>, targetId: number): MutableSummary => {
      const existing = map.get(targetId);
      if (existing) return existing;
      const created: MutableSummary = {
        linkIds: new Set<string>(),
        connectionIds: new Set<string>(),
        institutionNames: new Set<string>(),
        externalAccountNames: new Set<string>(),
        pendingCount: 0,
      };
      map.set(targetId, created);
      return created;
    };

    for (const link of links) {
      const instName = institutionByConnId.get(link.connectionId) ?? "Open Finance";
      const linkPending = pendingByLinkId.get(link.id) ?? 0;

      if (link.localAccountId !== null) {
        const bucket = getOrCreate(accountBuckets, link.localAccountId);
        bucket.linkIds.add(link.id);
        bucket.connectionIds.add(link.connectionId);
        bucket.institutionNames.add(instName);
        bucket.externalAccountNames.add(link.externalAccountName);
        bucket.pendingCount += linkPending;
      }

      if (link.localCreditCardId !== null) {
        const bucket = getOrCreate(cardBuckets, link.localCreditCardId);
        bucket.linkIds.add(link.id);
        bucket.connectionIds.add(link.connectionId);
        bucket.institutionNames.add(instName);
        bucket.externalAccountNames.add(link.externalAccountName);
        bucket.pendingCount += linkPending;
      }
    }

    const byAccountId: Record<number, LinkedTargetSummary> = {};
    for (const [id, bucket] of accountBuckets.entries()) {
      byAccountId[id] = {
        linkIds: Array.from(bucket.linkIds),
        connectionIds: Array.from(bucket.connectionIds),
        institutionNames: Array.from(bucket.institutionNames),
        externalAccountNames: Array.from(bucket.externalAccountNames),
        pendingCount: bucket.pendingCount,
      };
    }

    const byCreditCardId: Record<number, LinkedTargetSummary> = {};
    for (const [id, bucket] of cardBuckets.entries()) {
      byCreditCardId[id] = {
        linkIds: Array.from(bucket.linkIds),
        connectionIds: Array.from(bucket.connectionIds),
        institutionNames: Array.from(bucket.institutionNames),
        externalAccountNames: Array.from(bucket.externalAccountNames),
        pendingCount: bucket.pendingCount,
      };
    }

    return {
      isConfigured: configured,
      tablesReady,
      byAccountId,
      byCreditCardId,
    };
  } catch (error) {
    console.error("Error loading Open Finance links summary:", error);
    return {
      isConfigured: configured,
      tablesReady: false,
      byAccountId: {},
      byCreditCardId: {},
    };
  }
}

export async function getScopedOpenFinanceReviewData(input: {
  kind: "account" | "credit_card";
  id: number;
}): Promise<ScopedOpenFinanceReviewData | null> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return null;
  }

  const parsed = scopedTargetSchema.safeParse(input);
  if (!parsed.success) {
    return null;
  }

  let targetName: string | null = null;
  if (parsed.data.kind === "account") {
    const [acc] = await db
      .select({ id: accounts.id, name: accounts.name })
      .from(accounts)
      .where(and(eq(accounts.id, parsed.data.id), eq(accounts.userId, userId)))
      .limit(1);
    targetName = acc?.name ?? null;
  } else {
    const [card] = await db
      .select({ id: creditCards.id, name: creditCards.name })
      .from(creditCards)
      .where(and(eq(creditCards.id, parsed.data.id), eq(creditCards.userId, userId)))
      .limit(1);
    targetName = card?.name ?? null;
  }

  if (!targetName) {
    return null;
  }

  const configured = isPluggyConfigured();
  const { tablesReady, existingTables } = await checkOpenFinanceTables();
  const hasCore =
    existingTables.has("open_finance_connections") && existingTables.has("open_finance_account_links");
  const hasStaging = existingTables.has("open_finance_staged_transactions");

  const [userCategories, userSubcategories] = await Promise.all([
    db
      .select({
        id: categories.id,
        name: categories.name,
        type: categories.type,
        icon: categories.icon,
      })
      .from(categories)
      .where(eq(categories.userId, userId))
      .orderBy(asc(categories.name)),
    db
      .select({
        id: subcategories.id,
        categoryId: subcategories.categoryId,
        name: subcategories.name,
      })
      .from(subcategories)
      .where(eq(subcategories.userId, userId))
      .orderBy(asc(subcategories.name)),
  ]);

  if (!hasCore) {
    return {
      targetKind: parsed.data.kind,
      targetId: parsed.data.id,
      targetName,
      isConfigured: configured,
      tablesReady: false,
      links: [],
      userCategories,
      userSubcategories,
      stagedTransactions: [],
      stagedCounts: { pending: 0, approved: 0, ignored: 0 },
    };
  }

  const linkCondition =
    parsed.data.kind === "account"
      ? eq(openFinanceAccountLinks.localAccountId, parsed.data.id)
      : eq(openFinanceAccountLinks.localCreditCardId, parsed.data.id);

  const [targetLinks, conns] = await Promise.all([
    db
      .select()
      .from(openFinanceAccountLinks)
      .where(and(eq(openFinanceAccountLinks.userId, userId), linkCondition)),
    db
      .select({
        id: openFinanceConnections.id,
        institutionName: openFinanceConnections.institutionName,
      })
      .from(openFinanceConnections)
      .where(eq(openFinanceConnections.userId, userId)),
  ]);

  const institutionByConnectionId = new Map(conns.map((c) => [c.id, c.institutionName]));
  const scopedLinks = targetLinks.map((link) => ({
    id: link.id,
    connectionId: link.connectionId,
    institutionName: institutionByConnectionId.get(link.connectionId) ?? "Open Finance",
    externalAccountName: link.externalAccountName,
    externalAccountType: link.externalAccountType,
    lastSyncedAt: link.lastSyncedAt ? link.lastSyncedAt.toISOString() : null,
  }));

  const stagedCounts = { pending: 0, approved: 0, ignored: 0 };
  let stagedTransactions: StagedTransactionView[] = [];

  if (hasStaging && targetLinks.length > 0) {
    const targetLinkIds = targetLinks.map((l) => l.id);

    const [stagedRows, countRows] = await Promise.all([
      db
        .select()
        .from(openFinanceStagedTransactions)
        .where(
          and(
            eq(openFinanceStagedTransactions.userId, userId),
            inArray(openFinanceStagedTransactions.accountLinkId, targetLinkIds),
          ),
        )
        .orderBy(desc(openFinanceStagedTransactions.launchDate), desc(openFinanceStagedTransactions.createdAt))
        .limit(300),
      db
        .select({
          reviewStatus: openFinanceStagedTransactions.reviewStatus,
          count: sql<number>`count(*)::int`,
        })
        .from(openFinanceStagedTransactions)
        .where(
          and(
            eq(openFinanceStagedTransactions.userId, userId),
            inArray(openFinanceStagedTransactions.accountLinkId, targetLinkIds),
          ),
        )
        .groupBy(openFinanceStagedTransactions.reviewStatus),
    ]);

    for (const c of countRows) {
      if (c.reviewStatus === "pending") stagedCounts.pending = c.count;
      else if (c.reviewStatus === "approved") stagedCounts.approved = c.count;
      else if (c.reviewStatus === "ignored") stagedCounts.ignored = c.count;
    }

    const linkById = new Map(
      targetLinks.map((l) => [
        l.id,
        {
          localAccountId: l.localAccountId,
          localCreditCardId: l.localCreditCardId,
          externalAccountName: l.externalAccountName,
          externalAccountType: l.externalAccountType,
        },
      ]),
    );
    const localAccountNameById = new Map<number, string>();
    const localCardNameById = new Map<number, string>();
    if (parsed.data.kind === "account") {
      localAccountNameById.set(parsed.data.id, targetName);
    } else {
      localCardNameById.set(parsed.data.id, targetName);
    }

    stagedTransactions = await buildStagedTransactionViews({
      userId,
      stagedRows,
      institutionByConnectionId,
      linkById,
      localAccountNameById,
      localCardNameById,
    });
  }

  return {
    targetKind: parsed.data.kind,
    targetId: parsed.data.id,
    targetName,
    isConfigured: configured,
    tablesReady,
    links: scopedLinks,
    userCategories,
    userSubcategories,
    stagedTransactions,
    stagedCounts,
  };
}

export async function syncScopedOpenFinanceTarget(input: {
  kind: "account" | "credit_card";
  id: number;
  daysBack?: number;
}): Promise<
  | { success: true; stagedNewCount: number; skippedExistingCount: number }
  | { success: false; error: string }
> {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return { success: false, error: "Não autorizado." };
    }

    if (!isPluggyConfigured()) {
      return {
        success: false,
        error: "Credenciais do Pluggy não configuradas no ambiente.",
      };
    }

    const parsed = syncScopedTargetSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Parâmetros inválidos para sincronização." };
    }

    const { tablesReady } = await checkOpenFinanceTables();
    if (!tablesReady) {
      return {
        success: false,
        error: "Atualize as tabelas do Open Finance em /import antes de sincronizar.",
      };
    }

    const linkCondition =
      parsed.data.kind === "account"
        ? eq(openFinanceAccountLinks.localAccountId, parsed.data.id)
        : eq(openFinanceAccountLinks.localCreditCardId, parsed.data.id);

    const linkedRows = await db
      .select({ connectionId: openFinanceAccountLinks.connectionId })
      .from(openFinanceAccountLinks)
      .where(and(eq(openFinanceAccountLinks.userId, userId), linkCondition));

    const connectionIds = Array.from(new Set(linkedRows.map((r) => r.connectionId)));
    if (connectionIds.length === 0) {
      return { success: false, error: "Esta conta/cartão não está vinculada ao Open Finance." };
    }

    let stagedNewCount = 0;
    let skippedExistingCount = 0;

    for (const connectionId of connectionIds) {
      const res = await syncPluggyConnection(userId, connectionId, { daysBack: parsed.data.daysBack });
      stagedNewCount += res.stagedNewCount;
      skippedExistingCount += res.skippedExistingCount;
    }

    revalidateFinancePaths();
    if (parsed.data.kind === "credit_card") {
      revalidatePath(`/credit-cards/${parsed.data.id}`);
    }

    return {
      success: true,
      stagedNewCount,
      skippedExistingCount,
    };
  } catch (error) {
    console.error("Error syncing scoped Open Finance target:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Falha ao buscar lançamentos do Open Finance."),
    };
  }
}

