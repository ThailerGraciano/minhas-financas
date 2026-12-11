import { describe, expect, it } from "vitest";
import {
  filterAndSortStagedTransactions,
  getDatePresetCutoff,
  type ReviewFilterableItem,
} from "../open-finance/review-utils";

function makeItem(overrides: Partial<ReviewFilterableItem> = {}): ReviewFilterableItem {
  return {
    id: "tx-1",
    reviewStatus: "pending",
    launchDate: "2026-12-10",
    amount: "100.00",
    rawDescription: "Supermercado Central",
    editedDescription: "Supermercado Central",
    connectionId: "conn-1",
    institutionName: "Nubank",
    externalAccountName: "Cartão Nubank",
    localTargetName: "Nubank Ultravioleta",
    pluggyCategory: "Groceries",
    possibleDuplicate: null,
    ...overrides,
  };
}

// 2026-12-10 15:00 BRT = 2026-12-10 18:00 UTC
const FIXED_REF_DATE = new Date("2026-12-10T18:00:00.000Z");

describe("getDatePresetCutoff", () => {
  it("returns null for all and expected yyyy-MM-dd cutoffs in Sao Paulo timezone", () => {
    expect(getDatePresetCutoff("all", FIXED_REF_DATE)).toBeNull();
    expect(getDatePresetCutoff("1d", FIXED_REF_DATE)).toBe("2026-12-09");
    expect(getDatePresetCutoff("3d", FIXED_REF_DATE)).toBe("2026-12-07");
    expect(getDatePresetCutoff("7d", FIXED_REF_DATE)).toBe("2026-12-03");
  });
});

describe("filterAndSortStagedTransactions", () => {
  const sampleItems: ReviewFilterableItem[] = [
    makeItem({
      id: "id-today",
      launchDate: "2026-12-10",
      amount: "45.00",
      editedDescription: "Padaria Bom Pão",
      rawDescription: "PADARIA BOM PAO",
    }),
    makeItem({
      id: "id-1d",
      launchDate: "2026-12-09",
      amount: "320.00",
      editedDescription: "Academia Fit",
      rawDescription: "ACADEMIA FIT",
      possibleDuplicate: { transactionId: 99 },
    }),
    makeItem({
      id: "id-3d",
      launchDate: "2026-12-07",
      amount: "19.90",
      editedDescription: "Amazon Prime",
      rawDescription: "AMAZON PRIME",
      connectionId: "conn-2",
      institutionName: "Itaú",
    }),
    makeItem({
      id: "id-7d",
      launchDate: "2026-12-03",
      amount: "500.00",
      editedDescription: "Boleto Condomínio",
      rawDescription: "CONDOMINIO",
    }),
    makeItem({
      id: "id-old",
      launchDate: "2026-11-28",
      amount: "1200.00",
      editedDescription: "Seguro Auto",
      rawDescription: "SEGURO AUTO",
    }),
    makeItem({
      id: "id-ignored",
      reviewStatus: "ignored",
      launchDate: "2026-12-10",
      amount: "10.00",
      editedDescription: "Ignorado Teste",
    }),
  ];

  it("filters by date presets (all, 1d, 3d, 7d) and reviewStatus", () => {
    const allPending = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "all",
      sortBy: "date_desc",
      search: "",
      referenceDate: FIXED_REF_DATE,
    });
    expect(allPending.map((i) => i.id)).toEqual(["id-today", "id-1d", "id-3d", "id-7d", "id-old"]);

    const last1d = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "1d",
      sortBy: "date_desc",
      search: "",
      referenceDate: FIXED_REF_DATE,
    });
    expect(last1d.map((i) => i.id)).toEqual(["id-today", "id-1d"]);

    const last3d = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "3d",
      sortBy: "date_desc",
      search: "",
      referenceDate: FIXED_REF_DATE,
    });
    expect(last3d.map((i) => i.id)).toEqual(["id-today", "id-1d", "id-3d"]);

    const last7d = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "7d",
      sortBy: "date_desc",
      search: "",
      referenceDate: FIXED_REF_DATE,
    });
    expect(last7d.map((i) => i.id)).toEqual(["id-today", "id-1d", "id-3d", "id-7d"]);
  });

  it("supports search with editedDescriptionMap overrides, connectionId, and duplicatesOnly", () => {
    const resOverride = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "all",
      sortBy: "date_desc",
      search: "café da manhã",
      editedDescriptionMap: { "id-today": "Café da manhã na padaria" },
      referenceDate: FIXED_REF_DATE,
    });
    expect(resOverride.map((i) => i.id)).toEqual(["id-today"]);

    const resConn = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "all",
      sortBy: "date_desc",
      search: "",
      connectionId: "conn-2",
      referenceDate: FIXED_REF_DATE,
    });
    expect(resConn.map((i) => i.id)).toEqual(["id-3d"]);

    const resDup = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "all",
      sortBy: "date_desc",
      search: "",
      duplicatesOnly: true,
      referenceDate: FIXED_REF_DATE,
    });
    expect(resDup.map((i) => i.id)).toEqual(["id-1d"]);
  });

  it("sorts accurately by date_desc, date_asc, amount_desc, amount_asc, and description_asc", () => {
    const byDateAsc = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "all",
      sortBy: "date_asc",
      search: "",
      referenceDate: FIXED_REF_DATE,
    });
    expect(byDateAsc.map((i) => i.id)).toEqual(["id-old", "id-7d", "id-3d", "id-1d", "id-today"]);

    const byAmountDesc = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "all",
      sortBy: "amount_desc",
      search: "",
      referenceDate: FIXED_REF_DATE,
    });
    expect(byAmountDesc.map((i) => i.id)).toEqual(["id-old", "id-7d", "id-1d", "id-today", "id-3d"]);

    const byAmountAsc = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "all",
      sortBy: "amount_asc",
      search: "",
      referenceDate: FIXED_REF_DATE,
    });
    expect(byAmountAsc.map((i) => i.id)).toEqual(["id-3d", "id-today", "id-1d", "id-7d", "id-old"]);

    const byDescAsc = filterAndSortStagedTransactions(sampleItems, {
      reviewStatus: "pending",
      datePreset: "all",
      sortBy: "description_asc",
      search: "",
      editedDescriptionMap: { "id-old": "Abastecimento" },
      referenceDate: FIXED_REF_DATE,
    });
    expect(byDescAsc.map((i) => i.id)).toEqual(["id-old", "id-1d", "id-3d", "id-7d", "id-today"]);
  });
});
