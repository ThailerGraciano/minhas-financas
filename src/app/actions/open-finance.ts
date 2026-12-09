"use server";

import { auth } from "@/auth";
import { db } from "@/db";
import { accounts, creditCards, openFinanceAccountLinks, openFinanceConnections } from "@/db/schema";
import { isPluggyConfigured, getPluggyClient, shouldIncludePluggySandbox } from "@/lib/open-finance/pluggy-client";
import {
  registerPluggyConnection,
  syncPluggyConnection,
  type SyncConnectionResult,
} from "@/lib/open-finance/sync-service";
import { and, asc, desc, eq } from "drizzle-orm";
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
}

export interface LocalCreditCardOption {
  id: number;
  name: string;
  creditLimit: string;
  closingDay: number;
  dueDay: number;
}

export interface OpenFinanceOverviewData {
  isConfigured: boolean;
  includeSandbox: boolean;
  connections: OpenFinanceConnectionView[];
  localAccounts: LocalAccountOption[];
  localCreditCards: LocalCreditCardOption[];
}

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

function revalidateFinancePaths() {
  revalidatePath("/open-finance");
  revalidatePath("/accounts");
  revalidatePath("/credit-cards");
  revalidatePath("/transactions");
  revalidatePath("/");
}

export async function getOpenFinanceOverview(): Promise<OpenFinanceOverviewData> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    throw new Error("Unauthorized");
  }

  const [rawConnections, localAccounts, localCreditCards] = await Promise.all([
    db.query.openFinanceConnections.findMany({
      where: eq(openFinanceConnections.userId, userId),
      with: {
        accountLinks: {
          orderBy: [asc(openFinanceAccountLinks.externalAccountType), asc(openFinanceAccountLinks.externalAccountName)],
        },
      },
      orderBy: [desc(openFinanceConnections.createdAt)],
    }),
    db
      .select({
        id: accounts.id,
        name: accounts.name,
        type: accounts.type,
        currentBalance: accounts.currentBalance,
      })
      .from(accounts)
      .where(eq(accounts.userId, userId))
      .orderBy(asc(accounts.name)),
    db
      .select({
        id: creditCards.id,
        name: creditCards.name,
        creditLimit: creditCards.creditLimit,
        closingDay: creditCards.closingDay,
        dueDay: creditCards.dueDay,
      })
      .from(creditCards)
      .where(eq(creditCards.userId, userId))
      .orderBy(asc(creditCards.name)),
  ]);

  const connections: OpenFinanceConnectionView[] = rawConnections.map((conn) => ({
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

  return {
    isConfigured: isPluggyConfigured(),
    includeSandbox: shouldIncludePluggySandbox(),
    connections,
    localAccounts,
    localCreditCards,
  };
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
      error: error instanceof Error ? error.message : "Erro ao conectar instituição via Pluggy.",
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
      error: error instanceof Error ? error.message : "Falha ao sincronizar conexão.",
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
          message: err instanceof Error ? err.message : "Erro ao sincronizar",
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
      error: error instanceof Error ? error.message : "Falha ao sincronizar conexões.",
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

    revalidatePath("/open-finance");
    revalidatePath("/accounts");
    revalidatePath("/credit-cards");

    return { success: true };
  } catch (error) {
    console.error("Error updating account link mapping:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro ao atualizar vínculo da conta.",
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

    revalidatePath("/open-finance");
    revalidatePath("/accounts");
    revalidatePath("/credit-cards");

    return { success: true };
  } catch (error) {
    console.error("Error disconnecting Open Finance connection:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro ao desconectar instituição.",
    };
  }
}
