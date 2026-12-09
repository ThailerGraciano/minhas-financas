import {
  buildPluggyImportHash,
  classifyPluggyTransaction,
  extractCreditCardSettings,
  mapPluggyAccountTypeToLocal,
  matchCategoryFromPluggy,
  normalizeDateOnly,
  type UserCategoryOption,
} from "@/lib/open-finance/mapper";
import { describe, expect, it } from "vitest";

const SAMPLE_CATEGORIES: UserCategoryOption[] = [
  { id: 1, name: "Alimentação", type: "expense" },
  { id: 2, name: "Mercado", type: "expense" },
  { id: 3, name: "Transporte", type: "expense" },
  { id: 4, name: "Saúde", type: "expense" },
  { id: 5, name: "Salário", type: "income" },
  { id: 6, name: "Assinaturas", type: "expense" },
  { id: 99, name: "Open Finance", type: "expense" },
  { id: 100, name: "Open Finance", type: "income" },
];

describe("open-finance mapper", () => {
  it("generates deterministic, user-scoped import hashes", () => {
    const hashA1 = buildPluggyImportHash("user-1", "tx-abc");
    const hashA2 = buildPluggyImportHash("user-1", "tx-abc");
    const hashB = buildPluggyImportHash("user-2", "tx-abc");

    expect(hashA1).toBe(hashA2);
    expect(hashA1).toMatch(/^pluggy:[a-f0-9]{64}$/);
    expect(hashA1).not.toBe(hashB);
  });

  it("maps Pluggy account subtypes to local account types", () => {
    expect(mapPluggyAccountTypeToLocal("SAVINGS_ACCOUNT")).toBe("savings");
    expect(mapPluggyAccountTypeToLocal("CHECKING_ACCOUNT")).toBe("checking");
    expect(mapPluggyAccountTypeToLocal(null)).toBe("checking");
  });

  it("extracts credit card limit, closingDay, and dueDay with sensible fallbacks", () => {
    expect(
      extractCreditCardSettings({
        creditLimit: 8500.5,
        balanceCloseDate: "2026-12-18T00:00:00.000Z",
        balanceDueDate: new Date("2026-12-26T00:00:00.000Z"),
      }),
    ).toEqual({
      creditLimit: "8500.50",
      closingDay: 18,
      dueDay: 26,
    });

    expect(extractCreditCardSettings(null)).toEqual({
      creditLimit: "0.00",
      closingDay: 25,
      dueDay: 10,
    });

    expect(
      extractCreditCardSettings({
        creditLimit: -100,
        balanceCloseDate: "invalid-date",
        balanceDueDate: null,
      }),
    ).toEqual({
      creditLimit: "0.00",
      closingDay: 25,
      dueDay: 10,
    });
  });

  it("normalizes Date and ISO strings without timezone off-by-one shifts", () => {
    expect(normalizeDateOnly("2026-08-01T00:00:00.000Z")).toBe("2026-08-01");
    expect(normalizeDateOnly("2026-08-15T23:45:00-03:00")).toBe("2026-08-15");
    expect(normalizeDateOnly(new Date("2026-05-10T01:00:00.000Z"))).toBe("2026-05-10");
    expect(normalizeDateOnly("2026-02-30")).toBeNull();
    expect(normalizeDateOnly("not-a-date")).toBeNull();
    expect(normalizeDateOnly(new Date("invalid"))).toBeNull();
  });

  it("matches English and Portuguese Pluggy categories within transaction type scope", () => {
    expect(matchCategoryFromPluggy("Supermarket", "expense", SAMPLE_CATEGORIES)).toBe(2);
    expect(matchCategoryFromPluggy("Food & Restaurants", "credit_card_expense", SAMPLE_CATEGORIES)).toBe(1);
    expect(matchCategoryFromPluggy("Transportation", "expense", SAMPLE_CATEGORIES)).toBe(3);
    expect(matchCategoryFromPluggy("Salary", "income", SAMPLE_CATEGORIES)).toBe(5);
    // Salary is an income category and should not match an expense transaction
    expect(matchCategoryFromPluggy("Salary", "expense", SAMPLE_CATEGORIES)).toBeNull();
    // Supermarket is an expense category and should not match an income transaction
    expect(matchCategoryFromPluggy("Supermarket", "income", SAMPLE_CATEGORIES)).toBeNull();
  });

  it("classifies bank DEBIT transaction as expense with global competency cycle", () => {
    const res = classifyPluggyTransaction({
      tx: {
        id: "tx-bank-1",
        date: "2026-08-27T14:00:00.000Z",
        description: "  Supermercado   Central  ",
        type: "DEBIT",
        amount: -249.9,
        category: "Supermarket",
        status: "POSTED",
      },
      userId: "user-1",
      externalAccountType: "BANK",
      localAccountId: 10,
      localCreditCardId: null,
      cardClosingDay: 25,
      cardDueDay: 10,
      globalClosingDay: 25,
      userCategories: SAMPLE_CATEGORIES,
      fallbackExpenseCategoryId: 99,
      fallbackIncomeCategoryId: 100,
    });

    expect(res.action).toBe("import");
    if (res.action === "import") {
      expect(res.transaction.type).toBe("expense");
      expect(res.transaction.accountId).toBe(10);
      expect(res.transaction.creditCardId).toBeNull();
      expect(res.transaction.categoryId).toBe(2);
      expect(res.transaction.amount).toBe("249.90");
      expect(res.transaction.description).toBe("Supermercado Central");
      expect(res.transaction.launchDate).toBe("2026-08-27");
      expect(res.transaction.dueDate).toBe("2026-08-27");
      expect(res.transaction.competencyMonth).toBe("2026-09");
      expect(res.transaction.status).toBe("paid");
      expect(res.transaction.paidAt).toBeInstanceOf(Date);
      expect(res.transaction.invoiceMonth).toBeNull();
    }
  });

  it("classifies bank CREDIT pending transaction as pending income", () => {
    const res = classifyPluggyTransaction({
      tx: {
        id: "tx-bank-2",
        date: "2026-08-05T00:00:00.000Z",
        description: "Salário Empresa",
        type: "CREDIT",
        amount: 5000,
        category: "Salary",
        status: "PENDING",
      },
      userId: "user-1",
      externalAccountType: "BANK",
      localAccountId: 10,
      localCreditCardId: null,
      cardClosingDay: 25,
      cardDueDay: 10,
      globalClosingDay: 25,
      userCategories: SAMPLE_CATEGORIES,
      fallbackExpenseCategoryId: 99,
      fallbackIncomeCategoryId: 100,
    });

    expect(res.action).toBe("import");
    if (res.action === "import") {
      expect(res.transaction.type).toBe("income");
      expect(res.transaction.categoryId).toBe(5);
      expect(res.transaction.status).toBe("pending");
      expect(res.transaction.paidAt).toBeNull();
      expect(res.transaction.competencyMonth).toBe("2026-08");
    }
  });

  it("classifies credit card purchase with invoice month, due date, and installments", () => {
    // Purchase on Aug 22 with card closingDay=20, dueDay=28 -> dueDate Sep 28, invoiceMonth 2026-09
    // With globalClosingDay=25, Sep 28 belongs to competencyMonth 2026-10
    const beforeClose = classifyPluggyTransaction({
      tx: {
        id: "tx-cc-before",
        date: "2026-08-10T00:00:00.000Z",
        description: "Farmácia",
        type: "DEBIT",
        amount: 120,
        category: "Health",
        status: "POSTED",
      },
      userId: "user-1",
      externalAccountType: "CREDIT",
      localAccountId: null,
      localCreditCardId: 7,
      cardClosingDay: 20,
      cardDueDay: 28,
      globalClosingDay: 25,
      userCategories: SAMPLE_CATEGORIES,
      fallbackExpenseCategoryId: 99,
      fallbackIncomeCategoryId: 100,
    });

    expect(beforeClose.action).toBe("import");
    if (beforeClose.action === "import") {
      expect(beforeClose.transaction.type).toBe("credit_card_expense");
      expect(beforeClose.transaction.creditCardId).toBe(7);
      expect(beforeClose.transaction.accountId).toBeNull();
      expect(beforeClose.transaction.dueDate).toBe("2026-08-28");
      expect(beforeClose.transaction.invoiceMonth).toBe("2026-08");
      expect(beforeClose.transaction.competencyMonth).toBe("2026-09");
    }

    const afterCloseWithInstallment = classifyPluggyTransaction({
      tx: {
        id: "tx-cc-after",
        date: "2026-08-22T00:00:00.000Z",
        description: "Notebook",
        type: "DEBIT",
        amount: 450,
        category: null,
        status: "POSTED",
        creditCardMetadata: {
          installmentNumber: 2,
          totalInstallments: 10,
        },
      },
      userId: "user-1",
      externalAccountType: "CREDIT",
      localAccountId: null,
      localCreditCardId: 7,
      cardClosingDay: 20,
      cardDueDay: 28,
      globalClosingDay: 25,
      userCategories: SAMPLE_CATEGORIES,
      fallbackExpenseCategoryId: 99,
      fallbackIncomeCategoryId: 100,
    });

    expect(afterCloseWithInstallment.action).toBe("import");
    if (afterCloseWithInstallment.action === "import") {
      expect(afterCloseWithInstallment.transaction.categoryId).toBe(99);
      expect(afterCloseWithInstallment.transaction.dueDate).toBe("2026-09-28");
      expect(afterCloseWithInstallment.transaction.invoiceMonth).toBe("2026-09");
      expect(afterCloseWithInstallment.transaction.competencyMonth).toBe("2026-10");
      expect(afterCloseWithInstallment.transaction.installmentCurrent).toBe(2);
      expect(afterCloseWithInstallment.transaction.installmentTotal).toBe(10);
    }
  });

  it("skips credit card CREDIT entries, zero-amount transactions, and invalid dates", () => {
    const ccCredit = classifyPluggyTransaction({
      tx: {
        id: "tx-cc-payment",
        date: "2026-08-15",
        description: "Pagamento de fatura",
        type: "CREDIT",
        amount: 1500,
      },
      userId: "user-1",
      externalAccountType: "CREDIT",
      localAccountId: null,
      localCreditCardId: 7,
      cardClosingDay: 20,
      cardDueDay: 28,
      globalClosingDay: 25,
      userCategories: SAMPLE_CATEGORIES,
      fallbackExpenseCategoryId: 99,
      fallbackIncomeCategoryId: 100,
    });
    expect(ccCredit).toEqual({ action: "skip", reason: "credit_card_credit_entry" });

    const zeroAmount = classifyPluggyTransaction({
      tx: {
        id: "tx-zero",
        date: "2026-08-15",
        description: "Zero",
        type: "DEBIT",
        amount: 0,
      },
      userId: "user-1",
      externalAccountType: "BANK",
      localAccountId: 10,
      localCreditCardId: null,
      cardClosingDay: 20,
      cardDueDay: 28,
      globalClosingDay: 25,
      userCategories: SAMPLE_CATEGORIES,
      fallbackExpenseCategoryId: 99,
      fallbackIncomeCategoryId: 100,
    });
    expect(zeroAmount).toEqual({ action: "skip", reason: "zero_amount" });

    const badDate = classifyPluggyTransaction({
      tx: {
        id: "tx-bad-date",
        date: "invalid",
        description: "Bad date",
        type: "DEBIT",
        amount: 20,
      },
      userId: "user-1",
      externalAccountType: "BANK",
      localAccountId: 10,
      localCreditCardId: null,
      cardClosingDay: 20,
      cardDueDay: 28,
      globalClosingDay: 25,
      userCategories: SAMPLE_CATEGORIES,
      fallbackExpenseCategoryId: 99,
      fallbackIncomeCategoryId: 100,
    });
    expect(badDate).toEqual({ action: "skip", reason: "invalid_date" });
  });
});
