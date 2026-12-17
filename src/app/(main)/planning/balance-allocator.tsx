"use client";

import { AllocationConfigDialog } from "@/components/allocation-config-dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { formatCurrency, formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Wallet } from "lucide-react";

export interface AllocationRuleSummary {
  id: string;
  name: string;
  percentage: number;
}

export interface AllocationSettingsSummary {
  baseKeepAmount: number;
  rules: AllocationRuleSummary[];
}

interface BalanceAllocatorProps {
  projectedBalance: number;
  competencyMonth?: string;
  allocationSettings: AllocationSettingsSummary;
  overdueContext?: {
    included: boolean;
    count: number;
    netImpact: number;
  };
}

export function BalanceAllocator({
  projectedBalance,
  competencyMonth,
  allocationSettings,
  overdueContext,
}: BalanceAllocatorProps) {
  const { baseKeepAmount, rules } = allocationSettings;
  const distributableAmount = projectedBalance - baseKeepAmount;

  const safeMonth = competencyMonth || format(new Date(), "yyyy-MM");
  const dateObj = parseISO(`${safeMonth}-01`);
  const monthName = format(dateObj, "MMMM", { locale: ptBR });
  const capitalizedMonth = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  return (
    <Card variant="glass">
      <CardHeader className="pb-2 pt-1 px-5 sm:px-6">
        <CardTitle className="text-section-title flex items-center gap-2 text-foreground">
          <Wallet className="size-5 text-primary shrink-0" />
          Distribuição Sugerida para o Fim de {capitalizedMonth}
        </CardTitle>
      </CardHeader>

      <CardContent className="px-5 sm:px-6 pb-2 pt-0 space-y-4">
        <GlassCard level="base" padding="sm" className="space-y-2.5 sm:px-5">
          <div className="flex justify-between items-center gap-2 text-xs sm:text-sm flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-text-secondary font-medium">Saldo Projetado:</span>
              {overdueContext && overdueContext.count > 0 && (
                <Badge variant={overdueContext.included ? "lavender" : "outline"}>
                  {overdueContext.included ? "com atrasados" : "sem atrasados"}
                </Badge>
              )}
            </div>
            <span
              className={cn(
                "font-semibold tabular-financial",
                projectedBalance < 0 ? "text-expense" : "text-foreground",
              )}
            >
              {formatCurrency(projectedBalance)}
            </span>
          </div>
          <div className="flex justify-between items-center text-xs sm:text-sm">
            <span className="text-text-secondary font-medium">Retido na Conta:</span>
            <span className="font-semibold text-foreground tabular-financial">{formatCurrency(baseKeepAmount)}</span>
          </div>
          <div className="flex justify-between items-center gap-2 text-xs sm:text-sm border-t border-border/60 pt-2.5 flex-wrap">
            <span className="font-semibold text-foreground">Disponível para distribuir:</span>
            <span className="font-bold text-primary text-metric-sm tabular-financial">
              {formatCurrency(Math.max(0, distributableAmount))}
            </span>
          </div>
        </GlassCard>

        <div>
          <AllocationConfigDialog initialData={{ baseKeepAmount, rules }} />
        </div>

        {distributableAmount <= 0 ? (
          <EmptyState
            surface="transparent"
            size="sm"
            title="Sem saldo excedente para distribuir"
            description={`Não há saldo projetado suficiente para distribuição após reter o valor base de ${formatCurrency(baseKeepAmount)}.`}
          />
        ) : rules.length === 0 ? (
          <EmptyState
            surface="transparent"
            size="sm"
            title="Nenhuma regra configurada"
            description="O valor excedente permanecerá disponível na conta principal."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 pt-1">
            {rules.map((rule) => {
              const ruleAmount = distributableAmount * (rule.percentage / 100);
              const decimals = Number.isInteger(rule.percentage) ? 0 : 1;
              return (
                <GlassCard
                  key={rule.id}
                  level="base"
                  padding="default"
                  className="flex flex-col justify-between hover:border-glass-border-interactive transition-colors duration-150 group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="font-semibold text-sm sm:text-base text-foreground truncate group-hover:text-primary transition-colors"
                        title={rule.name}
                      >
                        {rule.name}
                      </span>
                      <Badge variant="lavender" className="tabular-financial shrink-0">
                        {formatPercentage(rule.percentage, decimals)}
                      </Badge>
                    </div>

                    <span className="text-xs text-text-secondary block mt-1">Meta de Reserva</span>
                  </div>

                  <div
                    className="text-metric mt-3.5 text-foreground tabular-financial"
                    title={formatCurrency(ruleAmount)}
                  >
                    {formatCurrency(ruleAmount)}
                  </div>
                </GlassCard>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
