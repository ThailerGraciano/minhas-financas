import { buildMuseImportHash } from "@/lib/muse/http";
import { buildMuseOpenApiSpec } from "@/lib/muse/openapi";
import {
  createMarketReceiptBodySchema,
  createTransactionBodySchema,
  MARKET_ITEM_CATEGORIES,
  parseReceiptDate,
} from "@/lib/muse/schemas";
import { describe, expect, it } from "vitest";

const VALID_RECEIPT_ITEM = {
  description: "Arroz Tipo 1 5kg",
  quantity: 1,
  unit_measure: "UN",
  category: "Mercearia" as const,
  unit_price: 29.9,
  original_price: 29.9,
  discount_amount: 0,
  net_price: 29.9,
};

const VALID_RECEIPT = {
  storeName: "Supermercado Exemplo",
  date: "2026-12-24",
  items: [VALID_RECEIPT_ITEM],
};

describe("muse schemas and helpers", () => {
  it("validates createTransactionBodySchema across all 4 types and installments", () => {
    const income = createTransactionBodySchema.parse({
      type: "income",
      description: "Salário",
      amount: "5000.50",
      accountId: 1,
      categoryId: 2,
      launchDate: "2026-12-05",
    });
    expect(income.amount).toBe(5000.5);

    const expense = createTransactionBodySchema.parse({
      type: "expense",
      description: "Aluguel",
      amount: 1800,
      accountId: 1,
      categoryId: 3,
      subcategoryId: 7,
      dueDate: "2026-12-10",
      status: "pending",
    });
    expect(expense.status).toBe("pending");

    const card = createTransactionBodySchema.parse({
      type: "credit_card_expense",
      description: "Notebook",
      amount: 3000,
      creditCardId: 4,
      categoryId: 8,
      installmentTotal: 6,
      currentInstallment: 1,
      isTotalAmount: true,
    });
    expect(card.installmentTotal).toBe(6);

    const transfer = createTransactionBodySchema.parse({
      type: "transfer",
      description: "Reserva mensal",
      amount: 500,
      accountId: 1,
      destinationAccountId: 2,
    });
    expect(transfer.destinationAccountId).toBe(2);
  });

  it("rejects invalid dates and cross-field mismatches in createTransactionBodySchema", () => {
    expect(
      createTransactionBodySchema.safeParse({
        type: "expense",
        description: "Teste",
        amount: 10,
        accountId: 1,
        categoryId: 2,
        dueDate: "2026-02-30",
      }).success,
    ).toBe(false);

    expect(
      createTransactionBodySchema.safeParse({
        type: "credit_card_expense",
        description: "Cartão sem id",
        amount: 10,
        categoryId: 2,
      }).success,
    ).toBe(false);

    expect(
      createTransactionBodySchema.safeParse({
        type: "transfer",
        description: "Mesma conta",
        amount: 10,
        accountId: 1,
        destinationAccountId: 1,
      }).success,
    ).toBe(false);

    expect(
      createTransactionBodySchema.safeParse({
        type: "credit_card_expense",
        description: "Parcela inválida",
        amount: 100,
        creditCardId: 1,
        categoryId: 2,
        installmentTotal: 3,
        currentInstallment: 4,
      }).success,
    ).toBe(false);
  });

  it("validates createMarketReceiptBodySchema for linking, inline creation, and allowUnlinked", () => {
    const linkPlural = createMarketReceiptBodySchema.parse({
      receipt: VALID_RECEIPT,
      transactionIds: [12, 13],
    });
    expect(linkPlural.transactionIds).toEqual([12, 13]);

    const linkSingular = createMarketReceiptBodySchema.parse({
      receipt: VALID_RECEIPT,
      transactionId: 12,
    });
    expect(linkSingular.transactionId).toBe(12);

    const inlineExpense = createMarketReceiptBodySchema.parse({
      receipt: VALID_RECEIPT,
      transaction: {
        type: "expense",
        accountId: 1,
        categoryId: 5,
      },
    });
    expect(inlineExpense.transaction?.isTotalAmount).toBe(true);

    const inlineCard = createMarketReceiptBodySchema.parse({
      receipt: VALID_RECEIPT,
      transaction: {
        type: "credit_card_expense",
        creditCardId: 2,
        categoryId: 5,
        installmentTotal: 2,
      },
    });
    expect(inlineCard.transaction?.creditCardId).toBe(2);

    const unlinked = createMarketReceiptBodySchema.parse({
      receipt: VALID_RECEIPT,
      allowUnlinked: true,
    });
    expect(unlinked.allowUnlinked).toBe(true);
  });

  it("rejects invalid createMarketReceiptBodySchema payloads", () => {
    // Both transactionIds and transaction
    expect(
      createMarketReceiptBodySchema.safeParse({
        receipt: VALID_RECEIPT,
        transactionIds: [1],
        transaction: { type: "expense", accountId: 1, categoryId: 5 },
      }).success,
    ).toBe(false);

    // Neither link nor transaction without allowUnlinked
    expect(
      createMarketReceiptBodySchema.safeParse({
        receipt: VALID_RECEIPT,
      }).success,
    ).toBe(false);

    // Invalid item category
    expect(
      createMarketReceiptBodySchema.safeParse({
        receipt: {
          ...VALID_RECEIPT,
          items: [{ ...VALID_RECEIPT_ITEM, category: "Eletrônicos" }],
        },
        transactionIds: [1],
      }).success,
    ).toBe(false);

    // Empty items array
    expect(
      createMarketReceiptBodySchema.safeParse({
        receipt: {
          ...VALID_RECEIPT,
          items: [],
        },
        transactionIds: [1],
      }).success,
    ).toBe(false);
  });

  it("parses receipt dates safely without UTC off-by-one drift", () => {
    const dateOnly = parseReceiptDate("2026-12-24");
    expect(dateOnly.dateOnly).toBe("2026-12-24");
    expect(dateOnly.timestamp.toISOString()).toBe("2026-12-24T12:00:00.000Z");

    const isoDate = parseReceiptDate("2026-12-24T01:30:00.000Z");
    // 01:30 UTC on Dec 24 is 22:30 on Dec 23 in America/Sao_Paulo (UTC-3)
    expect(isoDate.dateOnly).toBe("2026-12-23");

    expect(() => parseReceiptDate("2026-02-30")).toThrow();
    expect(() => parseReceiptDate("not-a-date")).toThrow();
  });

  it("builds deterministic user-scoped muse import hashes", () => {
    const hashA1 = buildMuseImportHash("user-a", "key-1");
    const hashA2 = buildMuseImportHash("user-a", " key-1 ");
    const hashB1 = buildMuseImportHash("user-b", "key-1");

    expect(hashA1.startsWith("muse:")).toBe(true);
    expect(hashA1).toBe(hashA2);
    expect(hashA1).not.toBe(hashB1);
  });

  it("builds OpenAPI 3.1.0 spec with all routes, security schemes, and market categories", () => {
    const spec = buildMuseOpenApiSpec("https://financas.example.com/");

    expect(spec.openapi).toBe("3.1.0");
    expect(spec.servers[0]?.url).toBe("https://financas.example.com");
    expect(Object.keys(spec.components.securitySchemes)).toEqual(["bearerAuth", "apiKeyAuth"]);

    const expectedPaths = [
      "/api/muse/accounts",
      "/api/muse/credit-cards",
      "/api/muse/categories",
      "/api/muse/summary",
      "/api/muse/transactions",
      "/api/muse/transactions/{id}",
      "/api/muse/market/receipts",
      "/api/muse/market/receipts/{id}",
    ];
    for (const path of expectedPaths) {
      expect(spec.paths[path]).toBeDefined();
    }

    for (const category of MARKET_ITEM_CATEGORIES) {
      expect(spec.info.description).toContain(category);
    }
  });
});
