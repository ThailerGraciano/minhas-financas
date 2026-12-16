const BRL_FORMATTER = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const BRL_DECIMAL_FORMATTER = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const BRL_COMPACT_FORMATTER = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

export const MASKED_CURRENCY = "R$ ••••••";

export interface FormatCurrencyOptions {
  showSign?: boolean;
  hideSymbol?: boolean;
}

/**
 * Formata valores monetários em Real (BRL) reutilizando formatadores memorizados.
 */
export function formatCurrency(value: number, options?: FormatCurrencyOptions): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  const absFormatted = options?.hideSymbol
    ? BRL_DECIMAL_FORMATTER.format(Math.abs(safeValue))
    : BRL_FORMATTER.format(Math.abs(safeValue));

  if (safeValue < 0) {
    return `-${absFormatted}`;
  }

  if (options?.showSign && safeValue > 0) {
    return `+${absFormatted}`;
  }

  return absFormatted;
}

/**
 * Formata valores monetários de forma compacta para eixos de gráficos e cards densos.
 */
export function formatCompactCurrency(value: number): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return BRL_COMPACT_FORMATTER.format(safeValue);
}

/**
 * Formata percentuais no padrão pt-BR com casas decimais configuráveis.
 */
export function formatPercentage(value: number, decimals = 1): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return `${safeValue.toLocaleString("pt-BR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}
