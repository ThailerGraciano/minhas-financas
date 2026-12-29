import {
  areRowsChronological,
  calculateInstallmentCompetency,
  distributeRemainingAcrossRows,
  formatCentsForDb,
  formatLoanInstallmentDescription,
  fromCents,
  generateEqualSchedule,
  getNextSuggestedDate,
  hasExactCentPrecision,
  isValidIsoDate,
  replanLoanSchema,
  sortReplanRowsChronologically,
  splitCentsEqually,
  toCents,
  validateReplanRows,
} from "@/lib/loan-replan";
import { describe, expect, it } from "vitest";

describe("conversão em centavos e datas", () => {
  it("converte valores monetários corretamente para centavos inteiros", () => {
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(fromCents(3334)).toBe(33.34);
    expect(formatCentsForDb(1050)).toBe("10.50");
  });

  it("valida precisão exata de centavos", () => {
    expect(hasExactCentPrecision(100.5)).toBe(true);
    expect(hasExactCentPrecision(19.99)).toBe(true);
    expect(hasExactCentPrecision(10.123)).toBe(false);
    expect(hasExactCentPrecision(Number.NaN)).toBe(false);
  });

  it("rejeita datas ISO inválidas ou impossíveis", () => {
    expect(isValidIsoDate("2026-12-28")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-31")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("28/12/2026")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
  });

  it("sugere próxima data conforme frequência", () => {
    expect(getNextSuggestedDate("2026-01-31", "monthly")).toBe("2026-02-28");
    expect(getNextSuggestedDate("2026-12-10", "biweekly")).toBe("2026-12-24");
    expect(getNextSuggestedDate("2026-12-28", "weekly")).toBe("2027-01-04");
  });
});

describe("splitCentsEqually", () => {
  it("divide exatamente quando não há resto", () => {
    expect(splitCentsEqually(12000, 4)).toEqual([3000, 3000, 3000, 3000]);
  });

  it("distribui o resto nos primeiros centavos com diferença máxima de 1 centavo", () => {
    const result = splitCentsEqually(10000, 3);
    expect(result).toEqual([3334, 3333, 3333]);
    expect(result.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(Math.max(...result) - Math.min(...result)).toBeLessThanOrEqual(1);
  });

  it("suporta 1 parcela e resto grande", () => {
    expect(splitCentsEqually(5000, 1)).toEqual([5000]);

    const seven = splitCentsEqually(10000, 7);
    expect(seven).toEqual([1429, 1429, 1429, 1429, 1428, 1428, 1428]);
    expect(seven.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(Math.max(...seven) - Math.min(...seven)).toBe(1);
  });

  it("retorna array vazio para entradas não positivas", () => {
    expect(splitCentsEqually(0, 3)).toEqual([]);
    expect(splitCentsEqually(1000, 0)).toEqual([]);
  });
});

describe("generateEqualSchedule", () => {
  it("gera cronograma mensal lidando com virada de ano e meses curtos", () => {
    const schedule = generateEqualSchedule(10000, 3, "2026-12-31", "monthly");
    expect(schedule).toEqual([
      { amountCents: 3334, date: "2026-12-31" },
      { amountCents: 3333, date: "2027-01-31" },
      { amountCents: 3333, date: "2027-02-28" },
    ]);
  });

  it("gera cronograma quinzenal (+14 dias) e semanal (+7 dias)", () => {
    const biweekly = generateEqualSchedule(3000, 3, "2026-12-01", "biweekly");
    expect(biweekly.map((i) => i.date)).toEqual(["2026-12-01", "2026-12-15", "2026-12-29"]);

    const weekly = generateEqualSchedule(3000, 3, "2026-12-20", "weekly");
    expect(weekly.map((i) => i.date)).toEqual(["2026-12-20", "2026-12-27", "2027-01-03"]);
  });

  it("limita quantidade de parcelas ao valor em centavos para não gerar parcelas zeradas", () => {
    const schedule = generateEqualSchedule(3, 10, "2026-12-01", "monthly");
    expect(schedule).toHaveLength(3);
    expect(schedule.map((i) => i.amountCents)).toEqual([1, 1, 1]);
  });
});

describe("distributeRemainingAcrossRows", () => {
  it("preenche apenas linhas vazias quando há saldo restante suficiente", () => {
    const rows = [
      { key: "1", amountCents: 4000, date: "2027-01-10" },
      { key: "2", amountCents: 0, date: "2027-02-10" },
      { key: "3", amountCents: 0, date: "2027-03-10" },
    ];
    const result = distributeRemainingAcrossRows(rows, 10001);
    expect(result.map((r) => r.amountCents)).toEqual([4000, 3001, 3000]);
  });

  it("redistribui o total igualmente entre todas as linhas quando todas têm valor ou quando excede", () => {
    const allFilled = [
      { key: "1", amountCents: 2000, date: "2027-01-10" },
      { key: "2", amountCents: 3000, date: "2027-02-10" },
      { key: "3", amountCents: 1000, date: "2027-03-10" },
    ];
    expect(distributeRemainingAcrossRows(allFilled, 10000).map((r) => r.amountCents)).toEqual([3334, 3333, 3333]);

    const exceeding = [
      { key: "1", amountCents: 8000, date: "2027-01-10" },
      { key: "2", amountCents: 5000, date: "2027-02-10" },
    ];
    expect(distributeRemainingAcrossRows(exceeding, 10000).map((r) => r.amountCents)).toEqual([5000, 5000]);
  });
});

describe("validateReplanRows", () => {
  it("valida distribuição exata de 100% com datas válidas", () => {
    const result = validateReplanRows(
      [
        { amountCents: 3334, date: "2027-01-10" },
        { amountCents: 3333, date: "2027-02-10" },
        { amountCents: 3333, date: "2027-03-10" },
      ],
      10000,
    );
    expect(result.valid).toBe(true);
    expect(result.remainingCents).toBe(0);
    expect(result.errorMessage).toBeNull();
  });

  it("rejeita quando falta valor ou excede o valor devido", () => {
    const missing = validateReplanRows([{ amountCents: 7500, date: "2027-01-10" }], 10000);
    expect(missing.valid).toBe(false);
    expect(missing.remainingCents).toBe(2500);
    expect(missing.errorMessage).toContain("Faltam");

    const excess = validateReplanRows([{ amountCents: 12000, date: "2027-01-10" }], 10000);
    expect(excess.valid).toBe(false);
    expect(excess.remainingCents).toBe(-2000);
    expect(excess.errorMessage).toContain("excede");
  });

  it("rejeita linhas vazias, zeradas, negativas ou com data inválida", () => {
    const empty = validateReplanRows([], 10000);
    expect(empty.valid).toBe(false);
    expect(empty.errorMessage).toBe("Adicione ao menos uma parcela.");

    const zeroAmount = validateReplanRows(
      [
        { amountCents: 10000, date: "2027-01-10" },
        { amountCents: 0, date: "2027-02-10" },
      ],
      10000,
    );
    expect(zeroAmount.valid).toBe(false);
    expect(zeroAmount.hasEmptyAmount).toBe(true);

    const negativeAmount = validateReplanRows(
      [
        { amountCents: 12000, date: "2027-01-10" },
        { amountCents: -2000, date: "2027-02-10" },
      ],
      10000,
    );
    expect(negativeAmount.valid).toBe(false);
    expect(negativeAmount.hasEmptyAmount).toBe(true);

    const invalidDate = validateReplanRows([{ amountCents: 10000, date: "2026-02-31" }], 10000);
    expect(invalidDate.valid).toBe(false);
    expect(invalidDate.hasInvalidDate).toBe(true);
  });
});

describe("ordenação cronológica", () => {
  it("ordena de forma estável preservando a ordem relativa de datas iguais", () => {
    const rows = [
      { key: "a", date: "2027-03-10" },
      { key: "b", date: "2027-01-10" },
      { key: "c", date: "2027-01-10" },
      { key: "d", date: "2027-02-10" },
    ];
    expect(areRowsChronological(rows)).toBe(false);

    const sorted = sortReplanRowsChronologically(rows);
    expect(sorted.map((r) => r.key)).toEqual(["b", "c", "d", "a"]);
    expect(areRowsChronological(sorted)).toBe(true);
    // Não muta o array original
    expect(rows.map((r) => r.key)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("calculateInstallmentCompetency", () => {
  it("calcula competência conforme closingDay e virada de ano", () => {
    expect(calculateInstallmentCompetency("2026-12-25", 25, false)).toBe("2026-12");
    expect(calculateInstallmentCompetency("2026-12-26", 25, false)).toBe("2027-01");
    expect(calculateInstallmentCompetency("2026-05-10", 25, false)).toBe("2026-05");
  });

  it("usa o próprio mês da data para cartão de crédito", () => {
    expect(calculateInstallmentCompetency("2026-12-28", 25, true)).toBe("2026-12");
    expect(calculateInstallmentCompetency("invalid", 25, true)).toBe("");
  });
});

describe("formatLoanInstallmentDescription", () => {
  it("formata descrições para empréstimos bancários e pessoais", () => {
    expect(formatLoanInstallmentDescription("Nubank", "bank", 2, 10)).toBe("Parcela 2/10 - Nubank");
    expect(formatLoanInstallmentDescription("Reserva", "personal", 1, 5, "out")).toBe(
      "Devolução 1/5 - Reserva (Saída)",
    );
    expect(formatLoanInstallmentDescription("Reserva", "personal", 1, 5, "in")).toBe(
      "Devolução 1/5 - Reserva (Entrada)",
    );
  });
});

describe("replanLoanSchema", () => {
  it("aceita payload válido e rejeita inválidos", () => {
    expect(
      replanLoanSchema.safeParse({
        loanId: "loan-uuid-123",
        installments: [
          { amount: 150.5, date: "2027-01-15" },
          { amount: 249.5, date: "2027-02-15" },
        ],
      }).success,
    ).toBe(true);

    expect(replanLoanSchema.safeParse({ loanId: "", installments: [{ amount: 100, date: "2027-01-15" }] }).success).toBe(
      false,
    );
    expect(replanLoanSchema.safeParse({ loanId: "loan-1", installments: [] }).success).toBe(false);
    expect(
      replanLoanSchema.safeParse({ loanId: "loan-1", installments: [{ amount: 0, date: "2027-01-15" }] }).success,
    ).toBe(false);
    expect(
      replanLoanSchema.safeParse({ loanId: "loan-1", installments: [{ amount: 100, date: "2026-02-31" }] }).success,
    ).toBe(false);
  });
});
