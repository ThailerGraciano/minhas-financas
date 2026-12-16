import type {
  ClassificationSource,
  ConfidenceLevel,
  ConsumptionNature,
  DefaultConsumptionNature,
  HistoricalTrend,
  PerformanceStatus,
} from "@/lib/consumption-intelligence";
import { MASKED_CURRENCY, formatCompactCurrency, formatCurrency } from "@/lib/format-currency";

export const NATURE_META: Record<
  ConsumptionNature,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
    dotColor: string;
  }
> = {
  recurring: {
    label: "Consumo recorrente",
    shortLabel: "Consumo",
    description: "Participa da média histórica e projeção semanal.",
    badgeClass: "border-income-border bg-income-soft text-income",
    dotColor: "var(--income)",
  },
  installment: {
    label: "Parcelado",
    shortLabel: "Parcelado",
    description: "Compra parcelada acompanhada separadamente do consumo variável.",
    badgeClass: "border-info-border bg-info-soft text-info",
    dotColor: "var(--info)",
  },
  fixed: {
    label: "Despesa fixa",
    shortLabel: "Fixa",
    description: "Compromisso previsível/recorrente excluído da análise semanal.",
    badgeClass: "border-warning-border bg-warning-soft text-warning",
    dotColor: "var(--warning)",
  },
  extraordinary: {
    label: "Compra extraordinária",
    shortLabel: "Extraordinária",
    description: "Compra pontual/excepcional (e suas parcelas) excluída do consumo.",
    badgeClass: "border-aurora-mint/35 bg-aurora-mint/14 text-aurora-mint",
    dotColor: "var(--aurora-mint)",
  },
  financial_movement: {
    label: "Movimentação financeira",
    shortLabel: "Movimentação",
    description: "Transferência, caixinha, reserva, empréstimo ou pagamento de fatura.",
    badgeClass: "border-primary/35 bg-primary/14 text-primary",
    dotColor: "var(--aurora-lavender)",
  },
  individual_withdrawal: {
    label: "Retirada individual",
    shortLabel: "Retirada",
    description: "Mesada ou retirada pessoal sem impacto direto até o gasto efetivo.",
    badgeClass: "border-chart-7/35 bg-chart-7/14 text-chart-7",
    dotColor: "var(--chart-7)",
  },
  unclassified: {
    label: "Não classificado",
    shortLabel: "Pendente",
    description: "Aguardando confirmação; não participa dos cálculos até ser classificado.",
    badgeClass: "border-expense-border bg-expense-soft text-expense",
    dotColor: "var(--expense)",
  },
};

export const SELECTABLE_NATURES: readonly DefaultConsumptionNature[] = [
  "recurring",
  "extraordinary",
  "fixed",
  "financial_movement",
  "individual_withdrawal",
];

export const ALL_NATURE_OPTIONS: readonly ConsumptionNature[] = [
  "recurring",
  "installment",
  "extraordinary",
  "fixed",
  "financial_movement",
  "individual_withdrawal",
  "unclassified",
];

export const SOURCE_LABELS: Record<ClassificationSource, string> = {
  auto: "Automática",
  manual: "Manual",
  inherited_installment: "Herdada de parcelamento",
};

export const STATUS_META: Record<
  PerformanceStatus,
  {
    label: string;
    badgeClass: string;
    barColor: string;
  }
> = {
  within_expected: {
    label: "Dentro do esperado",
    badgeClass: "border-income-border bg-income-soft text-income",
    barColor: "var(--chart-income)",
  },
  attention: {
    label: "Atenção",
    badgeClass: "border-warning-border bg-warning-soft text-warning",
    barColor: "var(--chart-warning)",
  },
  above_expected: {
    label: "Acima do esperado",
    badgeClass: "border-expense-border bg-expense-soft text-expense",
    barColor: "var(--chart-9)",
  },
  well_above_expected: {
    label: "Muito acima do esperado",
    badgeClass: "border-expense/45 bg-expense/18 text-expense",
    barColor: "var(--chart-expense)",
  },
  insufficient_data: {
    label: "Sem dados suficientes",
    badgeClass: "border-border bg-surface-elevated text-text-secondary",
    barColor: "var(--chart-10)",
  },
  future: {
    label: "Semana futura",
    badgeClass: "border-info-border bg-info-soft text-info",
    barColor: "var(--chart-transfer)",
  },
};

export const CONFIDENCE_META: Record<
  ConfidenceLevel,
  {
    label: string;
    badgeClass: string;
    textClass: string;
  }
> = {
  high: {
    label: "Alta",
    badgeClass: "border-income-border bg-income-soft text-income",
    textClass: "text-income",
  },
  medium: {
    label: "Média",
    badgeClass: "border-info-border bg-info-soft text-info",
    textClass: "text-info",
  },
  low: {
    label: "Baixa",
    badgeClass: "border-warning-border bg-warning-soft text-warning",
    textClass: "text-warning",
  },
  insufficient: {
    label: "Insuficiente",
    badgeClass: "border-border bg-surface-elevated text-text-secondary",
    textClass: "text-text-secondary",
  },
};

export const TREND_META: Record<
  HistoricalTrend,
  {
    label: string;
    badgeClass: string;
  }
> = {
  increasing: {
    label: "Tendência de alta",
    badgeClass: "border-expense-border bg-expense-soft text-expense",
  },
  decreasing: {
    label: "Tendência de queda",
    badgeClass: "border-income-border bg-income-soft text-income",
  },
  stable: {
    label: "Comportamento estável",
    badgeClass: "border-info-border bg-info-soft text-info",
  },
  insufficient_data: {
    label: "Histórico insuficiente",
    badgeClass: "border-border bg-surface-elevated text-text-secondary",
  },
};

export function formatCurrencyBRL(value: number, showBalance = true): string {
  if (!showBalance) return MASKED_CURRENCY;
  return formatCurrency(value);
}

export function formatCompactBRL(value: number, showBalance = true): string {
  if (!showBalance) return "••••";
  return formatCompactCurrency(value);
}
