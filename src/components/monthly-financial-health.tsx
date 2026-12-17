"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Divider } from "@/components/ui/divider";
import { Progress } from "@/components/ui/progress";
import { MASKED_CURRENCY, formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { Activity, AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";

interface MonthlyFinancialHealthProps {
  totalIncome: number;
  totalExpense: number;
  expenseBreakdown?: {
    fixed: number;
    variable: number;
    installment: number;
  };
  showBalance?: boolean;
}

export function MonthlyFinancialHealth({
  totalIncome,
  totalExpense,
  expenseBreakdown = { fixed: 0, variable: 0, installment: 0 },
  showBalance = true,
}: MonthlyFinancialHealthProps) {
  const displayAmount = (value: number, showSign = false) =>
    showBalance ? formatCurrency(value, { showSign }) : MASKED_CURRENCY;

  const netResult = totalIncome - totalExpense;
  const committedPercent = totalIncome > 0 ? (totalExpense / totalIncome) * 100 : totalExpense > 0 ? 100 : 0;
  const marginAmount = totalIncome - totalExpense;

  let status: "POSITIVO" | "ATENÇÃO" | "NEGATIVO" = "POSITIVO";
  let statusVariant: "success" | "warning" | "expense" = "success";
  let statusIcon = <CheckCircle2 className="size-3.5" />;

  if (netResult < 0) {
    status = "NEGATIVO";
    statusVariant = "expense";
    statusIcon = <AlertTriangle className="size-3.5" />;
  } else if (committedPercent >= 85 || (totalIncome > 0 && netResult < totalIncome * 0.1)) {
    status = "ATENÇÃO";
    statusVariant = "warning";
    statusIcon = <AlertTriangle className="size-3.5" />;
  }

  let contextualMessage = "";
  if (status === "NEGATIVO") {
    contextualMessage = showBalance
      ? `Suas despesas superam as receitas em ${formatCurrency(Math.abs(netResult))}. Comprometimento de ${formatPercentage(committedPercent)} das receitas.`
      : `Suas despesas superam as receitas neste mês. Comprometimento de ${formatPercentage(committedPercent)} das receitas.`;
  } else if (status === "ATENÇÃO") {
    contextualMessage = showBalance
      ? `Suas despesas já comprometem ${formatPercentage(committedPercent)} das receitas. Você possui ${formatCurrency(marginAmount)} de margem disponível.`
      : `Suas despesas já comprometem ${formatPercentage(committedPercent)} das receitas com margem reduzida.`;
  } else {
    contextualMessage = showBalance
      ? `Seu mês está positivo em ${formatCurrency(netResult)}. Você possui ${formatCurrency(marginAmount)} de margem após as despesas (${formatPercentage(committedPercent)} comprometido).`
      : `Seu mês está positivo com despesas sob controle (${formatPercentage(committedPercent)} comprometido).`;
  }

  const fixedPercent = totalIncome > 0 ? (expenseBreakdown.fixed / totalIncome) * 100 : 0;
  const variablePercent = totalIncome > 0 ? (expenseBreakdown.variable / totalIncome) * 100 : 0;
  const installmentPercent = totalIncome > 0 ? (expenseBreakdown.installment / totalIncome) * 100 : 0;
  const marginPercent = Math.max(0, 100 - committedPercent);

  const distributableSurplus = Math.max(0, netResult);

  return (
    <Card variant="glass" className="@container relative h-full justify-between p-5 sm:p-6">
      <div
        className={cn(
          "pointer-events-none absolute -top-12 -right-12 size-48 rounded-full",
          status === "POSITIVO"
            ? "bg-[radial-gradient(circle,var(--income-soft)_0%,transparent_70%)]"
            : status === "ATENÇÃO"
              ? "bg-[radial-gradient(circle,var(--warning-soft)_0%,transparent_70%)]"
              : "bg-[radial-gradient(circle,var(--expense-soft)_0%,transparent_70%)]",
        )}
        aria-hidden="true"
      />

      <CardHeader className="relative z-10 p-0 gap-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
              <Activity className="size-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-section-title text-foreground truncate">Saúde do Mês</h2>
              <p className="text-xs text-text-secondary truncate">Indicadores e capacidade de caixa</p>
            </div>
          </div>

          <Badge variant={statusVariant} className="shrink-0">
            {statusIcon}
            {status}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="relative z-10 flex flex-1 flex-col justify-between gap-4 p-0">
        {/* Valor Principal: Resultado Líquido */}
        <div className="space-y-1">
          <span className="text-field-label">Resultado Líquido</span>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span
              className={cn(
                "text-display-kpi whitespace-nowrap",
                netResult > 0 ? "text-income" : netResult < 0 ? "text-expense" : "text-foreground",
              )}
            >
              {displayAmount(netResult, true)}
            </span>
            {showBalance && (
              <span className="text-xs font-medium text-text-secondary whitespace-nowrap">
                {netResult >= 0 ? "livre após despesas" : "déficit no período"}
              </span>
            )}
          </div>
        </div>

        {/* Grid de 4 Métricas Chave */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="surface-base flex min-w-0 flex-col justify-center rounded-xl p-3">
            <span className="text-xs font-medium text-text-secondary">Receitas</span>
            <span className="text-metric-sm tabular-financial mt-1 text-income whitespace-nowrap">
              {displayAmount(totalIncome)}
            </span>
          </div>
          <div className="surface-base flex min-w-0 flex-col justify-center rounded-xl p-3">
            <span className="text-xs font-medium text-text-secondary">Despesas</span>
            <span className="text-metric-sm tabular-financial mt-1 text-expense whitespace-nowrap">
              {displayAmount(totalExpense)}
            </span>
          </div>
          <div className="surface-base flex min-w-0 flex-col justify-center rounded-xl p-3">
            <span className="text-xs font-medium text-text-secondary">Comprometido</span>
            <span
              className={cn(
                "text-metric-sm tabular-financial mt-1 whitespace-nowrap",
                committedPercent > 90 ? "text-expense" : committedPercent > 75 ? "text-warning" : "text-foreground",
              )}
            >
              {formatPercentage(committedPercent)}
            </span>
          </div>
          <div className="surface-base flex min-w-0 flex-col justify-center rounded-xl p-3">
            <span className="text-xs font-medium text-text-secondary">Margem</span>
            <span
              className={cn(
                "text-metric-sm tabular-financial mt-1 whitespace-nowrap",
                marginAmount >= 0 ? "text-primary" : "text-expense",
              )}
            >
              {displayAmount(marginAmount)}
            </span>
          </div>
        </div>

        {/* Visualização Gráfica Horizontal de Consumo */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-medium">
            <span className="text-text-secondary">Consumo da Renda</span>
            <span className="tabular-financial font-semibold text-foreground">
              {formatPercentage(committedPercent)} consumido
            </span>
          </div>
          <Progress
            value={Math.min(100, Math.max(0, committedPercent))}
            variant={committedPercent > 95 ? "expense" : committedPercent > 80 ? "warning" : "income"}
            className="h-2.5"
          />
        </div>

        {/* Mensagem Contextual Baseada em Dados Reais */}
        <div className="surface-base rounded-xl p-3 text-xs leading-relaxed text-text-secondary">
          {contextualMessage}
        </div>

        {/* Comprometimento da Renda (Fixas | Variáveis | Parcelas | Margem) */}
        <div className="space-y-2.5 pt-1">
          <Divider variant="subtle" />
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-semibold text-foreground">Comprometimento da Renda</span>
            <span className="text-helper text-text-secondary">Base: 100% da Receita</span>
          </div>
          <div className="grid grid-cols-2 @[340px]:grid-cols-4 gap-2 text-center">
            <div className="surface-base min-w-0 rounded-xl p-2">
              <span className="block truncate text-xs text-text-secondary">Fixas</span>
              <span className="tabular-financial mt-0.5 block text-xs font-bold text-warning whitespace-nowrap">
                {formatPercentage(fixedPercent)}
              </span>
            </div>
            <div className="surface-base min-w-0 rounded-xl p-2">
              <span className="block truncate text-xs text-text-secondary">Variáveis</span>
              <span className="tabular-financial mt-0.5 block text-xs font-bold text-income whitespace-nowrap">
                {formatPercentage(variablePercent)}
              </span>
            </div>
            <div className="surface-base min-w-0 rounded-xl p-2">
              <span className="block truncate text-xs text-text-secondary">Parcelas</span>
              <span className="tabular-financial mt-0.5 block text-xs font-bold text-info whitespace-nowrap">
                {formatPercentage(installmentPercent)}
              </span>
            </div>
            <div className="surface-base min-w-0 rounded-xl p-2">
              <span className="block truncate text-xs text-text-secondary">Margem</span>
              <span className="tabular-financial mt-0.5 block text-xs font-bold text-primary whitespace-nowrap">
                {formatPercentage(marginPercent)}
              </span>
            </div>
          </div>
        </div>

        {/* Sobra para Distribuição */}
        <div className="space-y-2">
          <Divider variant="subtle" />
          <div className="flex items-center justify-between pt-1 text-xs">
            <span className="flex items-center gap-1.5 text-text-secondary">
              <Sparkles className="size-3.5 text-primary" />
              Sobra para distribuição:
            </span>
            <span className="tabular-financial font-bold text-foreground whitespace-nowrap">
              {displayAmount(distributableSurplus)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
