"use client";

import type { TreemapDataSets, TreemapNode } from "@/app/actions/dashboard";
import { CategoryIcon } from "@/components/category-icon";
import { ChartEmptyState } from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { MASKED_CURRENCY, formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { hierarchy, HierarchyRectangularNode, treemap } from "d3-hierarchy";
import { ChevronRight, ZoomIn } from "lucide-react";
import React, { useMemo, useState } from "react";
import { useMeasure } from "react-use";

export type { TreemapDataSets, TreemapNode };

export type TreemapMode = "expense" | "income";

export interface CategoryTreemapProps {
  data: TreemapDataSets;
  showBalance?: boolean;
  mode?: TreemapMode;
}

interface ExpenseTreemapProps {
  data: TreemapDataSets;
  showBalance?: boolean;
}

interface PaletteItem {
  bg: string;
  border: string;
  text: string;
  badge: string;
}

const EXPENSE_PALETTES: readonly PaletteItem[] = [
  {
    bg: "bg-primary/12",
    border: "border-primary/30 hover:border-primary/60",
    text: "text-primary",
    badge: "bg-primary/18 text-primary border-primary/35",
  },
  {
    bg: "bg-info/12",
    border: "border-info/30 hover:border-info/60",
    text: "text-info",
    badge: "bg-info/18 text-info border-info/35",
  },
  {
    bg: "bg-expense/12",
    border: "border-expense/30 hover:border-expense/60",
    text: "text-expense",
    badge: "bg-expense/18 text-expense border-expense/35",
  },
  {
    bg: "bg-warning/12",
    border: "border-warning/30 hover:border-warning/60",
    text: "text-warning",
    badge: "bg-warning/18 text-warning border-warning/35",
  },
  {
    bg: "bg-aurora-mint/12",
    border: "border-aurora-mint/30 hover:border-aurora-mint/60",
    text: "text-aurora-mint",
    badge: "bg-aurora-mint/18 text-aurora-mint border-aurora-mint/35",
  },
  {
    bg: "bg-chart-7/12",
    border: "border-chart-7/30 hover:border-chart-7/60",
    text: "text-chart-7",
    badge: "bg-chart-7/18 text-chart-7 border-chart-7/35",
  },
  {
    bg: "bg-chart-8/12",
    border: "border-chart-8/30 hover:border-chart-8/60",
    text: "text-chart-8",
    badge: "bg-chart-8/18 text-chart-8 border-chart-8/35",
  },
  {
    bg: "bg-chart-9/12",
    border: "border-chart-9/30 hover:border-chart-9/60",
    text: "text-chart-9",
    badge: "bg-chart-9/18 text-chart-9 border-chart-9/35",
  },
];

const INCOME_PALETTES: readonly PaletteItem[] = [
  {
    bg: "bg-income/12",
    border: "border-income/30 hover:border-income/60",
    text: "text-income",
    badge: "bg-income/18 text-income border-income/35",
  },
  {
    bg: "bg-aurora-mint/12",
    border: "border-aurora-mint/30 hover:border-aurora-mint/60",
    text: "text-aurora-mint",
    badge: "bg-aurora-mint/18 text-aurora-mint border-aurora-mint/35",
  },
  {
    bg: "bg-info/12",
    border: "border-info/30 hover:border-info/60",
    text: "text-info",
    badge: "bg-info/18 text-info border-info/35",
  },
  {
    bg: "bg-primary/12",
    border: "border-primary/30 hover:border-primary/60",
    text: "text-primary",
    badge: "bg-primary/18 text-primary border-primary/35",
  },
  {
    bg: "bg-chart-8/12",
    border: "border-chart-8/30 hover:border-chart-8/60",
    text: "text-chart-8",
    badge: "bg-chart-8/18 text-chart-8 border-chart-8/35",
  },
  {
    bg: "bg-warning/12",
    border: "border-warning/30 hover:border-warning/60",
    text: "text-warning",
    badge: "bg-warning/18 text-warning border-warning/35",
  },
  {
    bg: "bg-chart-7/12",
    border: "border-chart-7/30 hover:border-chart-7/60",
    text: "text-chart-7",
    badge: "bg-chart-7/18 text-chart-7 border-chart-7/35",
  },
];

const stringToColorPalette = (str: string, palettes: readonly PaletteItem[]): PaletteItem => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return palettes[Math.abs(hash) % palettes.length];
};

const isTreemapDatasetKey = (key: string): key is keyof TreemapDataSets => {
  return key === "all" || key === "variable" || key === "installment" || key === "fixed";
};

export function CategoryTreemap({ data, showBalance = true, mode = "expense" }: CategoryTreemapProps) {
  const [ref, { width, height }] = useMeasure<HTMLDivElement>();

  const [filterType, setFilterType] = useState<keyof TreemapDataSets>("all");
  const [currentRoot, setCurrentRoot] = useState<TreemapNode>(data.all);
  const [path, setPath] = useState<{ name: string; data: TreemapNode }[]>([{ name: "Geral", data: data.all }]);

  const [prevData, setPrevData] = useState(data);
  const [prevFilterType, setPrevFilterType] = useState(filterType);

  if (data !== prevData || filterType !== prevFilterType) {
    const selectedData = data[filterType];
    setCurrentRoot(selectedData);
    setPath([{ name: "Geral", data: selectedData }]);
    setPrevData(data);
    setPrevFilterType(filterType);
  }

  const root = useMemo(() => {
    if (!width || width < 50 || !currentRoot) return null;

    const safeHeight = height && height > 50 ? height : 440;

    const h = hierarchy<TreemapNode>(currentRoot)
      .sum((d) => d.value || 0)
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    const tree = treemap<TreemapNode>().size([width, safeHeight]).padding(2).paddingInner(2);

    return tree(h);
  }, [currentRoot, width, height]);

  const handleNodeClick = (node: HierarchyRectangularNode<TreemapNode>) => {
    if (node.data.children && node.data.children.length > 0) {
      setCurrentRoot(node.data);
      setPath([...path, { name: node.data.name, data: node.data }]);
    }
  };

  const handleBreadcrumbClick = (index: number) => {
    const newPath = path.slice(0, index + 1);
    setPath(newPath);
    setCurrentRoot(newPath[index].data);
  };

  const displayAmount = (val: number) => (showBalance ? formatCurrency(val) : MASKED_CURRENCY);

  const totalValue = root?.value || 0;
  const isIncome = mode === "income";
  const palettes = isIncome ? INCOME_PALETTES : EXPENSE_PALETTES;

  return (
    <div className="flex w-full flex-col space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex shrink-0 items-center space-x-1.5 overflow-x-auto pb-1 text-xs sm:text-sm text-text-secondary">
          {path.map((step, index) => (
            <React.Fragment key={`${step.name}-${index}`}>
              <button
                type="button"
                onClick={() => handleBreadcrumbClick(index)}
                className={cn(
                  "cursor-pointer whitespace-nowrap rounded-lg px-2 py-0.5 transition-colors",
                  index === path.length - 1
                    ? "bg-surface-interactive font-semibold text-foreground"
                    : "text-text-secondary hover:bg-surface-interactive/60 hover:text-foreground",
                )}
              >
                {step.name}
              </button>
              {index < path.length - 1 && <ChevronRight className="size-3.5 shrink-0 text-text-muted" />}
            </React.Fragment>
          ))}

          {totalValue > 0 && (
            <Badge variant="outline" className="tabular-financial hidden sm:inline-flex">
              {displayAmount(totalValue)}
            </Badge>
          )}
        </div>

        <div className="w-[165px] sm:w-[185px]">
          <Select
            value={filterType}
            onValueChange={(val) => {
              if (isTreemapDatasetKey(val)) {
                setFilterType(val);
              }
            }}
          >
            <SelectTrigger size="sm" className="w-full text-xs">
              <SelectValue placeholder="Filtro" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{isIncome ? "Todas as Receitas" : "Todas as Despesas"}</SelectItem>
              <SelectItem value="variable">Apenas Variáveis</SelectItem>
              <SelectItem value="installment">Apenas Parceladas</SelectItem>
              <SelectItem value="fixed">Apenas Fixas</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div
        ref={ref}
        className="surface-base relative h-[400px] w-full overflow-hidden rounded-2xl p-1 sm:h-[480px]"
      >
        {root &&
          root.children &&
          root.children.length > 0 &&
          root.children.map((node, i) => {
            const nodeWidth = Math.max(0, node.x1 - node.x0);
            const nodeHeight = Math.max(0, node.y1 - node.y0);

            if (nodeWidth < 4 || nodeHeight < 4) return null;

            const hasChildren = Boolean(node.data.children && node.data.children.length > 0);
            const colorName = path.length === 1 ? node.data.name : path[1]?.name || node.data.name;
            const style = stringToColorPalette(colorName, palettes);

            const percent = totalValue > 0 && node.value ? Math.round((node.value / totalValue) * 100) : 0;
            const percentText = percent > 0 ? `${percent}%` : null;

            const isBig = nodeWidth >= 100 && nodeHeight >= 60;
            const isMedium = nodeWidth >= 60 && nodeHeight >= 36;
            const isSmall = nodeWidth >= 34 && nodeHeight >= 22;

            return (
              <div
                key={node.data.id || `${node.data.name}-${i}`}
                onClick={() => handleNodeClick(node)}
                title={`${node.data.name}: ${displayAmount(node.value || 0)}${percentText ? ` (${percentText})` : ""}${hasChildren ? " — Clique para detalhar" : ""}`}
                className={cn(
                  "absolute flex select-none flex-col justify-between overflow-hidden rounded-xl border transition-[transform,border-color,box-shadow] duration-200",
                  isBig ? "p-2 sm:p-2.5" : isMedium ? "p-1.5 sm:p-2" : "p-1",
                  hasChildren ? "cursor-pointer hover:z-10 hover:scale-[1.01]" : "cursor-default",
                  style.bg,
                  style.border,
                )}
                style={{
                  left: node.x0,
                  top: node.y0,
                  width: nodeWidth,
                  height: nodeHeight,
                }}
              >
                {isBig ? (
                  <>
                    <div className="flex w-full min-w-0 items-start gap-1.5">
                      {nodeWidth >= 115 && (
                        <CategoryIcon name={node.data.name} className={cn("mt-0.5 size-4 shrink-0 opacity-90", style.text)} />
                      )}
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span
                          className={cn(
                            "break-words text-xs sm:text-sm font-bold leading-snug",
                            nodeHeight >= 70 ? "line-clamp-2" : "truncate",
                            style.text,
                          )}
                        >
                          {node.data.name}
                        </span>
                        {nodeHeight >= 110 && hasChildren && node.data.children && node.data.children.length > 0 && (
                          <span className="mt-0.5 truncate text-xs font-medium text-text-secondary">
                            {node.data.children.length}{" "}
                            {node.data.children.length === 1 ? "subcategoria" : "subcategorias"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-auto flex w-full items-end justify-between gap-1.5 pt-1">
                      <span className="tabular-financial min-w-0 truncate text-xs sm:text-sm md:text-base font-bold tracking-tight text-foreground">
                        {displayAmount(node.value || 0)}
                      </span>
                      <div className="ml-auto flex shrink-0 items-center gap-1">
                        {hasChildren && <ZoomIn className="size-3.5 shrink-0 text-text-secondary" />}
                        {percentText && (
                          <span
                            className={cn(
                              "tabular-financial shrink-0 rounded-md border px-1.5 py-0.5 text-xs font-bold leading-none",
                              style.badge,
                            )}
                          >
                            {percentText}
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                ) : isMedium ? (
                  <div className="flex h-full w-full flex-col justify-between">
                    <div className="w-full min-w-0">
                      <span
                        className={cn(
                          "block break-words text-xs font-bold leading-tight",
                          nodeHeight >= 50 ? "line-clamp-2" : "truncate",
                          style.text,
                        )}
                      >
                        {node.data.name}
                      </span>
                    </div>
                    <div className="mt-auto flex w-full items-end justify-between gap-1 pt-0.5">
                      <span className="tabular-financial min-w-0 truncate text-xs font-bold tracking-tight text-foreground">
                        {displayAmount(node.value || 0)}
                      </span>
                      <div className="ml-auto flex shrink-0 items-center gap-1">
                        {hasChildren && <ZoomIn className="size-3 shrink-0 text-text-secondary" />}
                        {percentText && (
                          <span
                            className={cn(
                              "tabular-financial shrink-0 rounded border px-1 py-0.5 text-[10px] font-bold leading-none",
                              style.badge,
                            )}
                          >
                            {percentText}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ) : isSmall ? (
                  <div className="flex h-full w-full flex-col justify-between">
                    <span className={cn("w-full truncate text-[10px] font-medium leading-tight", style.text)}>
                      {node.data.name}
                    </span>
                    <div className="mt-auto flex w-full items-end justify-between gap-0.5">
                      {nodeWidth >= 55 && nodeHeight >= 36 ? (
                        <span className="tabular-financial min-w-0 truncate text-[9px] font-bold text-foreground">
                          {displayAmount(node.value || 0)}
                        </span>
                      ) : null}
                      {percentText && (
                        <span className="tabular-financial ml-auto shrink-0 text-[9px] font-bold leading-none text-text-secondary">
                          {percentText}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full w-full items-end justify-end p-0.5">
                    {percentText && (
                      <span className="tabular-financial text-[8px] font-bold leading-none text-text-muted">
                        {percentText}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}

        {root && (!root.children || root.children.length === 0 || totalValue === 0) && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <ChartEmptyState
              surface="transparent"
              title={isIncome ? "Nenhuma receita neste período" : "Nenhuma despesa neste período"}
              description={
                isIncome
                  ? "Não há receitas registradas para este filtro na competência."
                  : "Não há despesas registradas para este filtro na competência."
              }
              className="border-none"
            />
          </div>
        )}

        {!root && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <Skeleton variant="card" className="size-full" />
          </div>
        )}
      </div>
    </div>
  );
}

export function ExpenseTreemap({ data, showBalance = true }: ExpenseTreemapProps) {
  return <CategoryTreemap data={data} showBalance={showBalance} mode="expense" />;
}
