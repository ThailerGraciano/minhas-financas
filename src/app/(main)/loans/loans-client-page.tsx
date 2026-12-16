"use client";

import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { HandCoins, Landmark, Percent, PiggyBank, Trash2, TrendingDown } from "lucide-react";
import { useId, useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { getLoansPageData } from "@/app/actions/loans";
import {
  CHART_AXIS_TICK_STYLE,
  CHART_GRADIENTS,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  CHART_TOOLTIP_CURSOR,
} from "@/components/charts/chart-theme";
import { LoanDeleteDialog } from "@/components/loan-delete-dialog";
import { LoanDetailsDialog } from "@/components/loan-details-dialog";
import { LoanFormDialog } from "@/components/loan-form-dialog";
import { LoanOriginAccountCard } from "@/components/loan-origin-account-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip } from "@/components/ui/chart";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Progress } from "@/components/ui/progress";
import { formatCompactCurrency, formatCurrency, formatPercentage } from "@/lib/format-currency";

type LoansPageData = Awaited<ReturnType<typeof getLoansPageData>>;

const chartConfig = {
  "Dívida Externa": {
    label: "Dívida Externa",
    color: CHART_SEMANTIC_COLORS.expense,
  },
  "Dívida Interna": {
    label: "Dívida Interna",
    color: CHART_SEMANTIC_COLORS.warning,
  },
} satisfies ChartConfig;

function formatAmortizationMonth(monthStr: string, short = false): string {
  if (!monthStr) return "";
  try {
    const parsed = parseISO(`${monthStr}-01`);
    if (Number.isNaN(parsed.getTime())) return monthStr;
    const formatted = format(parsed, short ? "MMM/yy" : "MMM/yyyy", { locale: ptBR });
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return monthStr;
  }
}

interface TooltipPayloadEntry {
  dataKey?: string | number;
  name?: string;
  value?: number;
  color?: string;
  fill?: string;
}

interface AmortizationTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadEntry>;
  label?: string;
}

function AmortizationTooltip({ active, payload, label }: AmortizationTooltipProps) {
  if (!active || !payload?.length) return null;

  return (
    <div className="surface-glass-elevated border border-glass-border-elevated text-popover-foreground rounded-2xl p-3.5 min-w-[220px] space-y-2 text-xs">
      <div className="font-semibold text-foreground border-b border-border/60 pb-1.5">
        {label ? formatAmortizationMonth(label) : ""}
      </div>
      <div className="flex flex-col gap-1.5">
        {payload.map((entry, index) => (
          <div key={String(entry.dataKey ?? index)} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="size-2.5 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || entry.fill }}
              />
              <span className="text-text-secondary font-medium truncate">{String(entry.dataKey ?? entry.name ?? "")}</span>
            </div>
            <span className="font-semibold text-foreground tabular-financial shrink-0">
              {formatCurrency(Number(entry.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LoansClientPage({ data }: { data: LoansPageData }) {
  const { loans, bankDebtTotal, personalDebtTotal, amortizationData, closingDay, originAccounts } = data;
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [loanToDeleteId, setLoanToDeleteId] = useState<string | null>(null);

  const rawUid = useId();
  const uid = rawUid.replace(/:/g, "");
  const bankFillId = `fillBankDebt-${uid}`;
  const personalFillId = `fillPersonalDebt-${uid}`;

  const selectedLoan = loans.find((l) => l.id === selectedLoanId) || null;
  const loanToDelete = loans.find((l) => l.id === loanToDeleteId) || null;

  const hasLoans = loans.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/15 border border-primary/30 text-primary shrink-0">
            <Landmark className="size-5" />
          </div>
          <div>
            <h1 className="text-page-title text-foreground">Empréstimos</h1>
            <p className="text-subtitle mt-0.5">Gerencie seus empréstimos e acompanhe a amortização</p>
          </div>
        </div>
        <LoanFormDialog />
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
        <Card variant="glass" size="sm" className="p-5 gap-3">
          <CardHeader className="flex flex-row items-center justify-between p-0">
            <CardTitle className="text-sm font-medium text-text-secondary">Dívida Externa</CardTitle>
            <div className="size-8 rounded-xl bg-expense-soft border border-expense-border text-expense flex items-center justify-center shrink-0">
              <Landmark className="size-4" />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="text-metric text-expense tabular-financial">{formatCurrency(bankDebtTotal)}</div>
            <p className="text-helper mt-1">Instituições financeiras</p>
          </CardContent>
        </Card>

        <Card variant="glass" size="sm" className="p-5 gap-3">
          <CardHeader className="flex flex-row items-center justify-between p-0">
            <CardTitle className="text-sm font-medium text-text-secondary">Dívida Interna</CardTitle>
            <div className="size-8 rounded-xl bg-warning-soft border border-warning-border text-warning flex items-center justify-center shrink-0">
              <HandCoins className="size-4" />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="text-metric text-warning tabular-financial">{formatCurrency(personalDebtTotal)}</div>
            <p className="text-helper mt-1">Empréstimos pessoais</p>
          </CardContent>
        </Card>
      </div>

      {/* Origin Account(s) Section (Personal Loans Lending Account) */}
      {originAccounts && originAccounts.length > 0 && <LoanOriginAccountCard originAccounts={originAccounts} />}

      {/* Loan Contract Cards */}
      {hasLoans ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-section-title text-foreground">Contratos</h2>
            <Badge variant="glass" className="tabular-financial">
              {loans.length} {loans.length === 1 ? "contrato" : "contratos"}
            </Badge>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {loans.map((loan) => {
              const rateDecimals = Number.isInteger(loan.interestRate) ? 0 : 2;
              return (
                <Card
                  key={loan.id}
                  variant="interactive"
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedLoanId(loan.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedLoanId(loan.id);
                    }
                  }}
                  className="p-5 gap-4 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35"
                >
                  <CardHeader className="p-0">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <CardTitle className="text-base font-semibold text-foreground truncate">{loan.name}</CardTitle>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge variant={loan.type === "bank" ? "expense" : "warning"}>
                          {loan.type === "bank" ? "Financeira" : "Pessoal"}
                        </Badge>
                        <IconButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          aria-label={`Excluir empréstimo ${loan.name}`}
                          tooltip="Excluir empréstimo"
                          className="rounded-full text-text-secondary hover:text-expense hover:bg-expense-soft"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLoanToDeleteId(loan.id);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                        >
                          <Trash2 className="size-3.5" />
                        </IconButton>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-0 space-y-4">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
                      <div>
                        <span className="text-xs text-text-secondary block">Principal</span>
                        <p className="font-semibold text-foreground tabular-financial">
                          {formatCurrency(loan.totalAmount)}
                        </p>
                      </div>
                      <div>
                        <span className="text-xs text-text-secondary flex items-center gap-1">
                          <Percent className="size-3" /> Juros
                        </span>
                        <p className="font-semibold text-foreground tabular-financial">
                          {formatPercentage(loan.interestRate, rateDecimals)} a.m.
                        </p>
                      </div>
                      <div>
                        <span className="text-xs text-text-secondary block">Total a Pagar</span>
                        <p className="font-semibold text-foreground tabular-financial">
                          {formatCurrency(loan.totalToPay)}
                        </p>
                      </div>
                      <div>
                        <span className="text-xs text-text-secondary block">Já Pago</span>
                        <p className="font-semibold text-income tabular-financial">
                          {formatCurrency(loan.totalPaid)}
                        </p>
                      </div>
                    </div>

                    {loan.type === "personal" && loan.originAccount && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary bg-warning-soft border border-warning-border px-3 py-2 rounded-xl">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <PiggyBank className="size-3.5 text-warning shrink-0" />
                          <span className="truncate">
                            Conta Credora: <strong className="text-foreground">{loan.originAccount.name}</strong>
                          </span>
                        </div>
                        <span className="text-xs font-medium text-text-secondary tabular-financial whitespace-nowrap">
                          Saldo:{" "}
                          <span className="text-foreground font-semibold">
                            {formatCurrency(loan.originAccount.currentBalance)}
                          </span>
                        </span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-text-secondary">
                        <span>Progresso</span>
                        <span className="font-semibold text-foreground tabular-financial">
                          {formatPercentage(loan.progressPercent, 0)}
                        </span>
                      </div>
                      <Progress
                        value={Math.min(100, Math.max(0, loan.progressPercent))}
                        variant={loan.progressPercent >= 100 ? "income" : "default"}
                        className="h-2"
                      />
                      <div className="flex flex-wrap justify-between gap-2 text-xs text-text-secondary tabular-financial">
                        <span>Restante: {formatCurrency(loan.remaining)}</span>
                        <span>
                          {loan.installments} {loan.installments === 1 ? "parcela" : "parcelas"}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : (
        <EmptyState
          surface="glass"
          icon={<Landmark className="size-5 text-text-secondary" />}
          title="Nenhum empréstimo cadastrado"
          description='Clique em "Novo Empréstimo" para começar a controlar suas dívidas.'
        />
      )}

      {/* Amortization Chart */}
      {amortizationData.length > 0 && (
        <Card variant="glass">
          <CardHeader className="pb-2 pt-1 px-5 sm:px-6">
            <div className="flex items-center gap-2.5">
              <div className="size-9 rounded-xl bg-primary/15 border border-primary/30 text-primary flex items-center justify-center shrink-0">
                <TrendingDown className="size-4" />
              </div>
              <div>
                <CardTitle className="text-section-title text-foreground">Curva de Amortização</CardTitle>
                <CardDescription className="text-xs">
                  Projeção do saldo devedor caindo mês a mês até a quitação
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-4 sm:px-6 pb-2 pt-2">
            <ChartContainer config={chartConfig} className="h-[280px] sm:h-[320px] w-full aspect-auto">
              <AreaChart
                accessibilityLayer
                data={amortizationData}
                margin={{ top: 16, right: 12, left: -8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={bankFillId} x1="0" y1="0" x2="0" y2="1">
                    {CHART_GRADIENTS.expense.stops.map((stop) => (
                      <stop
                        key={stop.offset}
                        offset={stop.offset}
                        stopColor={stop.stopColor}
                        stopOpacity={stop.stopOpacity}
                      />
                    ))}
                  </linearGradient>
                  <linearGradient id={personalFillId} x1="0" y1="0" x2="0" y2="1">
                    {CHART_GRADIENTS.warning.stops.map((stop) => (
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
                  tickFormatter={(value: string) => formatAmortizationMonth(value, true)}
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
                <ChartTooltip
                  cursor={CHART_TOOLTIP_CURSOR}
                  content={<AmortizationTooltip />}
                />
                <ChartLegend content={<ChartLegendContent />} />
                <Area
                  type="monotone"
                  dataKey="Dívida Externa"
                  stackId="a"
                  stroke={CHART_SEMANTIC_COLORS.expense}
                  strokeWidth={2}
                  fill={`url(#${bankFillId})`}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="Dívida Interna"
                  stackId="a"
                  stroke={CHART_SEMANTIC_COLORS.warning}
                  strokeWidth={2}
                  fill={`url(#${personalFillId})`}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>
      )}

      <LoanDetailsDialog
        open={!!selectedLoan}
        onOpenChange={(open) => !open && setSelectedLoanId(null)}
        loan={selectedLoan}
        closingDay={closingDay}
        onRequestDelete={(loan) => setLoanToDeleteId(loan.id)}
      />

      <LoanDeleteDialog
        open={!!loanToDelete}
        onOpenChange={(open) => !open && setLoanToDeleteId(null)}
        loan={loanToDelete}
        onDeleted={() => {
          if (selectedLoanId === loanToDeleteId) {
            setSelectedLoanId(null);
          }
          setLoanToDeleteId(null);
        }}
      />
    </div>
  );
}

