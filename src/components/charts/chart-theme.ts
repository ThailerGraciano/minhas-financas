import { EmptyState, type EmptyStateProps } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { BarChart3 } from "lucide-react";
import * as React from "react";

export const CHART_SERIES_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
  "var(--chart-9)",
  "var(--chart-10)",
] as const;

export const CHART_SEMANTIC_COLORS = {
  income: "var(--chart-income)",
  expense: "var(--chart-expense)",
  transfer: "var(--chart-transfer)",
  warning: "var(--chart-warning)",
  info: "var(--info)",
  lavender: "var(--aurora-lavender)",
  periwinkle: "var(--aurora-periwinkle)",
  mint: "var(--aurora-mint)",
  projection: "var(--chart-projection)",
  fixed: "var(--chart-warning)",
  variable: "var(--chart-income)",
  installment: "var(--chart-transfer)",
} as const;

export const CHART_TOKENS = {
  grid: "var(--chart-grid)",
  axis: "var(--chart-axis)",
  label: "var(--chart-label)",
  cursor: "var(--chart-cursor)",
  selectionBg: "var(--chart-selection-bg)",
  selectionBorder: "var(--chart-selection-border)",
} as const;

export const CHART_GRID_PROPS = {
  strokeDasharray: "3 3",
  vertical: false,
  stroke: "var(--chart-grid)",
} as const;

export const CHART_AXIS_TICK_STYLE = {
  fill: "var(--chart-label)",
  fontSize: 12,
} as const;

export const CHART_TOOLTIP_CURSOR = {
  stroke: "var(--chart-cursor)",
  strokeWidth: 1,
} as const;

export const CHART_BAR_CURSOR = {
  fill: "var(--chart-selection-bg)",
} as const;

export interface ChartGradientStop {
  offset: string;
  stopColor: string;
  stopOpacity: number;
}

export interface ChartGradientDefinition {
  id: string;
  stops: readonly ChartGradientStop[];
}

export const CHART_GRADIENTS: Record<
  "income" | "expense" | "lavender" | "periwinkle" | "mint" | "warning",
  ChartGradientDefinition
> = {
  income: {
    id: "auroraIncomeGrad",
    stops: [
      { offset: "0%", stopColor: "var(--chart-income)", stopOpacity: 0.30 },
      { offset: "100%", stopColor: "var(--chart-income)", stopOpacity: 0 },
    ],
  },
  expense: {
    id: "auroraExpenseGrad",
    stops: [
      { offset: "0%", stopColor: "var(--chart-expense)", stopOpacity: 0.28 },
      { offset: "100%", stopColor: "var(--chart-expense)", stopOpacity: 0 },
    ],
  },
  lavender: {
    id: "auroraLavenderGrad",
    stops: [
      { offset: "0%", stopColor: "var(--aurora-lavender)", stopOpacity: 0.28 },
      { offset: "100%", stopColor: "var(--aurora-lavender)", stopOpacity: 0 },
    ],
  },
  periwinkle: {
    id: "auroraPeriwinkleGrad",
    stops: [
      { offset: "0%", stopColor: "var(--aurora-periwinkle)", stopOpacity: 0.26 },
      { offset: "100%", stopColor: "var(--aurora-periwinkle)", stopOpacity: 0 },
    ],
  },
  mint: {
    id: "auroraMintGrad",
    stops: [
      { offset: "0%", stopColor: "var(--aurora-mint)", stopOpacity: 0.26 },
      { offset: "100%", stopColor: "var(--aurora-mint)", stopOpacity: 0 },
    ],
  },
  warning: {
    id: "auroraWarningGrad",
    stops: [
      { offset: "0%", stopColor: "var(--chart-warning)", stopOpacity: 0.26 },
      { offset: "100%", stopColor: "var(--chart-warning)", stopOpacity: 0 },
    ],
  },
};

export function getChartSeriesColor(index: number): string {
  const normalized = ((index % CHART_SERIES_COLORS.length) + CHART_SERIES_COLORS.length) % CHART_SERIES_COLORS.length;
  return CHART_SERIES_COLORS[normalized];
}

export interface ChartEmptyStateProps extends Omit<EmptyStateProps, "title"> {
  title?: string;
}

export function ChartEmptyState({
  title = "Sem dados no período",
  description = "Não há movimentações registradas para exibir neste gráfico.",
  icon,
  surface = "transparent",
  size = "sm",
  className,
  ...props
}: ChartEmptyStateProps) {
  return React.createElement(EmptyState, {
    ...props,
    icon: icon ?? React.createElement(BarChart3, { className: "size-5 text-text-secondary" }),
    title,
    description,
    surface,
    size,
    className: cn("min-h-[200px] w-full", className),
  });
}
