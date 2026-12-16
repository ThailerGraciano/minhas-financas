"use client";

import type { TreemapDataSets, TreemapNode } from "@/app/actions/dashboard";
import { CategoryIcon } from "@/components/category-icon";
import { ChartEmptyState } from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";

interface ExpensesBentoGridProps {
  data: TreemapDataSets | TreemapNode;
}

const BENTO_STYLES = [
  {
    surface: "border-primary/25 bg-primary/10 hover:border-primary/50",
    iconWrap: "bg-primary/20 text-primary",
    badgeVariant: "lavender" as const,
  },
  {
    surface: "border-info-border bg-info-soft hover:border-info/50",
    iconWrap: "bg-info/20 text-info",
    badgeVariant: "info" as const,
  },
  {
    surface: "border-income-border bg-income-soft hover:border-income/50",
    iconWrap: "bg-income/20 text-income",
    badgeVariant: "success" as const,
  },
  {
    surface: "border-aurora-mint/30 bg-aurora-mint/12 hover:border-aurora-mint/50",
    iconWrap: "bg-aurora-mint/20 text-aurora-mint",
    badgeVariant: "mint" as const,
  },
  {
    surface: "border-warning-border bg-warning-soft hover:border-warning/50",
    iconWrap: "bg-warning/20 text-warning",
    badgeVariant: "warning" as const,
  },
  {
    surface: "border-expense-border bg-expense-soft hover:border-expense/50",
    iconWrap: "bg-expense/20 text-expense",
    badgeVariant: "expense" as const,
  },
] as const;

export function ExpensesBentoGrid({ data }: ExpensesBentoGridProps) {
  const rootNode: TreemapNode = "all" in data ? data.all : data;

  const categories = (rootNode.children || [])
    .map((cat) => {
      let total = 0;
      const countValue = (node: TreemapNode) => {
        if (node.value) total += node.value;
        if (node.children) node.children.forEach(countValue);
      };
      countValue(cat);
      return { name: cat.name, total };
    })
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);

  const grandTotal = categories.reduce((acc, curr) => acc + curr.total, 0);

  if (categories.length === 0) {
    return (
      <ChartEmptyState
        title="Sem despesas no período"
        description="Nenhuma despesa para exibir na distribuição por categoria."
        className="min-h-[180px]"
      />
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {categories.map((cat, idx) => {
        const percent = grandTotal > 0 ? (cat.total / grandTotal) * 100 : 0;
        const isDominant = idx === 0 || idx === 1;
        const style = BENTO_STYLES[idx % BENTO_STYLES.length];

        return (
          <div
            key={cat.name}
            className={cn(
              "flex flex-col justify-between rounded-2xl border p-4 transition-[border-color,transform] duration-200 hover:scale-[1.01] sm:p-5",
              isDominant ? "col-span-2 min-h-[140px]" : "col-span-1 min-h-[120px]",
              style.surface,
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", style.iconWrap)}>
                <CategoryIcon name={cat.name} className="size-4" />
              </div>
              <Badge variant={style.badgeVariant} className="tabular-financial">
                {formatPercentage(percent, 0)}
              </Badge>
            </div>

            <div className="mt-3">
              <span
                className={cn(
                  "block truncate font-semibold text-foreground",
                  isDominant ? "text-base sm:text-lg" : "text-xs sm:text-sm",
                )}
              >
                {cat.name}
              </span>
            </div>

            <div
              className={cn(
                "tabular-financial mt-1 font-bold tracking-tight text-foreground",
                isDominant ? "text-metric" : "text-metric-sm",
              )}
            >
              {formatCurrency(cat.total)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
