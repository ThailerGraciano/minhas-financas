"use client";

import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  HandCoins,
  Info,
  PiggyBank,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import type { LoanOriginAccount, OriginAccountProgressionMonth } from "@/app/actions/loans";
import {
  CHART_AXIS_TICK_STYLE,
  CHART_GRADIENTS,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  CHART_TOOLTIP_CURSOR,
} from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartConfig, ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { GlassCard } from "@/components/ui/glass-card";
import { IconButton } from "@/components/ui/icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCompactCurrency, formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";

interface LoanOriginAccountCardProps {
  originAccounts: LoanOriginAccount[];
}

const formatCompetency = (monthStr: string) => {
  if (!monthStr) return "";
  const date = parseISO(`${monthStr}-01`);
  const formatted = format(date, "MMM/yyyy", { locale: ptBR });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

const formatShortMonth = (monthStr: string) => {
  if (!monthStr) return "";
  const date = parseISO(`${monthStr}-01`);
  const formatted = format(date, "MMM/yy", { locale: ptBR });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

const getAccountTypeLabel = (type: string) => {
  switch (type) {
    case "checking":
      return "Conta Corrente";
    case "savings":
      return "Poupança";
    case "wallet":
      return "Carteira";
    case "stash":
      return "Caixinha / Reserva";
    case "food":
      return "Alimentação";
    case "meal":
      return "Refeição";
    default:
      return type;
  }
};

const chartConfig = {
  projectedBalance: {
    label: "Saldo Projetado",
    color: CHART_SEMANTIC_COLORS.income,
  },
} satisfies ChartConfig;

interface TooltipPayloadItem {
  payload?: OriginAccountProgressionMonth;
}

function CustomProgressionTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadItem>;
  label?: string;
}) {
  if (!active || !payload?.length || !payload[0].payload) return null;
  const p = payload[0].payload;

  return (
    <div className="surface-glass-elevated border border-glass-border-elevated text-popover-foreground rounded-2xl p-3.5 min-w-[240px] space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5 font-semibold text-sm">
        <span className="flex items-center gap-1.5 text-foreground">
          <Calendar className="size-3.5 text-primary shrink-0" />
          {formatCompetency(label || p.month)}
        </span>
        <span className="text-xs text-text-secondary font-normal">Competência</span>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between items-center gap-3 text-text-secondary">
          <span>Saldo Inicial:</span>
          <span className="font-semibold text-foreground tabular-financial">
            {formatCurrency(p.startingBalance)}
          </span>
        </div>

        {p.loanReimbursements > 0 && (
          <div className="flex justify-between items-center gap-3 text-warning font-medium">
            <span className="flex items-center gap-1">
              <Coins className="size-3 shrink-0" /> (+) Devolução Empréstimo:
            </span>
            <span className="tabular-financial">{formatCurrency(p.loanReimbursements, { showSign: true })}</span>
          </div>
        )}

        {p.otherIncomes > 0 && (
          <div className="flex justify-between items-center gap-3 text-income font-medium">
            <span className="flex items-center gap-1">
              <TrendingUp className="size-3 shrink-0" /> (+) Outras Receitas:
            </span>
            <span className="tabular-financial">{formatCurrency(p.otherIncomes, { showSign: true })}</span>
          </div>
        )}

        {p.otherOutflows > 0 && (
          <div className="flex justify-between items-center gap-3 text-expense font-medium">
            <span>(-) Despesas Previstas:</span>
            <span className="tabular-financial">{formatCurrency(-p.otherOutflows)}</span>
          </div>
        )}

        <div className="border-t border-border/60 pt-1.5 flex justify-between items-center gap-3 font-bold text-sm">
          <span className="text-foreground">Saldo Projetado:</span>
          <span className={cn("tabular-financial", p.projectedBalance >= 0 ? "text-income" : "text-expense")}>
            {formatCurrency(p.projectedBalance)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function LoanOriginAccountCard({ originAccounts }: LoanOriginAccountCardProps) {
  const [selectedAccountId, setSelectedAccountId] = useState<number>(() => originAccounts[0]?.accountId ?? 0);
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
  const [showTableAllRows, setShowTableAllRows] = useState(false);

  const rawUid = useId();
  const uid = rawUid.replace(/:/g, "");
  const originFillId = `fillOriginBalance-${uid}`;

  const selectedAccount = useMemo(() => {
    return originAccounts.find((a) => a.accountId === selectedAccountId) || originAccounts[0] || null;
  }, [originAccounts, selectedAccountId]);

  if (!selectedAccount) return null;

  const totalGrowth = selectedAccount.finalProjectedBalance - selectedAccount.currentBalance;
  const growthPercent =
    selectedAccount.currentBalance > 0
      ? (totalGrowth / selectedAccount.currentBalance) * 100
      : totalGrowth > 0
        ? 100
        : 0;

  const progressionData = selectedAccount.monthlyProgression;
  const tableRows = showTableAllRows ? progressionData : progressionData.slice(0, 6);

  return (
    <Card variant="glass">
      <CardHeader className="pb-4 border-b border-border/60 px-5 sm:px-6 pt-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="size-10 rounded-xl bg-warning-soft text-warning border border-warning-border flex items-center justify-center shrink-0">
              <PiggyBank className="size-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-section-title text-foreground">Conta Origem do Dinheiro</CardTitle>
                <Badge variant="warning">Conta Credora</Badge>
              </div>
              <CardDescription className="text-xs mt-0.5">
                Conta de onde saiu o empréstimo, valor devido e progressão do saldo mês a mês
              </CardDescription>
            </div>
          </div>

          {/* Multiple origin accounts tabs */}
          {originAccounts.length > 1 && (
            <Tabs
              value={String(selectedAccount.accountId)}
              onValueChange={(val) => setSelectedAccountId(Number(val))}
              className="w-full sm:w-auto max-w-full"
            >
              <TabsList variant="default" className="w-full sm:w-auto flex-wrap h-auto justify-start sm:justify-center">
                {originAccounts.map((acc) => (
                  <TabsTrigger key={acc.accountId} value={String(acc.accountId)} className="text-xs">
                    {acc.accountName}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
        </div>
      </CardHeader>

      <CardContent className="px-5 sm:px-6 pb-2 pt-2 space-y-6">
        {/* KPI Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* 1. Saldo Atual */}
          <GlassCard level="base" padding="sm" className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-text-secondary">
              <span className="text-xs font-medium">Saldo Atual</span>
              <Wallet className="size-4 text-info shrink-0" />
            </div>
            <div>
              <div
                className={cn(
                  "text-metric tabular-financial",
                  selectedAccount.currentBalance >= 0 ? "text-foreground" : "text-expense",
                )}
              >
                {formatCurrency(selectedAccount.currentBalance)}
              </div>
              <p className="text-xs text-text-secondary mt-0.5 truncate">
                {selectedAccount.accountName} ({getAccountTypeLabel(selectedAccount.accountType)})
              </p>
            </div>
          </GlassCard>

          {/* 2. Valor que Devo pra Conta */}
          <GlassCard level="base" padding="sm" className="bg-warning-soft border-warning-border space-y-2">
            <div className="flex items-center justify-between gap-2 text-warning">
              <span className="text-xs font-medium">Devo pra Conta</span>
              <HandCoins className="size-4 shrink-0" />
            </div>
            <div>
              <div className="text-metric tabular-financial text-warning">
                {formatCurrency(selectedAccount.totalOwed)}
              </div>
              <p className="text-xs text-text-secondary mt-0.5 tabular-financial">
                {selectedAccount.loansCount}{" "}
                {selectedAccount.loansCount === 1 ? "empréstimo pendente" : "empréstimos pendentes"}
              </p>
            </div>
          </GlassCard>

          {/* 3. Outras Receitas Previstas */}
          <GlassCard level="base" padding="sm" className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-text-secondary">
              <span className="text-xs font-medium">Outras Receitas</span>
              <TrendingUp className="size-4 text-income shrink-0" />
            </div>
            <div>
              <div
                className={cn(
                  "text-metric tabular-financial",
                  selectedAccount.otherRevenuesTotal >= 0 ? "text-income" : "text-expense",
                )}
              >
                {formatCurrency(selectedAccount.otherRevenuesTotal, {
                  showSign: selectedAccount.otherRevenuesTotal > 0,
                })}
              </div>
              <p className="text-xs text-text-secondary mt-0.5">Aportes e receitas até a quitação</p>
            </div>
          </GlassCard>

          {/* 4. Valor Total Final da Conta */}
          <GlassCard level="base" padding="sm" className="bg-income-soft border-income-border space-y-2">
            <div className="flex items-center justify-between gap-2 text-income">
              <span className="text-xs font-semibold">Valor Total Final</span>
              <CheckCircle2 className="size-4 shrink-0" />
            </div>
            <div>
              <div className="text-metric tabular-financial text-foreground">
                {formatCurrency(selectedAccount.finalProjectedBalance)}
              </div>
              <div
                className={cn(
                  "flex items-center gap-0.5 text-xs font-semibold mt-0.5 tabular-financial flex-wrap",
                  totalGrowth >= 0 ? "text-income" : "text-expense",
                )}
              >
                {totalGrowth >= 0 ? (
                  <ArrowUpRight className="size-3.5 shrink-0" />
                ) : (
                  <ArrowDownRight className="size-3.5 shrink-0" />
                )}
                <span>{formatCurrency(totalGrowth, { showSign: totalGrowth > 0 })}</span>
                <span>
                  ({growthPercent > 0 ? `+${formatPercentage(growthPercent, 1)}` : formatPercentage(growthPercent, 1)})
                </span>
              </div>
            </div>
          </GlassCard>
        </div>

        {/* View Switch: Gráfico vs Tabela */}
        <div className="space-y-4 pt-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <TrendingUp className="size-4 text-primary shrink-0" />
                Progressão do Saldo da Conta Origem
              </h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Evolução com as parcelas dos empréstimos somadas às outras receitas mês a mês
              </p>
            </div>

            <Tabs
              value={viewMode}
              onValueChange={(val) => setViewMode(val as "chart" | "table")}
              className="self-start sm:self-auto shrink-0"
            >
              <TabsList variant="default">
                <TabsTrigger value="chart" className="text-xs">
                  Gráfico
                </TabsTrigger>
                <TabsTrigger value="table" className="text-xs">
                  Tabela Mês a Mês
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {/* Mode 1: Chart */}
          {viewMode === "chart" && progressionData.length > 0 && (
            <div className="surface-base rounded-2xl p-3 sm:p-4">
              <ChartContainer config={chartConfig} className="h-[280px] sm:h-[300px] w-full aspect-auto">
                <AreaChart
                  accessibilityLayer
                  data={progressionData}
                  margin={{ top: 16, right: 12, left: -8, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id={originFillId} x1="0" y1="0" x2="0" y2="1">
                      {CHART_GRADIENTS.income.stops.map((stop) => (
                        <stop
                          key={stop.offset}
                          offset={stop.offset}
                          stopColor={stop.stopColor}
                          stopOpacity={stop.stopOpacity}
                        />
                      ))}
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...CHART_GRID_PROPS} />
                  <XAxis
                    dataKey="month"
                    tickFormatter={formatShortMonth}
                    tickLine={false}
                    tickMargin={10}
                    axisLine={false}
                    tick={CHART_AXIS_TICK_STYLE}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tickMargin={4}
                    tickFormatter={(value: number) => (value === 0 ? "R$ 0" : formatCompactCurrency(value))}
                    tick={CHART_AXIS_TICK_STYLE}
                    width={72}
                  />
                  <ChartTooltip cursor={CHART_TOOLTIP_CURSOR} content={<CustomProgressionTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="projectedBalance"
                    stroke={CHART_SEMANTIC_COLORS.income}
                    strokeWidth={2.5}
                    fill={`url(#${originFillId})`}
                    activeDot={{
                      r: 4.5,
                      fill: CHART_SEMANTIC_COLORS.income,
                      stroke: "var(--background)",
                      strokeWidth: 2,
                    }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ChartContainer>
            </div>
          )}

          {/* Mode 2: Table */}
          {viewMode === "table" && progressionData.length > 0 && (
            <div className="space-y-2">
              <div className="surface-base rounded-2xl overflow-hidden">
                <Table>
                  <TableHeader className="bg-surface-elevated/60">
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Mês</TableHead>
                      <TableHead className="text-right">Saldo Anterior</TableHead>
                      <TableHead className="text-right text-warning">(+) Empréstimo</TableHead>
                      <TableHead className="text-right text-income">(+) Outras Receitas</TableHead>
                      <TableHead className="text-right">Total Mês</TableHead>
                      <TableHead className="text-right font-bold text-foreground">Saldo Projetado</TableHead>
                      <TableHead className="w-[50px]" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tableRows.map((row) => (
                      <TableRow key={row.month}>
                        <TableCell className="font-semibold text-foreground">{formatCompetency(row.month)}</TableCell>
                        <TableCell className="text-right text-text-secondary tabular-financial">
                          {formatCurrency(row.startingBalance)}
                        </TableCell>
                        <TableCell className="text-right tabular-financial">
                          {row.loanReimbursements > 0 ? (
                            <span className="font-semibold text-warning">
                              {formatCurrency(row.loanReimbursements, { showSign: true })}
                            </span>
                          ) : (
                            <span className="text-text-muted">-</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-financial">
                          {row.otherIncomes > 0 ? (
                            <span className="font-semibold text-income">
                              {formatCurrency(row.otherIncomes, { showSign: true })}
                            </span>
                          ) : (
                            <span className="text-text-muted">-</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-financial">
                          {row.netMonth > 0 ? (
                            <span className="text-income">{formatCurrency(row.netMonth, { showSign: true })}</span>
                          ) : row.netMonth < 0 ? (
                            <span className="text-expense">{formatCurrency(row.netMonth)}</span>
                          ) : (
                            <span className="text-text-secondary">{formatCurrency(row.netMonth)}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-bold text-foreground tabular-financial">
                          {formatCurrency(row.projectedBalance)}
                        </TableCell>
                        <TableCell>
                          {(row.loanItems.length > 0 || row.otherItems.length > 0) && (
                            <Popover>
                              <PopoverTrigger asChild>
                                <IconButton
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  aria-label={`Detalhamento de ${formatCompetency(row.month)}`}
                                  tooltip="Ver detalhamento"
                                  className="text-text-secondary hover:text-foreground"
                                >
                                  <Info className="size-3.5" />
                                </IconButton>
                              </PopoverTrigger>
                              <PopoverContent className="w-72 p-3.5 space-y-2.5 text-xs" align="end">
                                <p className="font-semibold text-foreground border-b border-border/60 pb-1.5">
                                  Detalhamento de {formatCompetency(row.month)}
                                </p>
                                {row.loanItems.length > 0 && (
                                  <div className="space-y-1">
                                    <span className="font-medium text-warning block">Devoluções de Empréstimo:</span>
                                    {row.loanItems.map((item, idx) => (
                                      <div
                                        key={idx}
                                        className="flex justify-between gap-2 text-text-secondary pl-2"
                                      >
                                        <span className="truncate max-w-[170px]">{item.description}</span>
                                        <span className="font-medium text-foreground tabular-financial shrink-0">
                                          {formatCurrency(item.amount)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {row.otherItems.length > 0 && (
                                  <div className="space-y-1">
                                    <span className="font-medium text-income block">
                                      Outras Receitas Previstas:
                                    </span>
                                    {row.otherItems.map((item, idx) => (
                                      <div
                                        key={idx}
                                        className="flex justify-between gap-2 text-text-secondary pl-2"
                                      >
                                        <span className="truncate max-w-[170px]">{item.description}</span>
                                        <span className="font-medium text-foreground tabular-financial shrink-0">
                                          {formatCurrency(item.amount)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </PopoverContent>
                            </Popover>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {progressionData.length > 6 && (
                <div className="flex justify-center pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowTableAllRows((prev) => !prev)}
                    className="gap-1.5"
                  >
                    {showTableAllRows ? (
                      <>
                        <ChevronUp className="size-3.5" /> Ver menos meses
                      </>
                    ) : (
                      <>
                        <ChevronDown className="size-3.5" /> Ver todos os {progressionData.length} meses até a quitação
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

