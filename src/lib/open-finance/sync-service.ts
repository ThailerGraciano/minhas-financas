import { db } from "@/db";
import {
  accounts,
  categories,
  creditCards,
  openFinanceAccountLinks,
  openFinanceConnections,
  settings,
  transactions,
  users,
} from "@/db/schema";
import {
  classifyPluggyTransaction,
  extractCreditCardSettings,
  mapPluggyAccountTypeToLocal,
  type MappedPluggyTransaction,
  type UserCategoryOption,
} from "@/lib/open-finance/mapper";
import { getPluggyClient } from "@/lib/open-finance/pluggy-client";
import { format, subDays } from "date-fns";
import { and, eq } from "drizzle-orm";
import type { Account, Item } from "pluggy-sdk";

const INSERT_CHUNK_SIZE = 200;
const DEFAULT_SYNC_DAYS_BACK = 90;
const INCREMENTAL_OVERLAP_DAYS = 5;

export interface SyncConnectionResult {
  connectionId: string;
  institutionName: string;
  accountsSynced: number;
  importedCount: number;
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

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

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

  const localAccounts = await db.select().from(accounts).where(eq(accounts.userId, userId));
  const localCards = await db.select().from(creditCards).where(eq(creditCards.userId, userId));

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

    const candidateName = `${connection.institutionName} - ${extName}`.slice(0, 255);
    const normalizedCandidate = normalizeName(candidateName);
    const normalizedExt = normalizeName(extName);

    let localAccountId: number | null = null;
    let localCreditCardId: number | null = null;

    if (extAcc.type === "BANK") {
      const matchedAccount = localAccounts.find((acc) => {
        const normAcc = normalizeName(acc.name);
        return normAcc === normalizedCandidate || normAcc === normalizedExt;
      });

      if (matchedAccount) {
        localAccountId = matchedAccount.id;
      } else {
        const initialBalance = knownBalance ?? "0.00";
        const [createdAccount] = await db
          .insert(accounts)
          .values({
            userId,
            name: candidateName,
            type: mapPluggyAccountTypeToLocal(extAcc.subtype),
            currentBalance: initialBalance,
          })
          .returning();

        localAccounts.push(createdAccount);
        localAccountId = createdAccount.id;
      }
    } else if (extAcc.type === "CREDIT") {
      const matchedCard = localCards.find((card) => {
        const normCard = normalizeName(card.name);
        return normCard === normalizedCandidate || normCard === normalizedExt;
      });

      if (matchedCard) {
        localCreditCardId = matchedCard.id;
      } else {
        const ccSettings = extractCreditCardSettings(extAcc.creditData);
        const [createdCard] = await db
          .insert(creditCards)
          .values({
            userId,
            name: candidateName,
            creditLimit: ccSettings.creditLimit,
            closingDay: ccSettings.closingDay,
            dueDay: ccSettings.dueDay,
          })
          .returning();

        localCards.push(createdCard);
        localCreditCardId = createdCard.id;
      }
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
        localAccountId,
        localCreditCardId,
        syncEnabled: true,
        syncBalance: true,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    linkByExternalId.set(extAcc.id, createdLink);
    results.push(createdLink);
  }

  return results;
}

async function ensureFallbackCategories(userId: string): Promise<{
  userCategories: UserCategoryOption[];
  fallbackExpenseCategoryId: number;
  fallbackIncomeCategoryId: number;
}> {
  const existing = await db
    .select({
      id: categories.id,
      name: categories.name,
      type: categories.type,
    })
    .from(categories)
    .where(eq(categories.userId, userId));

  const list: UserCategoryOption[] = [...existing];

  let fallbackExpense = list.find(
    (c) => c.type === "expense" && normalizeName(c.name) === "open finance",
  );
  if (!fallbackExpense) {
    const [created] = await db
      .insert(categories)
      .values({
        userId,
        name: "Open Finance",
        type: "expense",
        icon: "Landmark",
        isPredictable: false,
      })
      .returning({
        id: categories.id,
        name: categories.name,
        type: categories.type,
      });
    fallbackExpense = created;
    list.push(created);
  }

  let fallbackIncome = list.find(
    (c) => c.type === "income" && normalizeName(c.name) === "open finance",
  );
  if (!fallbackIncome) {
    const [created] = await db
      .insert(categories)
      .values({
        userId,
        name: "Open Finance",
        type: "income",
        icon: "Landmark",
        isPredictable: false,
      })
      .returning({
        id: categories.id,
        name: categories.name,
        type: categories.type,
      });
    fallbackIncome = created;
    list.push(created);
  }

  return {
    userCategories: list,
    fallbackExpenseCategoryId: fallbackExpense.id,
    fallbackIncomeCategoryId: fallbackIncome.id,
  };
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

  const { userCategories, fallbackExpenseCategoryId, fallbackIncomeCategoryId } =
    await ensureFallbackCategories(userId);

  const links = await db
    .select()
    .from(openFinanceAccountLinks)
    .where(and(eq(openFinanceAccountLinks.connectionId, connection.id), eq(openFinanceAccountLinks.userId, userId)));

  const userCards = await db.select().from(creditCards).where(eq(creditCards.userId, userId));
  const cardById = new Map(userCards.map((card) => [card.id, card]));
  const externalAccountById = new Map(accountsPage.results.map((acc) => [acc.id, acc]));

  const daysBack = options?.daysBack && options.daysBack > 0 ? options.daysBack : DEFAULT_SYNC_DAYS_BACK;
  const now = new Date();

  let accountsSynced = 0;
  let importedCount = 0;
  let skippedExistingCount = 0;
  let skippedUnsupportedCount = 0;

  for (const link of links) {
    if (!link.syncEnabled) continue;
    if (link.localAccountId === null && link.localCreditCardId === null) continue;

    const extAcc = externalAccountById.get(link.externalAccountId);
    const fromDate = link.lastSyncedAt
      ? subDays(link.lastSyncedAt, INCREMENTAL_OVERLAP_DAYS)
      : subDays(now, daysBack);
    const dateFrom = format(fromDate, "yyyy-MM-dd");

    const pluggyTransactions = await pluggy.fetchAllTransactions(link.externalAccountId, {
      dateFrom,
    });

    const linkedCard = link.localCreditCardId !== null ? cardById.get(link.localCreditCardId) : undefined;
    const cardClosingDay = linkedCard?.closingDay ?? 25;
    const cardDueDay = linkedCard?.dueDay ?? 10;
    const externalAccountType = link.externalAccountType === "CREDIT" ? "CREDIT" : "BANK";

    const mappedRows: MappedPluggyTransaction[] = [];
    const seenHashes = new Set<string>();

    for (const rawTx of pluggyTransactions) {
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
        fallbackExpenseCategoryId,
        fallbackIncomeCategoryId,
      });

      if (classified.action === "skip") {
        skippedUnsupportedCount += 1;
        continue;
      }

      if (seenHashes.has(classified.transaction.importHash)) {
        continue;
      }
      seenHashes.add(classified.transaction.importHash);
      mappedRows.push(classified.transaction);
    }

    let insertedForAccount = 0;

    await db.transaction(async (tx) => {
      for (let i = 0; i < mappedRows.length; i += INSERT_CHUNK_SIZE) {
        const chunk = mappedRows.slice(i, i + INSERT_CHUNK_SIZE);
        const inserted = await tx
          .insert(transactions)
          .values(chunk)
          .onConflictDoNothing({ target: transactions.importHash })
          .returning({ id: transactions.id });

        insertedForAccount += inserted.length;
      }

      if (
        externalAccountType === "BANK" &&
        link.syncBalance &&
        link.localAccountId !== null &&
        extAcc &&
        typeof extAcc.balance === "number" &&
        Number.isFinite(extAcc.balance)
      ) {
        await tx
          .update(accounts)
          .set({ currentBalance: extAcc.balance.toFixed(2) })
          .where(and(eq(accounts.id, link.localAccountId), eq(accounts.userId, userId)));
      }

      if (
        externalAccountType === "CREDIT" &&
        link.syncBalance &&
        link.localCreditCardId !== null &&
        extAcc?.creditData?.creditLimit !== null &&
        extAcc?.creditData?.creditLimit !== undefined &&
        Number.isFinite(extAcc.creditData.creditLimit)
      ) {
        await tx
          .update(creditCards)
          .set({ creditLimit: Math.max(0, extAcc.creditData.creditLimit).toFixed(2) })
          .where(and(eq(creditCards.id, link.localCreditCardId), eq(creditCards.userId, userId)));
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
    importedCount += insertedForAccount;
    skippedExistingCount += mappedRows.length - insertedForAccount;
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
    importedCount,
    skippedExistingCount,
    skippedUnsupportedCount,
    syncedAt: now.toISOString(),
  };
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
