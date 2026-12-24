import { MuseHttpError } from "@/lib/muse/http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const serviceMocks = vi.hoisted(() => ({
  listAccountsForUser: vi.fn(),
  listCreditCardsForUser: vi.fn(),
  listCategoriesForUser: vi.fn(),
  getFinancialSummaryForUser: vi.fn(),
  listTransactionsForUser: vi.fn(),
  getTransactionByIdForUser: vi.fn(),
  createTransactionForUser: vi.fn(),
  updateTransactionForUser: vi.fn(),
  deleteTransactionForUser: vi.fn(),
  listMarketReceiptsForUser: vi.fn(),
  getMarketReceiptByIdForUser: vi.fn(),
  createMarketReceiptForUser: vi.fn(),
  deleteMarketReceiptForUser: vi.fn(),
}));

vi.mock("@/lib/muse/service", () => serviceMocks);

import { GET as getAccounts } from "@/app/api/muse/accounts/route";
import { GET as getCategories } from "@/app/api/muse/categories/route";
import { GET as getCreditCards } from "@/app/api/muse/credit-cards/route";
import {
  DELETE as deleteMarketReceipt,
  GET as getMarketReceipt,
} from "@/app/api/muse/market/receipts/[id]/route";
import { GET as listMarketReceipts, POST as postMarketReceipt } from "@/app/api/muse/market/receipts/route";
import { GET as getOpenApi } from "@/app/api/muse/openapi.json/route";
import { GET as getSummary } from "@/app/api/muse/summary/route";
import {
  DELETE as deleteTransaction,
  GET as getTransaction,
  PATCH as patchTransaction,
} from "@/app/api/muse/transactions/[id]/route";
import { GET as listTransactions, POST as postTransaction } from "@/app/api/muse/transactions/route";

const TEST_API_KEY = "test_muse_key_123";
const TEST_USER_ID = "123e4567-e89b-12d3-a456-426614174000";
const TEST_RECEIPT_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    Authorization: `Bearer ${TEST_API_KEY}`,
    ...extra,
  };
}

describe("muse route handlers", () => {
  beforeEach(() => {
    vi.stubEnv("MUSE_API_KEY", TEST_API_KEY);
    vi.stubEnv("MUSE_USER_ID", TEST_USER_ID);
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("serves OpenAPI spec publicly without auth", async () => {
    const res = await getOpenApi(new Request("https://financas.example.com/api/muse/openapi.json"));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { openapi: string; servers: Array<{ url: string }> };
    expect(json.openapi).toBe("3.1.0");
    expect(json.servers[0]?.url).toBe("https://financas.example.com");
  });

  it("enforces auth across protected routes", async () => {
    const req = new Request("https://financas.example.com/api/muse/accounts");
    const res = await getAccounts(req);
    expect(res.status).toBe(401);
    expect(serviceMocks.listAccountsForUser).not.toHaveBeenCalled();
  });

  it("returns 200 on read endpoints with valid auth", async () => {
    serviceMocks.listAccountsForUser.mockResolvedValue({ accounts: [], totalBalance: 0 });
    serviceMocks.listCreditCardsForUser.mockResolvedValue({
      competencyMonth: "2026-12",
      closingDay: 25,
      creditCards: [],
    });
    serviceMocks.listCategoriesForUser.mockResolvedValue({ categories: [] });
    serviceMocks.getFinancialSummaryForUser.mockResolvedValue({ competencyMonth: "2026-12" });
    serviceMocks.listTransactionsForUser.mockResolvedValue({ transactions: [], count: 0, limit: 50, offset: 0 });
    serviceMocks.listMarketReceiptsForUser.mockResolvedValue({
      receipts: [],
      summary: { receiptsCount: 0, totalSpent: 0 },
    });

    expect(
      (await getAccounts(new Request("https://financas.example.com/api/muse/accounts", { headers: authHeaders() })))
        .status,
    ).toBe(200);
    expect(
      (
        await getCreditCards(
          new Request("https://financas.example.com/api/muse/credit-cards?month=2026-12", { headers: authHeaders() }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await getCategories(
          new Request("https://financas.example.com/api/muse/categories?type=expense", { headers: authHeaders() }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await getSummary(
          new Request("https://financas.example.com/api/muse/summary?month=2026-12", { headers: authHeaders() }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await listTransactions(
          new Request("https://financas.example.com/api/muse/transactions?limit=10", { headers: authHeaders() }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await listMarketReceipts(
          new Request("https://financas.example.com/api/muse/market/receipts?includeItems=true", {
            headers: authHeaders(),
          }),
        )
      ).status,
    ).toBe(200);
  });

  it("returns 400 on malformed JSON and 422 on schema validation failure", async () => {
    const badJsonRes = await postTransaction(
      new Request("https://financas.example.com/api/muse/transactions", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: "{bad-json",
      }),
    );
    expect(badJsonRes.status).toBe(400);

    const invalidPayloadRes = await postMarketReceipt(
      new Request("https://financas.example.com/api/muse/market/receipts", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          receipt: { storeName: "Mercado", date: "2026-12-24", items: [] },
        }),
      }),
    );
    expect(invalidPayloadRes.status).toBe(422);
  });

  it("returns 201 on create and 200 on idempotentReplay for transactions and market receipts", async () => {
    const txPayload = {
      type: "expense",
      description: "Mercado",
      amount: 50,
      accountId: 1,
      categoryId: 2,
      idempotencyKey: "tx-key-1",
    };

    serviceMocks.createTransactionForUser.mockResolvedValueOnce({
      idempotentReplay: false,
      transaction: { id: 10 },
      createdIds: [10],
    });
    const createdTxRes = await postTransaction(
      new Request("https://financas.example.com/api/muse/transactions", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(txPayload),
      }),
    );
    expect(createdTxRes.status).toBe(201);

    serviceMocks.createTransactionForUser.mockResolvedValueOnce({
      idempotentReplay: true,
      transaction: { id: 10 },
      createdIds: [10],
    });
    const replayTxRes = await postTransaction(
      new Request("https://financas.example.com/api/muse/transactions", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(txPayload),
      }),
    );
    expect(replayTxRes.status).toBe(200);

    const receiptPayload = {
      receipt: {
        storeName: "Supermercado",
        date: "2026-12-24",
        items: [
          {
            description: "Leite",
            quantity: 2,
            unit_measure: "UN",
            category: "Bebidas",
            unit_price: 5,
            original_price: 10,
            discount_amount: 0,
            net_price: 10,
          },
        ],
      },
      transactionIds: [10],
    };

    serviceMocks.createMarketReceiptForUser.mockResolvedValueOnce({
      idempotentReplay: false,
      receiptId: TEST_RECEIPT_ID,
      storeName: "Supermercado",
      date: "2026-12-24",
      totalAmount: 10,
      itemsCount: 1,
      linkedTransactionIds: [10],
      createdTransactionId: null,
      createdTransactionIds: [],
    });
    const createdReceiptRes = await postMarketReceipt(
      new Request("https://financas.example.com/api/muse/market/receipts", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(receiptPayload),
      }),
    );
    expect(createdReceiptRes.status).toBe(201);

    serviceMocks.createMarketReceiptForUser.mockResolvedValueOnce({
      idempotentReplay: true,
      receiptId: TEST_RECEIPT_ID,
      storeName: "Supermercado",
      date: "2026-12-24",
      totalAmount: 10,
      itemsCount: 1,
      linkedTransactionIds: [10],
      createdTransactionId: 10,
      createdTransactionIds: [10],
    });
    const replayReceiptRes = await postMarketReceipt(
      new Request("https://financas.example.com/api/muse/market/receipts", {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(receiptPayload),
      }),
    );
    expect(replayReceiptRes.status).toBe(200);
  });

  it("handles dynamic route params, PATCH/DELETE, and propagates MuseHttpError(404)", async () => {
    const invalidIdRes = await getTransaction(
      new Request("https://financas.example.com/api/muse/transactions/abc", { headers: authHeaders() }),
      { params: Promise.resolve({ id: "abc" }) },
    );
    expect(invalidIdRes.status).toBe(400);

    serviceMocks.getTransactionByIdForUser.mockRejectedValueOnce(new MuseHttpError(404, "Transação não encontrada."));
    const notFoundTxRes = await getTransaction(
      new Request("https://financas.example.com/api/muse/transactions/99", { headers: authHeaders() }),
      { params: Promise.resolve({ id: "99" }) },
    );
    expect(notFoundTxRes.status).toBe(404);

    serviceMocks.updateTransactionForUser.mockResolvedValueOnce({ id: 99, status: "paid" });
    const patchRes = await patchTransaction(
      new Request("https://financas.example.com/api/muse/transactions/99", {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ status: "paid" }),
      }),
      { params: Promise.resolve({ id: "99" }) },
    );
    expect(patchRes.status).toBe(200);

    serviceMocks.deleteTransactionForUser.mockResolvedValueOnce({ deletedIds: [99] });
    const delTxRes = await deleteTransaction(
      new Request("https://financas.example.com/api/muse/transactions/99?mode=future", {
        method: "DELETE",
        headers: authHeaders(),
      }),
      { params: Promise.resolve({ id: "99" }) },
    );
    expect(delTxRes.status).toBe(200);
    expect(serviceMocks.deleteTransactionForUser).toHaveBeenCalledWith(TEST_USER_ID, 99, "future");

    const invalidReceiptIdRes = await getMarketReceipt(
      new Request("https://financas.example.com/api/muse/market/receipts/not-a-uuid", { headers: authHeaders() }),
      { params: Promise.resolve({ id: "not-a-uuid" }) },
    );
    expect(invalidReceiptIdRes.status).toBe(400);

    serviceMocks.getMarketReceiptByIdForUser.mockRejectedValueOnce(new MuseHttpError(404, "Cupom não encontrado."));
    const notFoundReceiptRes = await getMarketReceipt(
      new Request(`https://financas.example.com/api/muse/market/receipts/${TEST_RECEIPT_ID}`, {
        headers: authHeaders(),
      }),
      { params: Promise.resolve({ id: TEST_RECEIPT_ID }) },
    );
    expect(notFoundReceiptRes.status).toBe(404);

    serviceMocks.deleteMarketReceiptForUser.mockResolvedValueOnce({
      deletedReceiptId: TEST_RECEIPT_ID,
      unlinkedTransactionIds: [10],
    });
    const delReceiptRes = await deleteMarketReceipt(
      new Request(`https://financas.example.com/api/muse/market/receipts/${TEST_RECEIPT_ID}`, {
        method: "DELETE",
        headers: authHeaders(),
      }),
      { params: Promise.resolve({ id: TEST_RECEIPT_ID }) },
    );
    expect(delReceiptRes.status).toBe(200);
  });
});
