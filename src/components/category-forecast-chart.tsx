"use client";

import {
  CHART_AXIS_TICK_STYLE,
  CHART_GRID_PROPS,
  CHART_TOOLTIP_CURSOR,
  ChartEmptyState,
  getChartSeriesColor,
} from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { MASKED_CURRENCY, formatCompactCurrency, formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Filter,
  Grid3X3,
  Minus,
} from "lucide-react";
import * as React from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";

type ChartRowData = Record<string, string | number | boolean>;

type TooltipPayload = {
  dataKey: string;
  name?: string;
  value: number;
  color?: string;
  fill?: string;
  payload: ChartRowData;
};

type CustomTooltipProps = {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: string;
  hoveredKey?: string | null;
  showBalance?: boolean;
};

type ExtendedTooltipPayload = TooltipPayload & { originalDataKey: string };

type CategoryKeyMeta = {
  key: string;
  color: string;
  lastActiveIdx: number;
  activeMonthsCount: number;
  totalInWindow: number;
  historicalAvg: number;
  futureAvg: number;
  currentMonthAmount: number;
  trendPercent: number;
  sharePercent: number;
};

function formatShortMonth(monthStr: string): string {
  return monthStr.replace(/\/(\d{2})(\d{2})$/, "/$2");
}

const CustomTooltip = ({ active, payload, label, hoveredKey, showBalance = true }: CustomTooltipProps) => {
  const displayAmount = (val: number) => (showBalance ? formatCurrency(val) : MASKED_CURRENCY);

  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const uniqueEntries = payload.reduce((acc: ExtendedTooltipPayload[], entry: TooltipPayload) => {
    const baseKey = String(entry.dataKey).replace(/(_past|_future)$/, "");
    const numericVal = Number(entry.value) || 0;
    if (numericVal <= 0) return acc;

    if (!acc.find((item) => item.dataKey === baseKey)) {
      acc.push({
        ...entry,
        originalDataKey: String(entry.dataKey),
        dataKey: baseKey,
      });
    }
    return acc;
  }, []);

  if (uniqueEntries.length === 0) {
    return null;
  }

  const totalVal = uniqueEntries.reduce((acc, curr) => acc + (Number(curr.value) || 0), 0);
  const isFuture = Boolean(payload[0]?.payload?.isFuture);
  const fullMonthLabel = String(payload[0]?.payload?.month ?? label ?? "");
  const hoveredEntry = hoveredKey ? uniqueEntries.find((entry) => entry.dataKey === hoveredKey) : undefined;
  const hoveredVal = hoveredEntry ? Number(hoveredEntry.value) || 0 : 0;
  const hoveredPct = totalVal > 0 ? (hoveredVal / totalVal) * 100 : 0;

  return (
    <div className="surface-glass-elevated pointer-events-none z-40 max-w-[270px] space-y-1.5 rounded-2xl px-3 py-2 text-xs text-popover-foreground">
      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-foreground">{fullMonthLabel}</span>
          <Badge variant={isFuture ? "lavender" : "outline"} className="h-5 px-2 text-xs">
            {isFuture ? "Previsão" : "Realizado"}
          </Badge>
        </div>
        <span className="tabular-financial font-bold text-primary">{displayAmount(totalVal)}</span>
      </div>

      {hoveredEntry && (
        <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-1.5 text-xs">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: hoveredEntry.color || hoveredEntry.fill }}
            />
            <span className="truncate font-medium text-foreground">{hoveredEntry.dataKey}</span>
            <span className="tabular-financial shrink-0 font-mono text-text-secondary">
              {formatPercentage(hoveredPct, 0)}
            </span>
          </div>
          <span className="tabular-financial shrink-0 font-bold text-foreground">{displayAmount(hoveredVal)}</span>
        </div>
      )}
    </div>
  );
};

type AreaChartMouseState = Parameters<NonNullable<React.ComponentProps<typeof AreaChart>["onMouseMove"]>>[0];
type AreaChartClickState = Parameters<NonNullable<React.ComponentProps<typeof AreaChart>["onClick"]>>[0];

interface CategoryForecastAreaChartProps {
  chartConfig: ChartConfig;
  transformedData: ChartRowData[];
  sortedKeyMetas: CategoryKeyMeta[];
  boundaryShortMonth?: string;
  hoveredKey: string | null;
  showBalance: boolean;
  formatCompact: (val: number) => string;
  onHoverMonthChange: (idx: number | null) => void;
  onPinMonth: (idx: number) => void;
  onHoverKeyChange: (key: string | null) => void;
}

const CategoryForecastAreaChart = React.memo(function CategoryForecastAreaChart({
  chartConfig,
  transformedData,
  sortedKeyMetas,
  boundaryShortMonth,
  hoveredKey,
  showBalance,
  formatCompact,
  onHoverMonthChange,
  onPinMonth,
  onHoverKeyChange,
}: CategoryForecastAreaChartProps) {
  const handleMouseMove = React.useCallback(
    (state: AreaChartMouseState) => {
      const rawIdx = state?.activeTooltipIndex;
      const idx = typeof rawIdx === "number" ? rawIdx : Number(rawIdx);
      if (Number.isInteger(idx) && idx >= 0 && idx < transformedData.length) {
        onHoverMonthChange(idx);
      }
    },
    [transformedData.length, onHoverMonthChange],
  );

  const handleClick = React.useCallback(
    (state: AreaChartClickState) => {
      const rawIdx = state?.activeTooltipIndex;
      const idx = typeof rawIdx === "number" ? rawIdx : Number(rawIdx);
      if (Number.isInteger(idx) && idx >= 0 && idx < transformedData.length) {
        onPinMonth(idx);
      }
    },
    [transformedData.length, onPinMonth],
  );

  const handleMouseLeave = React.useCallback(() => {
    onHoverMonthChange(null);
  }, [onHoverMonthChange]);

  return (
    <ChartContainer config={chartConfig} className="h-[230px] sm:h-[300px] w-full aspect-auto">
      <AreaChart
        accessibilityLayer
        data={transformedData}
        margin={{ top: 28, right: 8, left: 0, bottom: 0 }}
        onMouseMove={handleMouseMove}
        onClick={handleClick}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          {sortedKeyMetas.map((meta, index) => (
            <linearGradient key={meta.key} id={`fill-cat-${index}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={meta.color} stopOpacity={0.55} />
              <stop offset="95%" stopColor={meta.color} stopOpacity={0.08} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid {...CHART_GRID_PROPS} />
        <XAxis
          dataKey="shortMonth"
          tickLine={false}
          tickMargin={8}
          axisLine={false}
          minTickGap={16}
          tick={CHART_AXIS_TICK_STYLE}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tickFormatter={formatCompact}
          tick={CHART_AXIS_TICK_STYLE}
          width={64}
        />
        {boundaryShortMonth && (
          <ReferenceLine x={boundaryShortMonth} stroke="var(--chart-axis)" strokeDasharray="3 3" />
        )}
        <ChartTooltip
          position={{ y: 2 }}
          wrapperStyle={{ pointerEvents: "none", zIndex: 40 }}
          cursor={CHART_TOOLTIP_CURSOR}
          content={<CustomTooltip hoveredKey={hoveredKey} showBalance={showBalance} />}
        />

        {sortedKeyMetas.map((meta, index) => {
          const isFaded = Boolean(hoveredKey && hoveredKey !== meta.key);
          const opacity = isFaded ? 0.2 : 1;

          return (
            <React.Fragment key={meta.key}>
              <Area
                type="monotone"
                dataKey={`${meta.key}_past`}
                stackId="past"
                stroke={meta.color}
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill={`url(#fill-cat-${index})`}
                opacity={opacity}
                onMouseEnter={() => onHoverKeyChange(meta.key)}
                onMouseLeave={() => onHoverKeyChange(null)}
                style={{ transition: "opacity 0.2s ease-in-out", cursor: "pointer" }}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey={`${meta.key}_future`}
                stackId="future"
                stroke={meta.color}
                strokeWidth={1.75}
                fill={`url(#fill-cat-${index})`}
                opacity={opacity}
                onMouseEnter={() => onHoverKeyChange(meta.key)}
                onMouseLeave={() => onHoverKeyChange(null)}
                style={{ transition: "opacity 0.2s ease-in-out", cursor: "pointer" }}
                isAnimationActive={false}
              />
            </React.Fragment>
          );
        })}
      </AreaChart>
    </ChartContainer>
  );
});

export function CategoryForecastChart({
  data,
  keys,
  showBalance = true,
}: {
  data: ChartRowData[];
  keys: string[];
  showBalance?: boolean;
}) {
  const [hoveredKey, setHoveredKey] = React.useState<string | null>(null);
  const [hoveredMonthIdx, setHoveredMonthIdx] = React.useState<number | null>(null);
  const [pinnedMonthIdx, setPinnedMonthIdx] = React.useState<number | null>(null);
  const [hiddenKeys, setHiddenKeys] = React.useState<Set<string>>(new Set());
  const [showAllLegend, setShowAllLegend] = React.useState(false);

  const handleHoverMonthChange = React.useCallback((idx: number | null) => {
    setHoveredMonthIdx(idx);
  }, []);

  const handlePinMonth = React.useCallback((idx: number) => {
    setPinnedMonthIdx((prev) => (prev === idx ? null : idx));
  }, []);

  const handleHoverKeyChange = React.useCallback((key: string | null) => {
    setHoveredKey(key);
  }, []);

  const displayAmount = React.useCallback(
    (val: number) => (showBalance ? formatCurrency(val) : MASKED_CURRENCY),
    [showBalance],
  );

  const formatCompact = React.useCallback(
    (val: number) => (showBalance ? formatCompactCurrency(val) : "••••"),
    [showBalance],
  );

  const currentMonthIdx = React.useMemo(() => {
    let lastNonFuture = -1;
    data.forEach((d, idx) => {
      if (!d.isFuture) {
        lastNonFuture = idx;
      }
    });
    return lastNonFuture === -1 ? 0 : lastNonFuture;
  }, [data]);

  const sortedKeyMetas = React.useMemo<CategoryKeyMeta[]>(() => {
    const pastMonthsCount = Math.max(1, currentMonthIdx + 1);
    const futureMonthsCount = Math.max(1, data.length - (currentMonthIdx + 1));

    const rawMetas = keys.map((key, origIdx) => {
      let lastActiveIdx = -1;
      let activeMonthsCount = 0;
      let totalInWindow = 0;
      let historicalSum = 0;
      let futureSum = 0;

      data.forEach((row, idx) => {
        const val = typeof row[key] === "number" ? Number(row[key]) : 0;
        if (val > 0) {
          if (idx > lastActiveIdx) lastActiveIdx = idx;
          activeMonthsCount += 1;
          totalInWindow += val;
          if (row.isFuture) {
            futureSum += val;
          } else {
            historicalSum += val;
          }
        }
      });

      const historicalAvg = historicalSum / pastMonthsCount;
      const futureAvg = futureSum / futureMonthsCount;
      const currentMonthAmount =
        currentMonthIdx >= 0 && typeof data[currentMonthIdx]?.[key] === "number"
          ? Number(data[currentMonthIdx][key])
          : 0;

      const trendPercent = historicalAvg > 0 ? ((futureAvg - historicalAvg) / historicalAvg) * 100 : 0;

      return {
        key,
        origIdx,
        lastActiveIdx,
        activeMonthsCount,
        totalInWindow,
        historicalAvg,
        futureAvg,
        currentMonthAmount,
        trendPercent,
      };
    });

    rawMetas.sort((a, b) => {
      if (a.lastActiveIdx !== b.lastActiveIdx) {
        return b.lastActiveIdx - a.lastActiveIdx;
      }
      if (Math.abs(b.futureAvg - a.futureAvg) > 0.01) {
        return b.futureAvg - a.futureAvg;
      }
      if (Math.abs(b.totalInWindow - a.totalInWindow) > 0.01) {
        return b.totalInWindow - a.totalInWindow;
      }
      return a.origIdx - b.origIdx;
    });

    const totalFutureAvgAll = rawMetas.reduce((acc, m) => acc + m.futureAvg, 0);

    return rawMetas.map((meta, sortedIdx) => ({
      key: meta.key,
      color: getChartSeriesColor(sortedIdx),
      lastActiveIdx: meta.lastActiveIdx,
      activeMonthsCount: meta.activeMonthsCount,
      totalInWindow: meta.totalInWindow,
      historicalAvg: meta.historicalAvg,
      futureAvg: meta.futureAvg,
      currentMonthAmount: meta.currentMonthAmount,
      trendPercent: meta.trendPercent,
      sharePercent: totalFutureAvgAll > 0 ? (meta.futureAvg / totalFutureAvgAll) * 100 : 0,
    }));
  }, [data, keys, currentMonthIdx]);

  const sortedKeys = React.useMemo(() => sortedKeyMetas.map((m) => m.key), [sortedKeyMetas]);

  const chartConfig = React.useMemo(() => {
    const config: ChartConfig = {};
    sortedKeyMetas.forEach((meta) => {
      config[meta.key] = {
        label: meta.key,
        color: meta.color,
      };
    });
    return config;
  }, [sortedKeyMetas]);

  const visibleKeyMetas = React.useMemo(
    () => sortedKeyMetas.filter((m) => !hiddenKeys.has(m.key)),
    [sortedKeyMetas, hiddenKeys],
  );

  const activeMonthIdx = React.useMemo(() => {
    const candidate = hoveredMonthIdx ?? pinnedMonthIdx ?? currentMonthIdx;
    if (candidate >= 0 && candidate < data.length) return candidate;
    return currentMonthIdx;
  }, [hoveredMonthIdx, pinnedMonthIdx, currentMonthIdx, data.length]);

  const inspectedMonth = React.useMemo(() => {
    const row = data[activeMonthIdx];
    if (!row) return null;

    const rawItems = [...visibleKeyMetas]
      .reverse()
      .map((meta) => {
        const value = typeof row[meta.key] === "number" ? Number(row[meta.key]) : 0;
        return {
          key: meta.key,
          color: meta.color,
          value,
        };
      })
      .filter((item) => item.value > 0);

    const total = rawItems.reduce((acc, item) => acc + item.value, 0);
    const items = rawItems.map((item) => ({
      ...item,
      pct: total > 0 ? (item.value / total) * 100 : 0,
    }));

    return {
      index: activeMonthIdx,
      month: String(row.month ?? ""),
      isFuture: Boolean(row.isFuture),
      isCurrent: activeMonthIdx === currentMonthIdx,
      items,
      total,
    };
  }, [data, activeMonthIdx, currentMonthIdx, visibleKeyMetas]);

  const transformedData = React.useMemo(() => {
    return data.map((d, index) => {
      const isFuture = Boolean(d.isFuture);
      const isBoundary = index === currentMonthIdx;
      const monthStr = String(d.month);

      const newObj: ChartRowData = {
        month: monthStr,
        shortMonth: formatShortMonth(monthStr),
        isFuture,
      };

      sortedKeys.forEach((key) => {
        const isHidden = hiddenKeys.has(key);
        const numericVal = !isHidden && typeof d[key] === "number" ? Number(d[key]) : 0;

        if (!isFuture && !isBoundary) {
          newObj[`${key}_past`] = numericVal;
        } else if (isBoundary) {
          newObj[`${key}_past`] = numericVal;
          newObj[`${key}_future`] = numericVal;
        } else {
          newObj[`${key}_future`] = numericVal;
        }
      });

      return newObj;
    });
  }, [data, sortedKeys, hiddenKeys, currentMonthIdx]);

  const summaryStats = React.useMemo(() => {
    let currentMonthTotal = 0;
    let activeCategoriesInCurrent = 0;
    let visibleFutureAvgSum = 0;
    let visibleHistAvgSum = 0;
    let topCategory: CategoryKeyMeta | null = null;

    visibleKeyMetas.forEach((meta) => {
      if (meta.currentMonthAmount > 0) {
        currentMonthTotal += meta.currentMonthAmount;
        activeCategoriesInCurrent += 1;
      }
      visibleFutureAvgSum += meta.futureAvg;
      visibleHistAvgSum += meta.historicalAvg;

      if (!topCategory || meta.futureAvg > topCategory.futureAvg) {
        topCategory = meta;
      }
    });

    const overallTrendPercent =
      visibleHistAvgSum > 0 ? ((visibleFutureAvgSum - visibleHistAvgSum) / visibleHistAvgSum) * 100 : 0;

    const topCategoryShare =
      topCategory && visibleFutureAvgSum > 0
        ? ((topCategory as CategoryKeyMeta).futureAvg / visibleFutureAvgSum) * 100
        : 0;

    return {
      currentMonthTotal,
      activeCategoriesInCurrent,
      visibleFutureAvgSum,
      overallTrendPercent,
      topCategory: topCategory as CategoryKeyMeta | null,
      topCategoryShare,
    };
  }, [visibleKeyMetas]);

  const toggleKey = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const showAll = () => setHiddenKeys(new Set());
  const hideAll = () => setHiddenKeys(new Set(sortedKeys));
  const selectTop5 = () => {
    const top5ByFuture = [...sortedKeyMetas]
      .sort((a, b) => b.futureAvg - a.futureAvg)
      .slice(0, 5)
      .map((m) => m.key);
    const keepSet = new Set(top5ByFuture);
    const toHide = sortedKeys.filter((k) => !keepSet.has(k));
    setHiddenKeys(new Set(toHide));
  };

  if (data.length === 0 || keys.length === 0) {
    return (
      <ChartEmptyState
        title="Sem previsão por categoria"
        description="Nenhum dado disponível para previsão por categoria neste intervalo."
      />
    );
  }

  const boundaryShortMonth =
    currentMonthIdx >= 0 && transformedData[currentMonthIdx]
      ? String(transformedData[currentMonthIdx].shortMonth)
      : undefined;

  const displayedLegendMetas = showAllLegend ? sortedKeyMetas : sortedKeyMetas.slice(0, 9);

  return (
    <div className="@container w-full min-w-0 space-y-5">
      {/* 1. Cards de Resumo Executivo */}
      <div className="grid grid-cols-2 @xl:grid-cols-3 gap-2.5 sm:gap-3">
        <div className="surface-base flex min-w-0 flex-col justify-between rounded-xl p-3.5">
          <div className="flex items-center justify-between gap-1.5 text-xs text-text-secondary">
            <span className="truncate font-medium">Mês Atual ({boundaryShortMonth})</span>
            <Grid3X3 className="size-3.5 shrink-0 text-primary" />
          </div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1.5">
            <span className="text-metric-sm tabular-financial truncate text-foreground">
              {displayAmount(summaryStats.currentMonthTotal)}
            </span>
            <Badge variant="lavender" className="tabular-financial">
              {summaryStats.activeCategoriesInCurrent} cat.
            </Badge>
          </div>
        </div>

        <div className="surface-base flex min-w-0 flex-col justify-between rounded-xl p-3.5">
          <div className="flex items-center justify-between gap-1.5 text-xs text-text-secondary">
            <span className="truncate font-medium">Média Próx. 6 Meses</span>
            <CalendarRange className="size-3.5 shrink-0 text-info" />
          </div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1.5">
            <span className="text-metric-sm tabular-financial truncate text-foreground">
              {displayAmount(summaryStats.visibleFutureAvgSum)}
            </span>
            {Math.abs(summaryStats.overallTrendPercent) >= 1 && (
              <Badge
                variant={summaryStats.overallTrendPercent < 0 ? "success" : "expense"}
                className="tabular-financial"
              >
                {summaryStats.overallTrendPercent > 0 ? "+" : ""}
                {formatPercentage(summaryStats.overallTrendPercent, 0)}
              </Badge>
            )}
          </div>
        </div>

        <div className="col-span-2 @xl:col-span-1 flex min-w-0 flex-col justify-between rounded-xl border border-primary/30 bg-primary/10 p-3.5">
          <div className="flex items-center justify-between gap-1.5 text-xs text-primary">
            <span className="truncate font-semibold">Maior Peso nos Próx. 6 Meses</span>
            <Award className="size-3.5 shrink-0 text-primary" />
          </div>
          {summaryStats.topCategory ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: summaryStats.topCategory.color }}
                />
                <span className="text-metric-sm truncate text-foreground">
                  {summaryStats.topCategory.key}
                </span>
              </div>
              <Badge variant="lavender" className="tabular-financial">
                {displayAmount(summaryStats.topCategory.futureAvg)}/mês ({formatPercentage(summaryStats.topCategoryShare, 0)})
              </Badge>
            </div>
          ) : (
            <span className="mt-2 text-xs text-text-secondary">Nenhuma categoria selecionada</span>
          )}
        </div>
      </div>

      {/* 2. Gráfico Empilhado de Categorias */}
      <div className="surface-base space-y-3 rounded-2xl p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
          <div className="flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-full bg-primary" />
            <span>
              <strong className="text-foreground">Base → Topo:</strong> categorias contínuas e maiores ficam na base
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3.5 border-t border-dashed border-text-muted" />
              Realizado
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3.5 border-t-2 border-primary" />
              Previsão (6m)
            </span>
          </div>
        </div>

        <CategoryForecastAreaChart
          chartConfig={chartConfig}
          transformedData={transformedData}
          sortedKeyMetas={sortedKeyMetas}
          boundaryShortMonth={boundaryShortMonth}
          hoveredKey={hoveredKey}
          showBalance={showBalance}
          formatCompact={formatCompact}
          onHoverMonthChange={handleHoverMonthChange}
          onPinMonth={handlePinMonth}
          onHoverKeyChange={handleHoverKeyChange}
        />

        {/* Painel de Detalhes do Mês */}
        {inspectedMonth && (
          <div className="space-y-2.5 rounded-xl border border-border/70 bg-background/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-foreground">{inspectedMonth.month}</span>
                <Badge variant={inspectedMonth.isFuture ? "lavender" : "outline"} className="h-5 px-2 text-xs">
                  {inspectedMonth.isFuture ? "Previsão" : "Realizado"}
                </Badge>
                {inspectedMonth.isCurrent && (
                  <Badge variant="ghost" className="h-5 px-2 text-xs">
                    Mês atual
                  </Badge>
                )}
                {pinnedMonthIdx !== null && (
                  <button
                    type="button"
                    onClick={() => setPinnedMonthIdx(null)}
                    className="cursor-pointer text-xs font-medium text-primary hover:underline"
                  >
                    Desafixar
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-text-secondary">
                  Total ({inspectedMonth.items.length}{" "}
                  {inspectedMonth.items.length === 1 ? "categoria" : "categorias"}):
                </span>
                <span className="tabular-financial font-bold text-primary">
                  {displayAmount(inspectedMonth.total)}
                </span>
              </div>
            </div>

            {inspectedMonth.items.length > 0 ? (
              <div className="grid max-h-[160px] grid-cols-1 gap-x-4 gap-y-1.5 overflow-y-auto pr-1 @md:grid-cols-2">
                {inspectedMonth.items.map((item) => {
                  const isItemHovered = hoveredKey === item.key;
                  const isItemDimmed = Boolean(hoveredKey && !isItemHovered);

                  return (
                    <div
                      key={item.key}
                      onMouseEnter={() => setHoveredKey(item.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-opacity duration-150",
                        isItemHovered && "bg-surface-interactive",
                        isItemDimmed ? "opacity-35" : "opacity-100",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                        <span
                          className={cn(
                            "truncate",
                            isItemHovered ? "font-semibold text-foreground" : "font-medium text-text-secondary",
                          )}
                        >
                          {item.key}
                        </span>
                        <span className="tabular-financial shrink-0 font-mono text-xs text-text-secondary">
                          {formatPercentage(item.pct, 0)}
                        </span>
                      </div>
                      <span className="tabular-financial shrink-0 font-bold text-foreground">
                        {displayAmount(item.value)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-text-secondary">Nenhuma categoria ativa neste mês com os filtros atuais.</p>
            )}
          </div>
        )}

        {/* 3. Painel de Categorias & Filtros Interativos */}
        <div className="space-y-2.5 border-t border-border/60 pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-text-secondary">
              <Filter className="size-3.5 shrink-0 text-primary" />
              <span>
                Categorias ({visibleKeyMetas.length}/{sortedKeyMetas.length} ativas) — toque para filtrar
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {sortedKeyMetas.length > 5 && (
                <Button type="button" variant="ghost" size="xs" onClick={selectTop5}>
                  Top 5
                </Button>
              )}
              {hiddenKeys.size > 0 && (
                <Button type="button" variant="ghost" size="xs" onClick={showAll} className="text-primary">
                  Mostrar todas
                </Button>
              )}
              {hiddenKeys.size < sortedKeyMetas.length && sortedKeyMetas.length > 4 && (
                <Button type="button" variant="ghost" size="xs" onClick={hideAll}>
                  Ocultar todas
                </Button>
              )}
              {sortedKeyMetas.length > 9 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setShowAllLegend((prev) => !prev)}
                >
                  <span>{showAllLegend ? "Recolher" : `Ver todas (${sortedKeyMetas.length})`}</span>
                  {showAllLegend ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2 @xl:grid-cols-3">
            {displayedLegendMetas.map((meta, idx) => {
              const isHidden = hiddenKeys.has(meta.key);
              const isHovered = hoveredKey === meta.key;
              const isRising = meta.trendPercent > 3;
              const isFalling = meta.trendPercent < -3;

              return (
                <button
                  key={meta.key}
                  type="button"
                  onClick={() => toggleKey(meta.key)}
                  onMouseEnter={() => setHoveredKey(meta.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  title={isHidden ? "Toque para exibir no gráfico" : "Toque para ocultar do gráfico"}
                  className={cn(
                    "group flex min-w-0 cursor-pointer flex-col justify-between gap-2 rounded-xl border p-3 text-left transition-colors duration-150",
                    isHidden
                      ? "border-border/40 bg-background/40 opacity-45"
                      : isHovered
                        ? "border-glass-border-interactive bg-surface-interactive"
                        : "border-border/70 bg-surface-elevated/45 hover:bg-surface-elevated/80",
                  )}
                >
                  <div className="flex w-full min-w-0 items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} />
                      <span
                        className={cn(
                          "truncate text-xs font-semibold",
                          isHidden ? "line-through text-text-muted" : "text-foreground",
                        )}
                      >
                        {meta.key}
                      </span>
                    </div>

                    {idx === 0 && (
                      <Badge variant="outline" className="h-5 px-1.5 font-mono text-xs">
                        Base
                      </Badge>
                    )}
                  </div>

                  <div className="flex w-full flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="h-5 px-2 tabular-financial text-xs">
                      {formatPercentage(meta.sharePercent, 0)} do total
                    </Badge>

                    {isFalling ? (
                      <Badge variant="success" className="h-5 px-2 tabular-financial text-xs">
                        <ArrowDownRight className="size-3" />
                        {formatPercentage(Math.abs(meta.trendPercent), 0)}
                      </Badge>
                    ) : isRising ? (
                      <Badge variant="expense" className="h-5 px-2 tabular-financial text-xs">
                        <ArrowUpRight className="size-3" />+{formatPercentage(meta.trendPercent, 0)}
                      </Badge>
                    ) : (
                      <Badge variant="ghost" className="h-5 px-2 text-xs">
                        <Minus className="size-3" />
                        Estável
                      </Badge>
                    )}
                  </div>

                  <div className="flex w-full items-baseline justify-between gap-1.5 pt-0.5">
                    <span className="shrink-0 text-xs text-text-secondary">Média 6m:</span>
                    <strong className="tabular-financial text-xs sm:text-sm font-bold text-foreground whitespace-nowrap">
                      {displayAmount(meta.futureAvg)}
                    </strong>
                  </div>

                  <div className="h-1 w-full overflow-hidden rounded-full bg-surface-interactive">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(4, meta.sharePercent))}%`,
                        backgroundColor: meta.color,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
