"use server";

import { auth } from "@/auth";
import { db } from "@/db";
import {
  accounts,
  categories,
  creditCards,
  openFinanceAccountLinks,
  openFinanceConnections,
  settings,
  transactions,
} from "@/db/schema";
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
  registerPluggyConnection,
  syncPluggyConnection,
  type SyncConnectionResult,
} from "@/lib/open-finance/sync-service";
import { format, subDays } from "date-fns";
import { and, asc, desc, eq, inArray, like, sql } from "drizzle-orm";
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
  importedTransactions: ImportedPluggyTransactionView[];
  totalImportedTransactions: number;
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

const REQUIRED_OPEN_FINANCE_TABLES = ["open_finance_connections", "open_finance_account_links"] as const;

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
  revalidatePath("/transactions");
  revalidatePath("/");
}

async function checkOpenFinanceTables(): Promise<{
  tablesReady: boolean;
  missingTables: string[];
  error?: string;
}> {
  try {
    const rows = await db.execute<{ tablename: string }>(sql`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename IN ('open_finance_connections', 'open_finance_account_links')
    `);

    const existingSet = new Set(Array.from(rows).map((r) => r.tablename));
    const missingTables = REQUIRED_OPEN_FINANCE_TABLES.filter((tbl) => !existingSet.has(tbl));
    return {
      tablesReady: missingTables.length === 0,
      missingTables,
    };
  } catch (error) {
    console.error("Error checking Open Finance tables:", error);
    return {
      tablesReady: false,
      missingTables: [...REQUIRED_OPEN_FINANCE_TABLES],
      error: extractErrorMessage(error, "Falha ao verificar tabelas do Open Finance no banco."),
    };
  }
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
  const { tablesReady, missingTables } = tableCheck;

  let connections: OpenFinanceConnectionView[] = [];
  if (tablesReady) {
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
        .where(and(eq(transactions.userId, userId), like(transactions.importHash, "pluggy:%")))
        .orderBy(desc(transactions.launchDate), desc(transactions.id))
        .limit(200),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), like(transactions.importHash, "pluggy:%"))),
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
    });

    revalidatePath("/import");
    return { success: true };
  } catch (error) {
    console.error("Error ensuring Open Finance tables:", error);
    return {
      success: false,
      error: extractErrorMessage(error, "Erro ao criar tabelas do Open Finance no banco."),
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

    // Faturas de cartão (opcional / graceful fallback)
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

    // Empréstimos (opcional / graceful fallback)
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

    // Investimentos (opcional / graceful fallback)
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

    // Prévia de transações e classificação real sem gravar no banco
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
      const linkedCard = link?.localCreditCardId !== null && link?.localCreditCardId !== undefined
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
          ? "Open Finance (fallback)"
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

export async function syncAllOpenFinanceConnections(): Promise<
  | {
      success: true;
      totalConnections: number;
      syncedConnections: number;
      totalImported: number;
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
    let totalImported = 0;
    let totalSkippedExisting = 0;
    const errors: { connectionId: string; institutionName: string; message: string }[] = [];

    for (const conn of activeConnections) {
      try {
        const result = await syncPluggyConnection(userId, conn.id);
        syncedConnections += 1;
        totalImported += result.importedCount;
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
      totalImported,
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
          .select({ id: creditCards.id })
          .from(creditCards)
          .where(and(eq(creditCards.id, parsed.data.localCreditCardId), eq(creditCards.userId, userId)))
          .limit(1);
        if (!ownedCard) {
          return { success: false, error: "Cartão local não encontrado." };
        }
        nextLocalCreditCardId = ownedCard.id;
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
