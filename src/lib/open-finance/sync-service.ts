import { db } from "@/db";
import {
  categories,
  creditCards,
  openFinanceAccountLinks,
  openFinanceConnections,
  openFinanceStagedTransactions,
  settings,
  transactions,
  users,
} from "@/db/schema";
import { calculateCreditCardDueDate, getCompetencyMonth } from "@/lib/competency-utils";
import {
  classifyPluggyTransaction,
  extractCreditCardSettings,
  type UserCategoryOption,
} from "@/lib/open-finance/mapper";
import { getPluggyClient } from "@/lib/open-finance/pluggy-client";
import { format, parseISO, subDays } from "date-fns";
import { and, eq, inArray } from "drizzle-orm";
import type { Account, Item } from "pluggy-sdk";

const INSERT_CHUNK_SIZE = 200;
const DEFAULT_SYNC_DAYS_BACK = 90;
const INCREMENTAL_OVERLAP_DAYS = 5;

export interface SyncConnectionResult {
  connectionId: string;
  institutionName: string;
  accountsSynced: number;
  stagedNewCount: number;
  skippedExistingCount: number;
  skippedUnsupportedCount: number;
  syncedAt: string;
}

export type OpenFinanceConnectionRow = typeof openFinanceConnections.$inferSelect;
export type OpenFinanceAccountLinkRow = typeof openFinanceAccountLinks.$inferSelect;

export interface PluggyWebhookEventInput {
  event: string;
  eventId?: string;
  id?: string;
  itemId?: string;
  accountId?: string;
  triggeredBy?: string | null;
  error?: {
    code?: string;
    message?: string;
  };
}

type NewStagedTransaction = typeof openFinanceStagedTransactions.$inferInsert;

async function upsertConnectionMetadata(userId: string, item: Item): Promise<OpenFinanceConnectionRow> {
  const now = new Date();
  const institutionName = (item.connector?.name || "Instituição Open Finance").slice(0, 255);
  const institutionImageUrl = item.connector?.imageUrl ? item.connector.imageUrl.slice(0, 500) : null;
  const institutionPrimaryColor = item.connector?.primaryColor ? item.connector.primaryColor.slice(0, 32) : null;
  const lastErrorMessage = item.error?.message ? item.error.message.slice(0, 500) : null;
  const consentExpiresAt = item.consentExpiresAt ? new Date(item.consentExpiresAt) : null;

  const [existing] = await db
    .select()
    .from(openFinanceConnections)
    .where(and(eq(openFinanceConnections.userId, userId), eq(openFinanceConnections.externalItemId, item.id)))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(openFinanceConnections)
      .set({
        connectorId: item.connector?.id ?? existing.connectorId,
        institutionName,
        institutionImageUrl,
        institutionPrimaryColor,
        status: item.status || existing.status,
        executionStatus: item.executionStatus ?? existing.executionStatus,
        lastErrorMessage,
        consentExpiresAt,
        updatedAt: now,
      })
      .where(eq(openFinanceConnections.id, existing.id))
      .returning();

    return updated;
  }

  const [inserted] = await db
    .insert(openFinanceConnections)
    .values({
      userId,
      provider: "pluggy",
      externalItemId: item.id,
      connectorId: item.connector?.id ?? null,
      institutionName,
      institutionImageUrl,
      institutionPrimaryColor,
      status: item.status || "UPDATED",
      executionStatus: item.executionStatus ?? null,
      lastErrorMessage,
      consentExpiresAt,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return inserted;
}

/**
 * Registra ou atualiza os vínculos de contas/cartões externos do Pluggy.
 * NUNCA cria contas ou cartões locais automaticamente — o usuário aponta manualmente
 * qual conta/cartão local corresponde a cada conta/cartão do Open Finance.
 */
async function upsertExternalAccountLinks(
  userId: string,
  connection: OpenFinanceConnectionRow,
  externalAccounts: Account[],
): Promise<OpenFinanceAccountLinkRow[]> {
  const now = new Date();
  const eligibleAccounts = externalAccounts.filter((acc) => acc.type === "BANK" || acc.type === "CREDIT");

  const existingLinks = await db
    .select()
    .from(openFinanceAccountLinks)
    .where(eq(openFinanceAccountLinks.userId, userId));

  const linkByExternalId = new Map<string, OpenFinanceAccountLinkRow>(
    existingLinks.map((link) => [link.externalAccountId, link]),
  );

  const results: OpenFinanceAccountLinkRow[] = [];

  for (const extAcc of eligibleAccounts) {
    const knownBalance =
      typeof extAcc.balance === "number" && Number.isFinite(extAcc.balance) ? extAcc.balance.toFixed(2) : null;
    const extName = (extAcc.name || extAcc.marketingName || "Conta").slice(0, 255);
    const extNumber = extAcc.number ? extAcc.number.slice(0, 120) : null;
    const extSubtype = extAcc.subtype ? extAcc.subtype.slice(0, 64) : null;
    const currencyCode = (extAcc.currencyCode || "BRL").slice(0, 10);

    const existing = linkByExternalId.get(extAcc.id);

    if (existing) {
      const [updated] = await db
        .update(openFinanceAccountLinks)
        .set({
          connectionId: connection.id,
          externalAccountName: extName,
          externalAccountType: extAcc.type,
          externalAccountSubtype: extSubtype,
          externalAccountNumber: extNumber,
          currencyCode,
          lastKnownBalance: knownBalance,
          updatedAt: now,
        })
        .where(eq(openFinanceAccountLinks.id, existing.id))
        .returning();

      results.push(updated);
      continue;
    }

    const [createdLink] = await db
      .insert(openFinanceAccountLinks)
      .values({
        userId,
        connectionId: connection.id,
        externalAccountId: extAcc.id,
        externalAccountName: extName,
        externalAccountType: extAcc.type,
        externalAccountSubtype: extSubtype,
        externalAccountNumber: extNumber,
        currencyCode,
        lastKnownBalance: knownBalance,
        localAccountId: null,
        localCreditCardId: null,
        syncEnabled: true,
        syncBalance: false,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    linkByExternalId.set(extAcc.id, createdLink);
    results.push(createdLink);
  }

  return results;
}

export async function registerPluggyConnection(
  userId: string,
  externalItemId: string,
): Promise<OpenFinanceConnectionRow> {
  const pluggy = getPluggyClient();
  const item = await pluggy.fetchItem(externalItemId);
  const accountsPage = await pluggy.fetchAccounts(externalItemId);

  const connection = await upsertConnectionMetadata(userId, item);
  await upsertExternalAccountLinks(userId, connection, accountsPage.results);

  return connection;
}

/**
 * Busca transações da API da Pluggy e grava APENAS na fila de revisão (`open_finance_staged_transactions`).
 * Nunca grava diretamente em `transactions`, nem altera saldos ou cria contas/cartões locais.
 */
export async function syncPluggyConnection(
  userId: string,
  connectionId: string,
  options?: { daysBack?: number },
): Promise<SyncConnectionResult> {
  const [connection] = await db
    .select()
    .from(openFinanceConnections)
    .where(and(eq(openFinanceConnections.id, connectionId), eq(openFinanceConnections.userId, userId)))
    .limit(1);

  if (!connection) {
    throw new Error("Conexão Open Finance não encontrada.");
  }

  const pluggy = getPluggyClient();
  const item = await pluggy.fetchItem(connection.externalItemId);
  const accountsPage = await pluggy.fetchAccounts(connection.externalItemId);

  const updatedConnection = await upsertConnectionMetadata(userId, item);
  await upsertExternalAccountLinks(userId, updatedConnection, accountsPage.results);

  const [appSettings] = await db.select().from(settings).where(eq(settings.userId, userId)).limit(1);
  const globalClosingDay = appSettings?.closingDay ?? 25;

  const userCategories: UserCategoryOption[] = await db
    .select({
      id: categories.id,
      name: categories.name,
      type: categories.type,
    })
    .from(categories)
    .where(eq(categories.userId, userId));

  const links = await db
    .select()
    .from(openFinanceAccountLinks)
    .where(and(eq(openFinanceAccountLinks.connectionId, connection.id), eq(openFinanceAccountLinks.userId, userId)));

  const userCards = await db.select().from(creditCards).where(eq(creditCards.userId, userId));
  const cardById = new Map(userCards.map((card) => [card.id, card]));
  const externalAccountById = new Map(accountsPage.results.map((acc) => [acc.id, acc]));

  const explicitDaysBack =
    typeof options?.daysBack === "number" && options.daysBack > 0 ? options.daysBack : null;
  const daysBack = explicitDaysBack ?? DEFAULT_SYNC_DAYS_BACK;
  const now = new Date();

  let accountsSynced = 0;
  let stagedNewCount = 0;
  let skippedExistingCount = 0;
  let skippedUnsupportedCount = 0;

  for (const link of links) {
    if (!link.syncEnabled) continue;

    const extAcc = externalAccountById.get(link.externalAccountId);
    const fromDate =
      explicitDaysBack !== null
        ? subDays(now, explicitDaysBack)
        : link.lastSyncedAt
          ? subDays(link.lastSyncedAt, INCREMENTAL_OVERLAP_DAYS)
          : subDays(now, daysBack);
    const dateFrom = format(fromDate, "yyyy-MM-dd");

    const pluggyTransactions = await pluggy.fetchAllTransactions(link.externalAccountId, {
      dateFrom,
    });

    const linkedCard = link.localCreditCardId !== null ? cardById.get(link.localCreditCardId) : undefined;
    const fallbackCardSettings = extractCreditCardSettings(extAcc?.creditData);
    const cardClosingDay = linkedCard?.closingDay ?? fallbackCardSettings.closingDay;
    const cardDueDay = linkedCard?.dueDay ?? fallbackCardSettings.dueDay;
    const externalAccountType = link.externalAccountType === "CREDIT" ? "CREDIT" : "BANK";

    const candidateRows: NewStagedTransaction[] = [];
    const seenExternalIds = new Set<string>();

    for (const rawTx of pluggyTransactions) {
      if (seenExternalIds.has(rawTx.id)) {
        continue;
      }
      seenExternalIds.add(rawTx.id);

      const classified = classifyPluggyTransaction({
        tx: rawTx,
        userId,
        externalAccountType,
        localAccountId: link.localAccountId,
        localCreditCardId: link.localCreditCardId,
        cardClosingDay,
        cardDueDay,
        globalClosingDay,
        userCategories,
        fallbackExpenseCategoryId: 0,
        fallbackIncomeCategoryId: 0,
      });

      if (classified.action === "skip") {
        skippedUnsupportedCount += 1;
        continue;
      }

      const mapped = classified.transaction;
      const rawDesc = (rawTx.description || rawTx.descriptionRaw || "Transação Open Finance")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 255);

      candidateRows.push({
        userId,
        connectionId: connection.id,
        accountLinkId: link.id,
        externalTransactionId: rawTx.id,
        importHash: mapped.importHash,
        rawDescription: rawDesc || "Transação Open Finance",
        editedDescription: mapped.description,
        type: mapped.type,
        amount: mapped.amount,
        launchDate: mapped.launchDate,
        dueDate: mapped.dueDate,
        competencyMonth: mapped.competencyMonth,
        invoiceMonth: mapped.invoiceMonth,
        txStatus: mapped.status,
        pluggyCategory: rawTx.category ? rawTx.category.slice(0, 255) : null,
        suggestedCategoryId: mapped.categoryId > 0 ? mapped.categoryId : null,
        suggestedSubcategoryId: null,
        installmentCurrent: mapped.installmentCurrent,
        installmentTotal: mapped.installmentTotal,
        reviewStatus: "pending",
        approvedTransactionId: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Filtra itens cujo importHash já foi aprovado/importado anteriormente na tabela real `transactions`
    const existingImportHashes = new Set<string>();
    const hashes = candidateRows.map((row) => row.importHash);
    for (let i = 0; i < hashes.length; i += INSERT_CHUNK_SIZE) {
      const chunk = hashes.slice(i, i + INSERT_CHUNK_SIZE);
      const found = await db
        .select({ importHash: transactions.importHash })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), inArray(transactions.importHash, chunk)));

      for (const row of found) {
        if (row.importHash) {
          existingImportHashes.add(row.importHash);
        }
      }
    }

    const toStage = candidateRows.filter((row) => !existingImportHashes.has(row.importHash));
    const alreadyApprovedCount = candidateRows.length - toStage.length;
    let insertedForLink = 0;

    await db.transaction(async (tx) => {
      for (let i = 0; i < toStage.length; i += INSERT_CHUNK_SIZE) {
        const chunk = toStage.slice(i, i + INSERT_CHUNK_SIZE);
        const inserted = await tx
          .insert(openFinanceStagedTransactions)
          .values(chunk)
          .onConflictDoNothing({
            target: [openFinanceStagedTransactions.userId, openFinanceStagedTransactions.externalTransactionId],
          })
          .returning({ id: openFinanceStagedTransactions.id });

        insertedForLink += inserted.length;
      }

      const latestBalance =
        extAcc && typeof extAcc.balance === "number" && Number.isFinite(extAcc.balance)
          ? extAcc.balance.toFixed(2)
          : link.lastKnownBalance;

      await tx
        .update(openFinanceAccountLinks)
        .set({
          lastKnownBalance: latestBalance,
          lastSyncedAt: now,
          updatedAt: now,
        })
        .where(and(eq(openFinanceAccountLinks.id, link.id), eq(openFinanceAccountLinks.userId, userId)));
    });

    accountsSynced += 1;
    stagedNewCount += insertedForLink;
    skippedExistingCount += alreadyApprovedCount + (toStage.length - insertedForLink);
  }

  await db
    .update(openFinanceConnections)
    .set({
      lastSyncedAt: now,
      status: item.status || updatedConnection.status,
      executionStatus: item.executionStatus ?? updatedConnection.executionStatus,
      lastErrorMessage: item.error?.message ? item.error.message.slice(0, 500) : null,
      updatedAt: now,
    })
    .where(and(eq(openFinanceConnections.id, connection.id), eq(openFinanceConnections.userId, userId)));

  return {
    connectionId: connection.id,
    institutionName: updatedConnection.institutionName,
    accountsSynced,
    stagedNewCount,
    skippedExistingCount,
    skippedUnsupportedCount,
    syncedAt: now.toISOString(),
  };
}

export async function recalculatePendingStagedDatesForLink(
  userId: string,
  accountLinkId: string,
  cardClosingDay: number,
  cardDueDay: number,
): Promise<void> {
  const [appSettings] = await db.select().from(settings).where(eq(settings.userId, userId)).limit(1);
  const globalClosingDay = appSettings?.closingDay ?? 25;

  const pendingRows = await db
    .select({
      id: openFinanceStagedTransactions.id,
      launchDate: openFinanceStagedTransactions.launchDate,
    })
    .from(openFinanceStagedTransactions)
    .where(
      and(
        eq(openFinanceStagedTransactions.userId, userId),
        eq(openFinanceStagedTransactions.accountLinkId, accountLinkId),
        eq(openFinanceStagedTransactions.reviewStatus, "pending"),
        eq(openFinanceStagedTransactions.type, "credit_card_expense"),
      ),
    );

  if (pendingRows.length === 0) return;

  const now = new Date();
  await db.transaction(async (tx) => {
    for (const row of pendingRows) {
      const dueDateObj = calculateCreditCardDueDate(parseISO(row.launchDate), cardClosingDay, cardDueDay);
      const dueDate = format(dueDateObj, "yyyy-MM-dd");
      const invoiceMonth = format(dueDateObj, "yyyy-MM");
      const competencyMonth = getCompetencyMonth(dueDateObj, globalClosingDay);

      await tx
        .update(openFinanceStagedTransactions)
        .set({
          dueDate,
          invoiceMonth,
          competencyMonth,
          updatedAt: now,
        })
        .where(and(eq(openFinanceStagedTransactions.id, row.id), eq(openFinanceStagedTransactions.userId, userId)));
    }
  });
}

async function autoRegisterConnectionByItemId(itemId: string): Promise<OpenFinanceConnectionRow[]> {
  const pluggy = getPluggyClient();
  const item = await pluggy.fetchItem(itemId);
  if (!item.clientUserId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.clientUserId)) {
    return [];
  }

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, item.clientUserId))
    .limit(1);

  if (!existingUser) {
    return [];
  }

  const registered = await registerPluggyConnection(existingUser.id, itemId);
  return [registered];
}

export async function handleItemCreated(itemId: string): Promise<{ handled: boolean; reason?: string }> {
  const existing = await db
    .select()
    .from(openFinanceConnections)
    .where(eq(openFinanceConnections.externalItemId, itemId));

  if (existing.length === 0) {
    const autoRegistered = await autoRegisterConnectionByItemId(itemId);
    if (autoRegistered.length === 0) {
      return { handled: false, reason: "connection_not_found" };
    }
    return { handled: true };
  }

  for (const conn of existing) {
    await registerPluggyConnection(conn.userId, conn.externalItemId);
  }

  return { handled: true };
}

export async function handleItemUpdated(itemId: string): Promise<{ handled: boolean; reason?: string }> {
  let matchingConnections = await db
    .select()
    .from(openFinanceConnections)
    .where(eq(openFinanceConnections.externalItemId, itemId));

  if (matchingConnections.length === 0) {
    matchingConnections = await autoRegisterConnectionByItemId(itemId);
  }

  if (matchingConnections.length === 0) {
    return { handled: false, reason: "connection_not_found" };
  }

  for (const conn of matchingConnections) {
    await syncPluggyConnection(conn.userId, conn.id);
  }

  return { handled: true };
}

export async function handleItemError(
  itemId: string,
  error?: { code?: string; message?: string },
): Promise<{ handled: boolean; reason?: string }> {
  const matchingConnections = await db
    .select()
    .from(openFinanceConnections)
    .where(eq(openFinanceConnections.externalItemId, itemId));

  if (matchingConnections.length === 0) {
    return { handled: false, reason: "connection_not_found" };
  }

  const message = (error?.message || error?.code || "Erro na sincronização").slice(0, 500);
  const now = new Date();

  for (const conn of matchingConnections) {
    await db
      .update(openFinanceConnections)
      .set({
        status: "LOGIN_ERROR",
        lastErrorMessage: message,
        updatedAt: now,
      })
      .where(eq(openFinanceConnections.id, conn.id));
  }

  return { handled: true };
}

export async function handleItemStatusChange(
  itemId: string,
  status: string,
  lastErrorMessage?: string | null,
): Promise<{ handled: boolean; reason?: string }> {
  const matchingConnections = await db
    .select()
    .from(openFinanceConnections)
    .where(eq(openFinanceConnections.externalItemId, itemId));

  if (matchingConnections.length === 0) {
    return { handled: false, reason: "connection_not_found" };
  }

  const now = new Date();

  for (const conn of matchingConnections) {
    await db
      .update(openFinanceConnections)
      .set({
        status,
        ...(lastErrorMessage !== undefined ? { lastErrorMessage } : {}),
        updatedAt: now,
      })
      .where(eq(openFinanceConnections.id, conn.id));
  }

  return { handled: true };
}

export async function handlePluggyWebhookEvent(payload: PluggyWebhookEventInput): Promise<{
  handled: boolean;
  reason?: string;
}> {
  const { event, itemId } = payload;

  if (!itemId) {
    return { handled: false, reason: "no_item_id" };
  }

  switch (event) {
    case "item/created":
      return handleItemCreated(itemId);
    case "item/updated":
    case "transactions/created":
    case "transactions/updated":
      return handleItemUpdated(itemId);
    case "item/error":
      return handleItemError(itemId, payload.error);
    case "item/waiting_user_input":
      return handleItemStatusChange(itemId, "WAITING_USER_INPUT");
    case "item/waiting_user_action":
      return handleItemStatusChange(itemId, "WAITING_USER_ACTION");
    case "item/login_succeeded":
      return handleItemStatusChange(itemId, "UPDATING", null);
    case "item/deleted":
      return handleItemStatusChange(itemId, "DELETED", "Conexão removida no Pluggy.");
    default:
      return { handled: false, reason: "unsupported_event" };
  }
}
