"use client";

import {
  CHART_AXIS_TICK_STYLE,
  CHART_BAR_CURSOR,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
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
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Minus,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceLine, XAxis, YAxis } from "recharts";

type ChartRowData = Record<string, string | number | boolean>;

type TooltipPayloadItem = {
  dataKey: string;
  name?: string;
  value: number;
  color?: string;
  fill?: string;
  payload: ChartRowData;
};

type CustomTooltipProps = {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  hoveredKey?: string | null;
  showBalance?: boolean;
};

type ExtendedTooltipPayload = TooltipPayloadItem & { originalDataKey: string };

type InstallmentKeyMeta = {
  key: string;
  color: string;
  lastActiveIdx: number;
  firstActiveIdx: number;
  activeMonthsCount: number;
  remainingAfterWindow: number;
  truePayoffScore: number;
  totalInWindow: number;
  currentMonthAmount: number;
  latestInstallmentLabel: string;
  endMonthLabel: string;
};

type MonthlyChangeItem = {
  name: string;
  amount: number;
  installment?: string;
};

type SixMonthVariationPoint = {
  month: string;
  shortMonth: string;
  total: number;
  prevTotal: number;
  monthlyDelta: number;
  cumulativeDelta: number;
  reliefAmount: number;
  increaseAmount: number;
  endingItems: MonthlyChangeItem[];
  startingItems: MonthlyChangeItem[];
};

function formatShortMonth(monthStr: string): string {
  return monthStr.replace(/\/(\d{2})(\d{2})$/, "/$2");
}

function parseInstallmentTag(tag: string | number | boolean | undefined): {
  current: number;
  total: number;
} | null {
  if (typeof tag !== "string") return null;
  const match = /^(\d+)\/(\d+)$/.exec(tag.trim());
  if (!match) return null;
  const current = Number(match[1]);
  const total = Number(match[2]);
  if (Number.isNaN(current) || Number.isNaN(total)) return null;
  return { current, total };
}

const StackedChartTooltip = ({
  active,
  payload,
  label,
  hoveredKey,
  showBalance = true,
}: CustomTooltipProps) => {
  const displayAmount = (value: number) => (showBalance ? formatCurrency(value) : MASKED_CURRENCY);

  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const uniqueEntries = payload.reduce((acc: ExtendedTooltipPayload[], entry: TooltipPayloadItem) => {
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
  const fullMonthLabel = String(payload[0]?.payload?.month ?? label ?? "");
  const isPastMonth = Boolean(payload[0]?.payload?.isPast);
  const hoveredEntry = hoveredKey ? uniqueEntries.find((entry) => entry.dataKey === hoveredKey) : undefined;
  const hoveredInstallmentText = hoveredEntry
    ? (hoveredEntry.payload[`${hoveredEntry.originalDataKey}_installment`] ??
      hoveredEntry.payload[`${hoveredEntry.dataKey}_installment`])
    : undefined;

  return (
    <div className="surface-glass-elevated pointer-events-none z-40 max-w-[270px] space-y-1.5 rounded-2xl px-3 py-2 text-xs text-popover-foreground">
      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-foreground">{fullMonthLabel}</span>
          <Badge variant={isPastMonth ? "outline" : "lavender"} className="h-5 px-2 text-xs">
            {isPastMonth ? "Histórico" : "Projeção"}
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
            {hoveredInstallmentText ? (
              <span className="shrink-0 font-mono text-xs text-text-secondary">
                ({String(hoveredInstallmentText)})
              </span>
            ) : null}
          </div>
          <span className="tabular-financial shrink-0 font-bold text-foreground">
            {displayAmount(Number(hoveredEntry.value))}
          </span>
        </div>
      )}
    </div>
  );
};

type VariationTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload: SixMonthVariationPoint }>;
  variationMode: "monthly" | "cumulative";
  showBalance?: boolean;
};

const VariationChartTooltip = ({
  active,
  payload,
  variationMode,
  showBalance = true,
}: VariationTooltipProps) => {
  const displayAmount = (value: number, showSign = false) =>
    showBalance ? formatCurrency(value, { showSign }) : MASKED_CURRENCY;

  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0]?.payload;
  if (!point) return null;

  const delta = variationMode === "monthly" ? point.monthlyDelta : point.cumulativeDelta;
  const isRelief = delta < -0.005;
  const isIncrease = delta > 0.005;

  return (
    <div className="surface-glass-elevated z-50 min-w-[240px] max-w-[310px] space-y-2 rounded-2xl p-3 text-xs text-popover-foreground">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5">
        <span className="font-bold text-foreground">{point.month}</span>
        <span className="tabular-financial text-xs text-text-secondary">
          Fatura: <strong className="text-foreground">{displayAmount(point.total)}</strong>
        </span>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-text-secondary">
            {variationMode === "monthly" ? "Variação no mês:" : "Diferença vs. mês atual:"}
          </span>
          <span
            className={cn(
              "tabular-financial font-bold",
              isRelief ? "text-income" : isIncrease ? "text-expense" : "text-text-secondary",
            )}
          >
            {displayAmount(delta, delta > 0)}
          </span>
        </div>

        {variationMode === "monthly" && Math.abs(point.cumulativeDelta) > 0.005 && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-text-secondary">Acumulado vs. hoje:</span>
            <span
              className={cn(
                "tabular-financial font-semibold",
                point.cumulativeDelta < 0 ? "text-income" : "text-expense",
              )}
            >
              {displayAmount(point.cumulativeDelta, point.cumulativeDelta > 0)}
            </span>
          </div>
        )}
      </div>

      {point.endingItems.length > 0 && (
        <div className="space-y-1 border-t border-border/60 pt-1.5">
          <div className="flex items-center gap-1 text-xs font-semibold text-income">
            <ArrowDownRight className="size-3.5" />
            <span>Parcelas que saem neste mês</span>
          </div>
          <div className="max-h-[110px] space-y-1 overflow-y-auto pr-1">
            {point.endingItems.map((item) => (
              <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-text-secondary">{item.name}</span>
                <span className="tabular-financial shrink-0 font-semibold text-income">
                  -{displayAmount(item.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {point.startingItems.length > 0 && (
        <div className="space-y-1 border-t border-border/60 pt-1.5">
          <div className="flex items-center gap-1 text-xs font-semibold text-expense">
            <ArrowUpRight className="size-3.5" />
            <span>Novas parcelas neste mês</span>
          </div>
          <div className="max-h-[110px] space-y-1 overflow-y-auto pr-1">
            {point.startingItems.map((item) => (
              <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-text-secondary">{item.name}</span>
                <span className="tabular-financial shrink-0 font-semibold text-expense">
                  +{displayAmount(item.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {point.endingItems.length === 0 && point.startingItems.length === 0 && (
        <p className="border-t border-border/60 pt-1.5 text-xs text-text-secondary">
          Nenhuma parcela termina ou inicia neste mês.
        </p>
      )}
    </div>
  );
};

type AreaChartMouseState = Parameters<NonNullable<React.ComponentProps<typeof AreaChart>["onMouseMove"]>>[0];
type AreaChartClickState = Parameters<NonNullable<React.ComponentProps<typeof AreaChart>["onClick"]>>[0];

const VARIATION_BAR_CONFIG: ChartConfig = {
  delta: {
    label: "Variação",
    color: CHART_SEMANTIC_COLORS.income,
  },
};

interface InstallmentsAreaChartProps {
  chartConfig: ChartConfig;
  transformedData: ChartRowData[];
  sortedKeyMetas: InstallmentKeyMeta[];
  boundaryShortMonth?: string;
  hoveredKey: string | null;
  showBalance: boolean;
  formatCompact: (val: number) => string;
  onHoverMonthChange: (idx: number | null) => void;
  onPinMonth: (idx: number) => void;
  onHoverKeyChange: (key: string | null) => void;
}

const InstallmentsAreaChart = React.memo(function InstallmentsAreaChart({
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
}: InstallmentsAreaChartProps) {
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
            <linearGradient key={meta.key} id={`fill-inst-${index}`} x1="0" y1="0" x2="0" y2="1">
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
          content={<StackedChartTooltip hoveredKey={hoveredKey} showBalance={showBalance} />}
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
                fill={`url(#fill-inst-${index})`}
                strokeDasharray="4 4"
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
                fill={`url(#fill-inst-${index})`}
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

interface SixMonthVariationBarChartProps {
  sixMonthVariations: SixMonthVariationPoint[];
  variationMode: "monthly" | "cumulative";
  showBalance: boolean;
  formatCompact: (val: number) => string;
}

const SixMonthVariationBarChart = React.memo(function SixMonthVariationBarChart({
  sixMonthVariations,
  variationMode,
  showBalance,
  formatCompact,
}: SixMonthVariationBarChartProps) {
  return (
    <ChartContainer config={VARIATION_BAR_CONFIG} className="h-[180px] sm:h-[210px] w-full aspect-auto">
      <BarChart accessibilityLayer data={sixMonthVariations} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid {...CHART_GRID_PROPS} />
        <XAxis dataKey="shortMonth" tickLine={false} tickMargin={8} axisLine={false} tick={CHART_AXIS_TICK_STYLE} />
        <YAxis
          tickLine={false}
          axisLine={false}
          tickFormatter={formatCompact}
          tick={CHART_AXIS_TICK_STYLE}
          width={64}
        />
        <ReferenceLine y={0} stroke="var(--chart-axis)" strokeDasharray="3 3" />
        <ChartTooltip
          cursor={CHART_BAR_CURSOR}
          content={<VariationChartTooltip variationMode={variationMode} showBalance={showBalance} />}
        />
        <Bar
          dataKey={variationMode === "monthly" ? "monthlyDelta" : "cumulativeDelta"}
          radius={[6, 6, 6, 6]}
          maxBarSize={44}
          isAnimationActive={false}
        >
          {sixMonthVariations.map((entry) => {
            const val = variationMode === "monthly" ? entry.monthlyDelta : entry.cumulativeDelta;
            const fill =
              val < -0.005
                ? CHART_SEMANTIC_COLORS.income
                : val > 0.005
                  ? CHART_SEMANTIC_COLORS.expense
                  : "var(--chart-axis)";
            return <Cell key={entry.month} fill={fill} />;
          })}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
});

export function InstallmentsStackedChart({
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
  const [variationMode, setVariationMode] = React.useState<"monthly" | "cumulative">("monthly");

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
    (value: number, showSign = false) => (showBalance ? formatCurrency(value, { showSign }) : MASKED_CURRENCY),
    [showBalance],
  );

  const formatCompact = React.useCallback(
    (val: number) => (showBalance ? formatCompactCurrency(val) : "••••"),
    [showBalance],
  );

  const currentMonthIdx = React.useMemo(() => {
    const idx = data.findIndex((d) => !d.isPast);
    return idx === -1 ? Math.max(0, data.length - 1) : idx;
  }, [data]);

  const sortedKeyMetas = React.useMemo<InstallmentKeyMeta[]>(() => {
    const rawMetas = keys.map((key, origIdx) => {
      let lastActiveIdx = -1;
      let firstActiveIdx = data.length;
      let activeMonthsCount = 0;
      let totalInWindow = 0;
      let latestInstallmentLabel = "";

      data.forEach((row, idx) => {
        const val = typeof row[key] === "number" ? Number(row[key]) : 0;
        if (val > 0) {
          if (idx > lastActiveIdx) lastActiveIdx = idx;
          if (idx < firstActiveIdx) firstActiveIdx = idx;
          activeMonthsCount += 1;
          totalInWindow += val;
          const instTag = row[`${key}_installment`];
          if (typeof instTag === "string") {
            latestInstallmentLabel = instTag;
          }
        }
      });

      const lastRowInst =
        lastActiveIdx >= 0 ? parseInstallmentTag(data[lastActiveIdx]?.[`${key}_installment`]) : null;
      const remainingAfterWindow =
        lastRowInst && lastRowInst.total > lastRowInst.current
          ? lastRowInst.total - lastRowInst.current
          : 0;

      const truePayoffScore = lastActiveIdx + remainingAfterWindow;

      const currentMonthAmount =
        currentMonthIdx >= 0 && typeof data[currentMonthIdx]?.[key] === "number"
          ? Number(data[currentMonthIdx][key])
          : 0;

      const currentRowInst = currentMonthIdx >= 0 ? data[currentMonthIdx]?.[`${key}_installment`] : undefined;
      if (typeof currentRowInst === "string") {
        latestInstallmentLabel = currentRowInst;
      }

      const endMonthRaw = lastActiveIdx >= 0 ? String(data[lastActiveIdx]?.month ?? "") : "";
      const endMonthLabel =
        remainingAfterWindow > 0
          ? `+${remainingAfterWindow} após ${formatShortMonth(endMonthRaw)}`
          : formatShortMonth(endMonthRaw);

      return {
        key,
        origIdx,
        lastActiveIdx,
        firstActiveIdx,
        activeMonthsCount,
        remainingAfterWindow,
        truePayoffScore,
        totalInWindow,
        currentMonthAmount,
        latestInstallmentLabel,
        endMonthLabel,
      };
    });

    rawMetas.sort((a, b) => {
      if (a.lastActiveIdx !== b.lastActiveIdx) return b.lastActiveIdx - a.lastActiveIdx;
      if (a.remainingAfterWindow !== b.remainingAfterWindow) return b.remainingAfterWindow - a.remainingAfterWindow;
      if (a.activeMonthsCount !== b.activeMonthsCount) return b.activeMonthsCount - a.activeMonthsCount;
      if (a.firstActiveIdx !== b.firstActiveIdx) return a.firstActiveIdx - b.firstActiveIdx;
      if (Math.abs(b.totalInWindow - a.totalInWindow) > 0.01) return b.totalInWindow - a.totalInWindow;
      return a.origIdx - b.origIdx;
    });

    return rawMetas.map((meta, sortedIdx) => ({
      key: meta.key,
      color: getChartSeriesColor(sortedIdx),
      lastActiveIdx: meta.lastActiveIdx,
      firstActiveIdx: meta.firstActiveIdx,
      activeMonthsCount: meta.activeMonthsCount,
      remainingAfterWindow: meta.remainingAfterWindow,
      truePayoffScore: meta.truePayoffScore,
      totalInWindow: meta.totalInWindow,
      currentMonthAmount: meta.currentMonthAmount,
      latestInstallmentLabel: meta.latestInstallmentLabel,
      endMonthLabel: meta.endMonthLabel,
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

    const items = [...visibleKeyMetas]
      .reverse()
      .map((meta) => {
        const value = typeof row[meta.key] === "number" ? Number(row[meta.key]) : 0;
        const installment =
          typeof row[`${meta.key}_installment`] === "string"
            ? String(row[`${meta.key}_installment`])
            : "";
        return {
          key: meta.key,
          color: meta.color,
          value,
          installment,
        };
      })
      .filter((item) => item.value > 0);

    const total = items.reduce((acc, item) => acc + item.value, 0);

    return {
      index: activeMonthIdx,
      month: String(row.month ?? ""),
      isPast: Boolean(row.isPast),
      isCurrent: activeMonthIdx === currentMonthIdx,
      items,
      total,
    };
  }, [data, activeMonthIdx, currentMonthIdx, visibleKeyMetas]);

  const transformedData = React.useMemo(() => {
    return data.map((d, index) => {
      const isPast = Boolean(d.isPast);
      const isBoundary = !isPast && (index === 0 || Boolean(data[index - 1]?.isPast));
      const monthStr = String(d.month);

      const newObj: ChartRowData = {
        month: monthStr,
        shortMonth: formatShortMonth(monthStr),
        isPast,
      };

      sortedKeys.forEach((key) => {
        const isHidden = hiddenKeys.has(key);
        const numericVal = !isHidden && typeof d[key] === "number" ? Number(d[key]) : 0;
        const instText = d[`${key}_installment`];

        if (instText !== undefined) {
          newObj[`${key}_installment`] = instText;
        }

        if (isPast) {
          newObj[`${key}_past`] = numericVal;
          if (instText) newObj[`${key}_past_installment`] = instText;
        } else if (isBoundary) {
          newObj[`${key}_past`] = numericVal;
          newObj[`${key}_future`] = numericVal;
          if (instText) {
            newObj[`${key}_past_installment`] = instText;
            newObj[`${key}_future_installment`] = instText;
          }
        } else {
          newObj[`${key}_future`] = numericVal;
          if (instText) newObj[`${key}_future_installment`] = instText;
        }
      });

      return newObj;
    });
  }, [data, sortedKeys, hiddenKeys]);

  const sixMonthVariations = React.useMemo<SixMonthVariationPoint[]>(() => {
    if (data.length === 0 || currentMonthIdx < 0) return [];

    const getMonthTotal = (row: ChartRowData): number => {
      return sortedKeys.reduce((acc, key) => {
        if (hiddenKeys.has(key)) return acc;
        const val = row[key];
        return acc + (typeof val === "number" ? val : 0);
      }, 0);
    };

    let runningCumulativeDelta = 0;
    const points: SixMonthVariationPoint[] = [];

    for (let offset = 1; offset <= 6; offset++) {
      const targetIdx = currentMonthIdx + offset;
      if (targetIdx >= data.length) break;

      const prevRow = data[targetIdx - 1];
      const currRow = data[targetIdx];
      const prevTotal = getMonthTotal(prevRow);
      const total = getMonthTotal(currRow);

      let reliefAmount = 0;
      let increaseAmount = 0;
      const endingItems: MonthlyChangeItem[] = [];
      const startingItems: MonthlyChangeItem[] = [];

      sortedKeys.forEach((key) => {
        if (hiddenKeys.has(key)) return;
        const prevVal = typeof prevRow[key] === "number" ? Number(prevRow[key]) : 0;
        const currVal = typeof currRow[key] === "number" ? Number(currRow[key]) : 0;
        const diff = currVal - prevVal;

        if (diff < -0.005) {
          const drop = Math.abs(diff);
          reliefAmount += drop;
          endingItems.push({
            name: key,
            amount: drop,
            installment:
              typeof prevRow[`${key}_installment`] === "string"
                ? String(prevRow[`${key}_installment`])
                : undefined,
          });
        } else if (diff > 0.005) {
          const installmentLabel =
            typeof currRow[`${key}_installment`] === "string"
              ? String(currRow[`${key}_installment`])
              : undefined;
          const isFirstInstallment =
            currRow[`${key}_is_first`] === true ||
            (installmentLabel !== undefined && installmentLabel.startsWith("1/"));

          if (isFirstInstallment) {
            increaseAmount += diff;
            startingItems.push({
              name: key,
              amount: diff,
              installment: installmentLabel,
            });
          }
        }
      });

      endingItems.sort((a, b) => b.amount - a.amount);
      startingItems.sort((a, b) => b.amount - a.amount);

      const monthlyDelta = Math.round((increaseAmount - reliefAmount) * 100) / 100;
      runningCumulativeDelta = Math.round((runningCumulativeDelta + monthlyDelta) * 100) / 100;

      const monthStr = String(currRow.month);
      points.push({
        month: monthStr,
        shortMonth: formatShortMonth(monthStr),
        total,
        prevTotal,
        monthlyDelta,
        cumulativeDelta: runningCumulativeDelta,
        reliefAmount,
        increaseAmount,
        endingItems,
        startingItems,
      });
    }

    return points;
  }, [data, currentMonthIdx, sortedKeys, hiddenKeys]);

  const summaryStats = React.useMemo(() => {
    if (data.length === 0 || currentMonthIdx < 0) {
      return {
        currentTotal: 0,
        activeInCurrentCount: 0,
        sixthMonthPoint: null as SixMonthVariationPoint | null,
        bestReliefPoint: null as SixMonthVariationPoint | null,
      };
    }

    const currRow = data[currentMonthIdx];
    let currentTotal = 0;
    let activeInCurrentCount = 0;

    sortedKeys.forEach((key) => {
      if (hiddenKeys.has(key)) return;
      const val = typeof currRow[key] === "number" ? Number(currRow[key]) : 0;
      if (val > 0) {
        currentTotal += val;
        activeInCurrentCount += 1;
      }
    });

    const sixthMonthPoint =
      sixMonthVariations.length > 0 ? sixMonthVariations[sixMonthVariations.length - 1] : null;

    let bestReliefPoint: SixMonthVariationPoint | null = null;
    for (const pt of sixMonthVariations) {
      if (pt.monthlyDelta < -0.005) {
        if (!bestReliefPoint || pt.monthlyDelta < bestReliefPoint.monthlyDelta) {
          bestReliefPoint = pt;
        }
      }
    }

    return {
      currentTotal,
      activeInCurrentCount,
      sixthMonthPoint,
      bestReliefPoint,
    };
  }, [data, currentMonthIdx, sortedKeys, hiddenKeys, sixMonthVariations]);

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

  if (data.length === 0 || keys.length === 0) {
    return (
      <ChartEmptyState
        title="Sem parcelamentos projetados"
        description="Nenhuma despesa parcelada projetada para os próximos meses."
      />
    );
  }

  const boundaryShortMonth =
    currentMonthIdx >= 0 && transformedData[currentMonthIdx]
      ? String(transformedData[currentMonthIdx].shortMonth)
      : undefined;

  const displayedLegendMetas = showAllLegend ? sortedKeyMetas : sortedKeyMetas.slice(0, 8);
  const sixMonthNetDelta = summaryStats.sixthMonthPoint?.cumulativeDelta ?? 0;
  const sixMonthEffectiveBase = summaryStats.sixthMonthPoint
    ? summaryStats.sixthMonthPoint.total - sixMonthNetDelta
    : summaryStats.currentTotal;
  const sixMonthNetPercent = sixMonthEffectiveBase > 0 ? (sixMonthNetDelta / sixMonthEffectiveBase) * 100 : 0;

  return (
    <div className="@container w-full min-w-0 space-y-6">
      {/* 1. Resumo Executivo Compacto */}
      <div className="grid grid-cols-2 @xl:grid-cols-3 gap-2.5 sm:gap-3">
        <div className="surface-base flex min-w-0 flex-col justify-between rounded-xl p-3.5">
          <div className="flex items-center justify-between gap-1.5 text-xs text-text-secondary">
            <span className="truncate font-medium">Mês Atual ({boundaryShortMonth})</span>
            <Layers className="size-3.5 shrink-0 text-primary" />
          </div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-metric-sm tabular-financial truncate text-foreground">
              {displayAmount(summaryStats.currentTotal)}
            </span>
            <Badge variant="lavender" className="tabular-financial">
              {summaryStats.activeInCurrentCount}{" "}
              {summaryStats.activeInCurrentCount === 1 ? "ativa" : "ativas"}
            </Badge>
          </div>
        </div>

        <div className="surface-base flex min-w-0 flex-col justify-between rounded-xl p-3.5">
          <div className="flex items-center justify-between gap-1.5 text-xs text-text-secondary">
            <span className="truncate font-medium">
              Em 6 Meses ({summaryStats.sixthMonthPoint?.shortMonth ?? "—"})
            </span>
            <CalendarClock className="size-3.5 shrink-0 text-info" />
          </div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1.5">
            <span className="text-metric-sm tabular-financial truncate text-foreground">
              {displayAmount(summaryStats.sixthMonthPoint?.total ?? 0)}
            </span>
            {Math.abs(sixMonthNetDelta) > 0.01 && (
              <Badge variant={sixMonthNetDelta < 0 ? "success" : "expense"} className="tabular-financial">
                {sixMonthNetDelta > 0 ? "+" : ""}
                {formatPercentage(sixMonthNetPercent, 0)}
              </Badge>
            )}
          </div>
        </div>

        <div className="col-span-2 @xl:col-span-1 flex min-w-0 flex-col justify-between rounded-xl border border-income-border bg-income-soft p-3.5">
          <div className="flex items-center justify-between gap-1.5 text-xs text-income">
            <span className="truncate font-semibold">
              {sixMonthNetDelta <= 0.005 ? "Alívio Previsto em 6 Meses" : "Variação Prevista em 6 Meses"}
            </span>
            <Sparkles className="size-3.5 shrink-0 text-income" />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span
              className={cn(
                "text-metric-sm tabular-financial",
                sixMonthNetDelta < -0.005
                  ? "text-income"
                  : sixMonthNetDelta > 0.005
                    ? "text-expense"
                    : "text-foreground",
              )}
            >
              {sixMonthNetDelta < -0.005
                ? `-${displayAmount(Math.abs(sixMonthNetDelta))}/mês`
                : sixMonthNetDelta > 0.005
                  ? `+${displayAmount(sixMonthNetDelta)}/mês`
                  : "Estável"}
            </span>
            {summaryStats.bestReliefPoint && (
              <Badge variant="success" className="tabular-financial max-w-full truncate">
                Queda em {summaryStats.bestReliefPoint.shortMonth} (
                {displayAmount(Math.abs(summaryStats.bestReliefPoint.monthlyDelta))})
              </Badge>
            )}
          </div>
        </div>
      </div>

      {/* 2. Gráfico Principal de Camadas Empilhadas */}
      <div className="surface-base space-y-3 rounded-2xl p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
          <div className="flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-full bg-primary" />
            <span>
              <strong className="text-foreground">Base → Topo:</strong> parcelamentos mais longos ficam na base
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3.5 border-t border-dashed border-text-muted" />
              Histórico
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3.5 border-t-2 border-primary" />
              Projeção
            </span>
          </div>
        </div>

        <InstallmentsAreaChart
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

        {inspectedMonth && (
          <div className="space-y-2.5 rounded-xl border border-border/70 bg-background/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-foreground">{inspectedMonth.month}</span>
                <Badge variant={inspectedMonth.isPast ? "outline" : "lavender"} className="h-5 px-2 text-xs">
                  {inspectedMonth.isPast ? "Histórico" : "Projeção"}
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
                  {inspectedMonth.items.length === 1 ? "parcela" : "parcelas"}):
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
                        {item.installment && (
                          <span className="tabular-financial shrink-0 rounded bg-surface-interactive px-1.5 py-0.5 font-mono text-xs text-text-secondary">
                            {item.installment}
                          </span>
                        )}
                      </div>
                      <span className="tabular-financial shrink-0 font-bold text-foreground">
                        {displayAmount(item.value)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-text-secondary">Nenhuma parcela ativa neste mês com os filtros atuais.</p>
            )}
          </div>
        )}

        {/* Legenda Interativa Compacta */}
        <div className="space-y-2 border-t border-border/60 pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-secondary">
              Parcelamentos ({visibleKeyMetas.length}/{sortedKeyMetas.length} visíveis) — toque para filtrar
            </span>
            <div className="flex items-center gap-1.5">
              {hiddenKeys.size > 0 && (
                <Button type="button" variant="ghost" size="xs" onClick={() => setHiddenKeys(new Set())} className="text-primary">
                  Mostrar todos
                </Button>
              )}
              {sortedKeyMetas.length > 8 && (
                <Button type="button" variant="ghost" size="xs" onClick={() => setShowAllLegend((prev) => !prev)}>
                  <span>{showAllLegend ? "Recolher" : `Ver todos (${sortedKeyMetas.length})`}</span>
                  {showAllLegend ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-1.5 @sm:grid-cols-2 @xl:grid-cols-3">
            {displayedLegendMetas.map((meta, idx) => {
              const isHidden = hiddenKeys.has(meta.key);
              const isHovered = hoveredKey === meta.key;

              return (
                <button
                  key={meta.key}
                  type="button"
                  onClick={() => toggleKey(meta.key)}
                  onMouseEnter={() => setHoveredKey(meta.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  className={cn(
                    "flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors duration-150",
                    isHidden
                      ? "border-border/40 bg-background/40 line-through opacity-45"
                      : isHovered
                        ? "border-glass-border-interactive bg-surface-interactive"
                        : "border-border/70 bg-surface-elevated/45 hover:bg-surface-elevated/80",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} />
                    <span className="truncate font-medium text-foreground">{meta.key}</span>
                  </div>
                  <span className="shrink-0 rounded bg-surface-interactive px-1.5 py-0.5 font-mono text-xs text-text-secondary">
                    {idx === 0 ? "Base • " : ""}
                    {meta.endMonthLabel || meta.latestInstallmentLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Alívio e Variação nos Próximos 6 Meses */}
      {sixMonthVariations.length > 0 && (
        <div className="surface-base space-y-4 rounded-2xl p-3.5 sm:p-4">
          <div className="flex flex-col justify-between gap-2.5 @lg:flex-row @lg:items-center">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border border-income-border bg-income-soft text-income">
                <TrendingDown className="size-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-foreground">
                    Alívio e Variação nos Próximos 6 Meses
                  </h3>
                  <Badge variant="success">Mês a Mês</Badge>
                </div>
                <p className="mt-0.5 text-xs text-text-secondary">
                  Valores que diminuirão (alívio) ou aumentarão nas faturas de parcelamentos a cada mês
                </p>
              </div>
            </div>

            <div className="inline-flex shrink-0 items-center self-start rounded-xl border border-border bg-background/70 p-1 @lg:self-center">
              <Button
                type="button"
                size="xs"
                variant={variationMode === "monthly" ? "default" : "ghost"}
                onClick={() => setVariationMode("monthly")}
              >
                No Mês (vs. anterior)
              </Button>
              <Button
                type="button"
                size="xs"
                variant={variationMode === "cumulative" ? "default" : "ghost"}
                onClick={() => setVariationMode("cumulative")}
              >
                Acumulado (vs. hoje)
              </Button>
            </div>
          </div>

          <SixMonthVariationBarChart
            sixMonthVariations={sixMonthVariations}
            variationMode={variationMode}
            showBalance={showBalance}
            formatCompact={formatCompact}
          />

          <div className="grid grid-cols-2 gap-2 @md:grid-cols-3 @2xl:grid-cols-6">
            {sixMonthVariations.map((pt) => {
              const delta = variationMode === "monthly" ? pt.monthlyDelta : pt.cumulativeDelta;
              const isRelief = delta < -0.005;
              const isIncrease = delta > 0.005;

              return (
                <div
                  key={pt.month}
                  className={cn(
                    "flex min-w-0 flex-col justify-between gap-1.5 rounded-xl border p-2.5 transition-colors duration-150",
                    isRelief
                      ? "border-income-border bg-income-soft"
                      : isIncrease
                        ? "border-expense-border bg-expense-soft"
                        : "border-border bg-background/50",
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-foreground">{pt.shortMonth}</span>
                    {isRelief ? (
                      <Badge variant="success" className="h-5 px-1.5 text-xs">
                        <ArrowDownRight className="size-3" />
                        Alívio
                      </Badge>
                    ) : isIncrease ? (
                      <Badge variant="expense" className="h-5 px-1.5 text-xs">
                        <ArrowUpRight className="size-3" />
                        Aumento
                      </Badge>
                    ) : (
                      <Badge variant="ghost" className="h-5 px-1.5 text-xs">
                        <Minus className="size-3" />
                        Mantém
                      </Badge>
                    )}
                  </div>

                  <div>
                    <div
                      className={cn(
                        "tabular-financial truncate text-xs sm:text-sm font-bold",
                        isRelief ? "text-income" : isIncrease ? "text-expense" : "text-text-secondary",
                      )}
                    >
                      {isRelief
                        ? `-${displayAmount(Math.abs(delta))}`
                        : isIncrease
                          ? `+${displayAmount(delta)}`
                          : displayAmount(0)}
                    </div>
                    <div className="tabular-financial mt-0.5 truncate text-xs text-text-secondary">
                      Total: {displayAmount(pt.total)}
                    </div>
                  </div>

                  <div className="truncate border-t border-border/60 pt-1 text-xs text-text-secondary">
                    {pt.endingItems.length > 0 ? (
                      <span className="flex items-center gap-1 truncate text-income">
                        <CheckCircle2 className="size-3 shrink-0" />
                        <span className="truncate">
                          {pt.endingItems.length === 1
                            ? `Sai: ${pt.endingItems[0].name}`
                            : `${pt.endingItems.length} parcelas saem`}
                        </span>
                      </span>
                    ) : pt.startingItems.length > 0 ? (
                      <span className="truncate text-expense">+{pt.startingItems.length} nova(s)</span>
                    ) : (
                      <span>Sem términos</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
