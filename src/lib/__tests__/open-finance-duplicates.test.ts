import { describe, expect, it } from "vitest";
import {
  findPossibleDuplicate,
  type ExistingManualTransactionCandidate,
  type StagedDuplicateCheckInput,
} from "../open-finance/duplicate-detector";

function makeManualTx(
  overrides: Partial<ExistingManualTransactionCandidate> = {},
): ExistingManualTransactionCandidate {
  return {
    id: 101,
    type: "credit_card_expense",
    amount: "125.50",
    description: "Uber *Trip",
    launchDate: "2026-12-05",
    dueDate: "2026-12-15",
    accountId: null,
    creditCardId: 7,
    ...overrides,
  };
}

function makeStagedTx(overrides: Partial<StagedDuplicateCheckInput> = {}): StagedDuplicateCheckInput {
  return {
    type: "credit_card_expense",
    amount: "125.50",
    launchDate: "2026-12-05",
    dueDate: "2026-12-15",
    localAccountId: null,
    localCreditCardId: 7,
    ...overrides,
  };
}

describe("findPossibleDuplicate", () => {
  it("returns high confidence for same credit card within +-3 days", () => {
    const staged = makeStagedTx({ launchDate: "2026-12-08", dueDate: "2026-12-15" });
    const existing = [
      makeManualTx({
        id: 55,
        launchDate: "2026-12-05",
        dueDate: "2026-12-25",
        creditCardId: 7,
      }),
    ];

    const match = findPossibleDuplicate(staged, existing);
    expect(match).toEqual({
      transactionId: 55,
      description: "Uber *Trip",
      date: "2026-12-05",
      amount: "125.50",
      confidence: "high",
    });
  });

  it("returns high confidence for same bank account within +-3 days", () => {
    const staged = makeStagedTx({
      type: "expense",
      amount: "89.90",
      launchDate: "2026-12-02",
      dueDate: "2026-12-02",
      localAccountId: 3,
      localCreditCardId: null,
    });
    const existing = [
      makeManualTx({
        id: 88,
        type: "expense",
        amount: "89.9",
        description: "Supermercado",
        launchDate: "2026-12-05",
        dueDate: "2026-12-05",
        accountId: 3,
        creditCardId: null,
      }),
    ];

    const match = findPossibleDuplicate(staged, existing);
    expect(match).toEqual({
      transactionId: 88,
      description: "Supermercado",
      date: "2026-12-05",
      amount: "89.9",
      confidence: "high",
    });
  });

  it("returns medium confidence when link is unmapped or differs within +-2 days", () => {
    const staged = makeStagedTx({
      launchDate: "2026-12-07",
      dueDate: "2026-12-07",
      localCreditCardId: null,
      localAccountId: null,
    });
    const existing = [
      makeManualTx({
        id: 21,
        launchDate: "2026-12-05",
        dueDate: "2026-12-20",
        creditCardId: 9,
      }),
    ];

    const match = findPossibleDuplicate(staged, existing);
    expect(match).toEqual({
      transactionId: 21,
      description: "Uber *Trip",
      date: "2026-12-05",
      amount: "125.50",
      confidence: "medium",
    });
  });

  it("ignores amounts differing by 1 cent or opposite polarity", () => {
    const staged = makeStagedTx({
      type: "credit_card_expense",
      amount: "125.50",
    });

    const offByCent = makeManualTx({ id: 1, amount: "125.51" });
    const oppositePolarity = makeManualTx({
      id: 2,
      type: "income",
      amount: "125.50",
      accountId: 1,
      creditCardId: null,
    });

    expect(findPossibleDuplicate(staged, [offByCent, oppositePolarity])).toBeNull();
  });

  it("matches expense and credit_card_expense across polarity check while keeping income separate", () => {
    const staged = makeStagedTx({
      type: "expense",
      amount: "50.00",
      launchDate: "2026-12-10",
      dueDate: "2026-12-10",
      localAccountId: null,
      localCreditCardId: null,
    });

    const existing = [
      makeManualTx({
        id: 300,
        type: "credit_card_expense",
        amount: "50.00",
        launchDate: "2026-12-10",
        dueDate: "2026-12-20",
        creditCardId: 4,
      }),
    ];

    const match = findPossibleDuplicate(staged, existing);
    expect(match?.transactionId).toBe(300);
    expect(match?.confidence).toBe("medium");
  });

  it("ignores dates outside the window (>3 days same target, >2 days other/unlinked)", () => {
    const stagedSameCard = makeStagedTx({
      launchDate: "2026-12-09",
      dueDate: "2026-12-09",
      localCreditCardId: 7,
    });
    const stagedUnlinked = makeStagedTx({
      launchDate: "2026-12-08",
      dueDate: "2026-12-08",
      localCreditCardId: null,
    });

    const existing = [
      makeManualTx({
        id: 99,
        launchDate: "2026-12-05",
        dueDate: "2026-12-25",
        creditCardId: 7,
      }),
    ];

    expect(findPossibleDuplicate(stagedSameCard, existing)).toBeNull();
    expect(findPossibleDuplicate(stagedUnlinked, existing)).toBeNull();
  });

  it("prefers high confidence over medium confidence even if medium is closer in date", () => {
    const staged = makeStagedTx({
      launchDate: "2026-12-07",
      dueDate: "2026-12-07",
      localCreditCardId: 7,
    });

    const mediumSameDay = makeManualTx({
      id: 10,
      description: "Outro cartão mesmo dia",
      launchDate: "2026-12-07",
      dueDate: "2026-12-07",
      creditCardId: 99,
    });
    const highTwoDaysApart = makeManualTx({
      id: 11,
      description: "Mesmo cartão 2 dias antes",
      launchDate: "2026-12-05",
      dueDate: "2026-12-15",
      creditCardId: 7,
    });

    const match = findPossibleDuplicate(staged, [mediumSameDay, highTwoDaysApart]);
    expect(match).toEqual({
      transactionId: 11,
      description: "Mesmo cartão 2 dias antes",
      date: "2026-12-05",
      amount: "125.50",
      confidence: "high",
    });
  });

  it("prefers closer date distance when multiple high-confidence candidates exist", () => {
    const staged = makeStagedTx({
      launchDate: "2026-12-06",
      dueDate: "2026-12-06",
      localCreditCardId: 7,
    });

    const threeDaysOff = makeManualTx({
      id: 41,
      description: "Mais distante",
      launchDate: "2026-12-03",
      dueDate: "2026-12-15",
      creditCardId: 7,
    });
    const oneDayOff = makeManualTx({
      id: 42,
      description: "Mais próximo",
      launchDate: "2026-12-05",
      dueDate: "2026-12-15",
      creditCardId: 7,
    });

    const match = findPossibleDuplicate(staged, [threeDaysOff, oneDayOff]);
    expect(match?.transactionId).toBe(42);
  });

  it("returns null for non-positive or invalid amounts", () => {
    expect(findPossibleDuplicate(makeStagedTx({ amount: "0.00" }), [makeManualTx({ amount: "0.00" })])).toBeNull();
    expect(findPossibleDuplicate(makeStagedTx({ amount: "abc" }), [makeManualTx()])).toBeNull();
  });
});
