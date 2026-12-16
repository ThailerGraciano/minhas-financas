"use client";

import { ChartEmptyState, getChartSeriesColor } from "@/components/charts/chart-theme";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight } from "lucide-react";
import React, { useMemo, useState } from "react";
import { Cell, Pie, PieChart } from "recharts";

interface MarketCategoryChartProps {
  data: {
    category: string;
    value: number;
    subcategories?: { name: string; value: number }[];
  }[];
}

export function MarketCategoryChart({ data }: MarketCategoryChartProps) {
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  const toggleCategory = (category: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  const chartData = useMemo(
    () =>
      [...data]
        .sort((a, b) => b.value - a.value)
        .map((item, index) => ({
          ...item,
          fill: getChartSeriesColor(index),
        })),
    [data],
  );

  const config = useMemo(() => {
    const built = chartData.reduce((acc, item) => {
      acc[item.category] = {
        label: item.category,
        color: item.fill,
      };
      return acc;
    }, {} as ChartConfig);
    built.value = { label: "Valor" };
    return built;
  }, [chartData]);

  if (data.length === 0) {
    return (
      <Card variant="glass" className="flex flex-col h-full w-full min-w-0">
        <CardHeader className="pb-2">
          <CardTitle className="text-section-title">Gastos por Categoria</CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex items-center justify-center min-h-[250px]">
          <ChartEmptyState
            title="Sem dados no período"
            description="Nenhum dado disponível para este mês."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card variant="glass" className="flex flex-col h-full w-full min-w-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-section-title">Gastos por Categoria</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 min-h-[250px]">
        <ChartContainer config={config} className="mx-auto aspect-square max-h-[280px]">
          <PieChart>
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  hideLabel
                  formatter={(value, name, item) => {
                    const color =
                      typeof item?.payload === "object" && item.payload !== null && "fill" in item.payload
                        ? String(item.payload.fill)
                        : "var(--primary)";
                    return (
                      <div className="flex flex-1 items-center justify-between gap-4 leading-none">
                        <span className="inline-flex items-center gap-2 text-text-secondary">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                          <span>{String(name)}</span>
                        </span>
                        <span className="tabular-financial font-semibold text-foreground">
                          {formatCurrency(Number(value))}
                        </span>
                      </div>
                    );
                  }}
                />
              }
            />
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="category"
              innerRadius={60}
              strokeWidth={4}
              stroke="var(--surface)"
              isAnimationActive={false}
            >
              {chartData.map((entry, index) => (
                <Cell key={`cell-${entry.category}-${index}`} fill={entry.fill} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>

        <div className="mt-6">
          <div className="surface-base rounded-2xl overflow-hidden">
            <Table className="table-fixed">
              <TableHeader className="bg-surface-elevated/60">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[60%] px-3 md:px-4">Categoria</TableHead>
                  <TableHead className="w-[40%] px-3 md:px-4 text-right">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {chartData.map((item, index) => {
                  const hasSubcategories = Boolean(item.subcategories && item.subcategories.length > 0);
                  const isExpanded = Boolean(expandedCategories[item.category]);

                  return (
                    <React.Fragment key={`${item.category}-${index}`}>
                      <TableRow
                        className={cn(hasSubcategories && "cursor-pointer")}
                        onClick={() => hasSubcategories && toggleCategory(item.category)}
                        tabIndex={hasSubcategories ? 0 : undefined}
                        role={hasSubcategories ? "button" : undefined}
                        aria-expanded={hasSubcategories ? isExpanded : undefined}
                        onKeyDown={(e) => {
                          if (hasSubcategories && (e.key === "Enter" || e.key === " ")) {
                            e.preventDefault();
                            toggleCategory(item.category);
                          }
                        }}
                      >
                        <TableCell className="px-3 md:px-4 py-3 whitespace-normal">
                          <div className="flex items-center gap-2 min-w-0">
                            {hasSubcategories ? (
                              isExpanded ? (
                                <ChevronDown className="size-4 text-text-secondary shrink-0" />
                              ) : (
                                <ChevronRight className="size-4 text-text-secondary shrink-0" />
                              )
                            ) : (
                              <span className="size-4 shrink-0" aria-hidden="true" />
                            )}
                            <span
                              className="size-3 rounded-full shrink-0 ring-1 ring-glass-border-elevated"
                              style={{ backgroundColor: item.fill }}
                            />
                            <span className="font-medium text-foreground truncate">{item.category}</span>
                          </div>
                        </TableCell>
                        <TableCell className="px-3 md:px-4 py-3 text-right font-semibold tabular-financial text-foreground">
                          {formatCurrency(item.value)}
                        </TableCell>
                      </TableRow>
                      {isExpanded &&
                        item.subcategories?.map((sub, subIndex) => (
                          <TableRow key={`sub-${index}-${subIndex}`} className="bg-surface-elevated/35">
                            <TableCell className="px-3 md:px-4 py-2 pl-10 md:pl-12 text-text-secondary whitespace-normal">
                              <span className="text-xs sm:text-sm truncate block">{sub.name}</span>
                            </TableCell>
                            <TableCell className="px-3 md:px-4 py-2 text-right text-xs sm:text-sm text-text-secondary tabular-financial">
                              {formatCurrency(sub.value)}
                            </TableCell>
                          </TableRow>
                        ))}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
