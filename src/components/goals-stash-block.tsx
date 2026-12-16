"use client";

import type { StashAccount } from "@/app/actions/dashboard";
import { CHART_SEMANTIC_COLORS, CHART_SERIES_COLORS } from "@/components/charts/chart-theme";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Divider } from "@/components/ui/divider";
import { MASKED_CURRENCY, formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import {
  Archive,
  ArrowDownRight,
  ArrowUpRight,
  Car,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  Home,
  Minus,
  PiggyBank,
  Plane,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

interface GoalsStashBlockProps {
  stashAccounts: StashAccount[];
  showBalance?: boolean;
}

type StashVisualTheme = {
  icon: React.ReactNode;
  badgeVariant: "success" | "warning" | "info" | "lavender" | "mint";
  iconWrapClass: string;
  barColor: string;
  categoryLabel: string;
};

function getStashTheme(name: string, type: string, index: number): StashVisualTheme {
  const lower = name.toLowerCase();

  if (lower.includes("reserva") || lower.includes("emergência") || lower.includes("emergencia")) {
    return {
      icon: <ShieldCheck className="size-4.5 text-income" />,
      badgeVariant: "success",
      iconWrapClass: "border-income-border bg-income-soft",
      barColor: CHART_SEMANTIC_COLORS.income,
      categoryLabel: "Segurança",
    };
  }

  if (
    lower.includes("carro") ||
    lower.includes("veículo") ||
    lower.includes("veiculo") ||
    lower.includes("auto") ||
    lower.includes("moto")
  ) {
    return {
      icon: <Car className="size-4.5 text-warning" />,
      badgeVariant: "warning",
      iconWrapClass: "border-warning-border bg-warning-soft",
      barColor: CHART_SEMANTIC_COLORS.warning,
      categoryLabel: "Veículo",
    };
  }

  if (
    lower.includes("casa") ||
    lower.includes("imóvel") ||
    lower.includes("imovel") ||
    lower.includes("reforma") ||
    lower.includes("obra") ||
    lower.includes("apartamento")
  ) {
    return {
      icon: <Home className="size-4.5 text-aurora-mint" />,
      badgeVariant: "mint",
      iconWrapClass: "border-aurora-mint/30 bg-aurora-mint/15",
      barColor: CHART_SEMANTIC_COLORS.mint,
      categoryLabel: "Moradia",
    };
  }

  if (lower.includes("viagem") || lower.includes("férias") || lower.includes("ferias")) {
    return {
      icon: <Plane className="size-4.5 text-primary" />,
      badgeVariant: "lavender",
      iconWrapClass: "border-primary/30 bg-primary/15",
      barColor: CHART_SEMANTIC_COLORS.lavender,
      categoryLabel: "Viagem",
    };
  }

  if (
    lower.includes("estudo") ||
    lower.includes("faculdade") ||
    lower.includes("curso") ||
    lower.includes("educação")
  ) {
    return {
      icon: <GraduationCap className="size-4.5 text-info" />,
      badgeVariant: "info",
      iconWrapClass: "border-info-border bg-info-soft",
      barColor: CHART_SEMANTIC_COLORS.periwinkle,
      categoryLabel: "Educação",
    };
  }

  if (type === "savings") {
    return {
      icon: <PiggyBank className="size-4.5 text-info" />,
      badgeVariant: "info",
      iconWrapClass: "border-info-border bg-info-soft",
      barColor: CHART_SEMANTIC_COLORS.periwinkle,
      categoryLabel: "Poupança",
    };
  }

  const fallbackColor = CHART_SERIES_COLORS[index % CHART_SERIES_COLORS.length];

  return {
    icon: <Archive className="size-4.5 text-primary" />,
    badgeVariant: "lavender",
    iconWrapClass: "border-primary/30 bg-primary/15",
    barColor: fallbackColor,
    categoryLabel: "Caixinha",
  };
}

export function GoalsStashBlock({ stashAccounts, showBalance = true }: GoalsStashBlockProps) {
  const displayAmount = React.useCallback(
    (value: number, showSign = false) => (showBalance ? formatCurrency(value, { showSign }) : MASKED_CURRENCY),
    [showBalance],
  );

  const sortedAccounts = React.useMemo(() => {
    return [...stashAccounts].sort((a, b) => {
      const priorityScore = (acc: StashAccount) => {
        const lower = acc.name.toLowerCase();
        if (lower.includes("reserva")) return 3;
        if (lower.includes("carro")) return 2;
        if (lower.includes("casa")) return 1;
        return 0;
      };
      const diffPriority = priorityScore(b) - priorityScore(a);
      if (diffPriority !== 0) return diffPriority;
      return b.currentBalance - a.currentBalance;
    });
  }, [stashAccounts]);

  const summary = React.useMemo(() => {
    let totalSaved = 0;
    let totalMonthAporte = 0;
    let totalMonthVariation = 0;
    let totalTargetAmount = 0;
    let totalBalanceWithTarget = 0;
    let accountsWithTargetCount = 0;
    let completedGoalsCount = 0;

    sortedAccounts.forEach((acc) => {
      const bal = Math.max(0, Number(acc.currentBalance) || 0);
      totalSaved += bal;
      totalMonthAporte += Number(acc.monthAporte) || 0;
      totalMonthVariation += Number(acc.monthVariation) || 0;

      if (acc.targetAmount !== null && acc.targetAmount > 0) {
        accountsWithTargetCount += 1;
        totalTargetAmount += acc.targetAmount;
        totalBalanceWithTarget += Math.min(bal, acc.targetAmount);
        if (bal >= acc.targetAmount) {
          completedGoalsCount += 1;
        }
      }
    });

    const globalTargetProgress =
      totalTargetAmount > 0 ? Math.min(100, (totalBalanceWithTarget / totalTargetAmount) * 100) : 0;
    const totalRemainingToTargets = Math.max(0, totalTargetAmount - totalBalanceWithTarget);

    return {
      totalSaved,
      totalMonthAporte,
      totalMonthVariation,
      totalTargetAmount,
      accountsWithTargetCount,
      completedGoalsCount,
      globalTargetProgress,
      totalRemainingToTargets,
    };
  }, [sortedAccounts]);

  if (sortedAccounts.length === 0) {
    return null;
  }

  return (
    <Card variant="glass" className="@container w-full min-w-0 gap-5 p-4 sm:p-6">
      <CardHeader className="p-0 gap-0">
        <div className="flex flex-wrap items-start justify-between gap-3 sm:items-center">
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/15 text-primary sm:mt-0">
              <Target className="size-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-section-title text-foreground leading-snug">Minhas Caixinhas</h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Metas, aportes mensais e evolução dos seus objetivos financeiros
              </p>
            </div>
          </div>

          <Button asChild variant="glass" size="sm">
            <Link href="/accounts">
              <span>Gerenciar metas</span>
              <ChevronRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 p-0">
        {/* 1. Resumo Executivo Consolidado das Caixinhas */}
        <div className="grid grid-cols-2 @xl:grid-cols-3 gap-2.5 sm:gap-3">
          <div className="surface-base flex min-w-0 flex-col justify-between rounded-xl p-3.5">
            <div className="flex items-center justify-between gap-1.5 text-xs text-text-secondary">
              <span className="truncate font-medium">Total Guardado</span>
              <PiggyBank className="size-3.5 shrink-0 text-primary" />
            </div>
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1.5">
              <span className="text-metric-sm tabular-financial text-foreground whitespace-nowrap">
                {displayAmount(summary.totalSaved)}
              </span>
              <Badge variant="lavender">
                {sortedAccounts.length} {sortedAccounts.length === 1 ? "caixinha" : "caixinhas"}
              </Badge>
            </div>
          </div>

          <div className="surface-base flex min-w-0 flex-col justify-between rounded-xl p-3.5">
            <div className="flex items-center justify-between gap-1.5 text-xs text-text-secondary">
              <span className="truncate font-medium">Aportes no Mês</span>
              <TrendingUp className="size-3.5 shrink-0 text-income" />
            </div>
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1.5">
              <span className="text-metric-sm tabular-financial text-income whitespace-nowrap">
                {displayAmount(summary.totalMonthAporte, summary.totalMonthAporte > 0)}
              </span>
              {Math.abs(summary.totalMonthVariation) > 0.01 && (
                <Badge variant={summary.totalMonthVariation >= 0 ? "success" : "expense"} className="tabular-financial">
                  Líq: {displayAmount(summary.totalMonthVariation, summary.totalMonthVariation > 0)}
                </Badge>
              )}
            </div>
          </div>

          <div className="col-span-2 @xl:col-span-1 flex min-w-0 flex-col justify-between rounded-xl border border-primary/30 bg-primary/10 p-3.5">
            <div className="flex items-center justify-between gap-1.5 text-xs text-primary">
              <span className="truncate font-semibold">
                {summary.accountsWithTargetCount > 0 ? "Progresso Global das Metas" : "Patrimônio em Caixinhas"}
              </span>
              <Sparkles className="size-3.5 shrink-0 text-primary" />
            </div>
            {summary.accountsWithTargetCount > 0 ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-metric-sm tabular-financial text-foreground">
                  {formatPercentage(summary.globalTargetProgress, 0)} concluído
                </span>
                <Badge variant="lavender" className="tabular-financial">
                  {summary.totalRemainingToTargets > 0
                    ? `Falta ${displayAmount(summary.totalRemainingToTargets)}`
                    : `${summary.completedGoalsCount} meta(s) batida(s)!`}
                </Badge>
              </div>
            ) : (
              <div className="mt-2 text-xs text-text-secondary">
                Defina valores-alvo em Contas para acompanhar o progresso
              </div>
            )}
          </div>
        </div>

        {/* 2. Barra Visual de Distribuição */}
        {summary.totalSaved > 0 && sortedAccounts.length > 1 && (
          <div className="surface-base space-y-2 rounded-xl p-3">
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span className="font-medium">Distribuição do saldo guardado</span>
              <span className="font-mono text-xs tabular-financial">100%</span>
            </div>
            <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-surface-interactive p-0.5">
              {sortedAccounts.map((acc, idx) => {
                const bal = Math.max(0, Number(acc.currentBalance) || 0);
                if (bal <= 0) return null;
                const share = (bal / summary.totalSaved) * 100;
                const theme = getStashTheme(acc.name, acc.type, idx);
                return (
                  <div
                    key={acc.id}
                    title={`${acc.name}: ${formatPercentage(share)}`}
                    className="h-full transition-[width] duration-300 first:rounded-l-full last:rounded-r-full"
                    style={{
                      width: `${Math.max(3, share)}%`,
                      backgroundColor: theme.barColor,
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Grade de Cards das Caixinhas */}
        <div className="grid grid-cols-1 @md:grid-cols-2 @2xl:grid-cols-3 gap-3">
          {sortedAccounts.map((account, index) => {
            const theme = getStashTheme(account.name, account.type, index);
            const balance = Number(account.currentBalance) || 0;
            const shareOfTotal =
              summary.totalSaved > 0 && balance > 0 ? (balance / summary.totalSaved) * 100 : 0;

            const hasTarget = account.targetAmount !== null && account.targetAmount > 0;
            const targetAmount = hasTarget ? Number(account.targetAmount) : 0;
            const progressPercent = hasTarget
              ? Math.min(100, Math.max(0, Math.round((balance / targetAmount) * 100)))
              : 0;
            const isCompleted = hasTarget && balance >= targetAmount;
            const remainingToTarget = hasTarget ? Math.max(0, targetAmount - balance) : 0;

            const estimatedMonths =
              remainingToTarget > 0 && account.monthAporte > 0
                ? Math.ceil(remainingToTarget / account.monthAporte)
                : null;

            const isPositiveVar = account.monthVariation > 0.005;
            const isNegativeVar = account.monthVariation < -0.005;

            return (
              <div
                key={account.id}
                className="surface-base group flex min-w-0 flex-col justify-between gap-3 rounded-2xl p-4 transition-[border-color,background-color] duration-150 hover:border-glass-border-interactive hover:bg-surface-elevated/75"
              >
                <div className="min-w-0 space-y-3">
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl border",
                          theme.iconWrapClass,
                        )}
                      >
                        {theme.icon}
                      </div>
                      <div className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                          {account.name}
                        </span>
                        <span className="block text-xs text-text-secondary">{theme.categoryLabel}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="tabular-financial">
                      {formatPercentage(shareOfTotal, 0)} do total
                    </Badge>

                    {hasTarget ? (
                      isCompleted ? (
                        <Badge variant="success">
                          <CheckCircle2 className="size-3" />
                          Meta atingida!
                        </Badge>
                      ) : (
                        <Badge variant={theme.badgeVariant} className="tabular-financial">
                          {progressPercent}% da meta
                        </Badge>
                      )
                    ) : (
                      <Badge variant="ghost">Sem teto definido</Badge>
                    )}

                    {account.monthAporte > 0 && (
                      <Badge variant="success" className="tabular-financial">
                        +{displayAmount(account.monthAporte)}
                      </Badge>
                    )}
                  </div>

                  <div className="flex w-full items-baseline justify-between gap-2 rounded-xl border border-border/70 bg-background/60 px-3 py-2.5">
                    <span className="shrink-0 text-xs font-medium text-text-secondary">Saldo atual</span>
                    <span className="text-metric-sm tabular-financial text-foreground whitespace-nowrap">
                      {displayAmount(balance)}
                    </span>
                  </div>

                  {hasTarget ? (
                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-interactive">
                        <div
                          className="h-full rounded-full transition-[width] duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(4, progressPercent))}%`,
                            backgroundColor: isCompleted ? CHART_SEMANTIC_COLORS.income : theme.barColor,
                          }}
                        />
                      </div>

                      <div className="flex w-full items-center justify-between gap-2 text-xs">
                        <span className="shrink-0 text-text-secondary">Meta:</span>
                        <span className="tabular-financial font-semibold text-foreground whitespace-nowrap">
                          {displayAmount(targetAmount)}
                        </span>
                      </div>

                      {!isCompleted && (
                        <div className="flex w-full items-center justify-between gap-2 text-xs">
                          <span className="shrink-0 text-text-secondary">Falta:</span>
                          <span className="tabular-financial font-semibold text-text-secondary whitespace-nowrap">
                            {displayAmount(remainingToTarget)}
                            {estimatedMonths !== null && estimatedMonths <= 120 ? ` (~${estimatedMonths}m)` : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-interactive">
                        <div
                          className="h-full rounded-full transition-[width] duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(4, shareOfTotal))}%`,
                            backgroundColor: theme.barColor,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
                        <span>Participação no total</span>
                        <span className="tabular-financial font-semibold text-foreground">
                          {formatPercentage(shareOfTotal)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 pt-1 text-xs">
                  <Divider variant="subtle" />
                  <div className="flex w-full items-center justify-between gap-2 pt-1">
                    <span className="shrink-0 text-text-secondary">Aporte no mês:</span>
                    <strong className="tabular-financial text-foreground whitespace-nowrap">
                      {displayAmount(account.monthAporte)}
                    </strong>
                  </div>

                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="shrink-0 text-text-secondary">Variação no mês:</span>
                    <span
                      className={cn(
                        "inline-flex items-center tabular-financial font-bold whitespace-nowrap",
                        isPositiveVar ? "text-income" : isNegativeVar ? "text-expense" : "text-text-secondary",
                      )}
                    >
                      {isPositiveVar ? (
                        <ArrowUpRight className="mr-0.5 size-3.5 shrink-0" />
                      ) : isNegativeVar ? (
                        <ArrowDownRight className="mr-0.5 size-3.5 shrink-0" />
                      ) : (
                        <Minus className="mr-0.5 size-3.5 shrink-0" />
                      )}
                      {displayAmount(account.monthVariation, isPositiveVar)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
