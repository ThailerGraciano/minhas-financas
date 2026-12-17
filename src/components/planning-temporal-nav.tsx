"use client";

import { GlassCard } from "@/components/ui/glass-card";
import { IconButton } from "@/components/ui/icon-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { addMonths, format, parseISO, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";

interface Account {
  id: number;
  name: string;
}

interface PlanningTemporalNavProps {
  closingDay: number;
  defaultMonth: string;
  accounts: Account[];
}

export function PlanningTemporalNav({ closingDay, defaultMonth, accounts }: PlanningTemporalNavProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const resolvedDefaultMonth = defaultMonth || getDefaultCompetencyMonth(closingDay);
  const currentMonth = searchParams.get("month") || resolvedDefaultMonth;
  const currentAccountId = searchParams.get("accountId") || "checking_accounts";

  const monthOptions = useMemo(() => {
    const options: { value: string; label: string }[] = [];
    const baseDate = resolvedDefaultMonth ? parseISO(`${resolvedDefaultMonth}-01`) : new Date();
    for (let i = -12; i <= 12; i++) {
      const d = addMonths(baseDate, i);
      const value = format(d, "yyyy-MM");
      const label = format(d, "MMMM yyyy", { locale: ptBR });
      options.push({
        value,
        label: label.charAt(0).toUpperCase() + label.slice(1),
      });
    }
    return options;
  }, [resolvedDefaultMonth]);

  const navigateToMonth = (monthStr: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (monthStr === resolvedDefaultMonth) {
      params.delete("month");
    } else {
      params.set("month", monthStr);
    }
    const query = params.toString();
    router.push(`${pathname}${query ? `?${query}` : ""}`);
  };

  const goToPrevMonth = () => {
    const date = parseISO(`${currentMonth}-01`);
    const prev = subMonths(date, 1);
    navigateToMonth(format(prev, "yyyy-MM"));
  };

  const goToNextMonth = () => {
    const date = parseISO(`${currentMonth}-01`);
    const next = addMonths(date, 1);
    navigateToMonth(format(next, "yyyy-MM"));
  };

  const handleAccountChange = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value && value !== "checking_accounts") {
      params.set("accountId", value);
    } else {
      params.delete("accountId");
    }
    const query = params.toString();
    router.push(`${pathname}${query ? `?${query}` : ""}`);
  };

  return (
    <div className="flex flex-col items-center justify-center gap-3.5 w-full py-1">
      {/* Seletor de Mês em Formato de Pílula Centralizado */}
      <GlassCard
        level="glass"
        padding="none"
        data-closing-day={closingDay}
        className="inline-flex items-center gap-1.5 rounded-full px-1.5 py-1"
      >
        <IconButton
          type="button"
          variant="ghost"
          size="sm"
          className="rounded-full text-text-secondary hover:text-foreground"
          onClick={goToPrevMonth}
          aria-label="Mês anterior"
          tooltip="Mês anterior"
        >
          <ChevronLeft className="size-4" />
        </IconButton>

        <Select value={currentMonth} onValueChange={navigateToMonth}>
          <SelectTrigger
            aria-label={`Competência do planejamento (fechamento dia ${closingDay})`}
            className="h-8 rounded-full border-0 bg-transparent hover:bg-surface-interactive/50 shadow-none font-semibold text-sm sm:text-base focus-visible:ring-2 focus-visible:ring-ring/40 capitalize min-w-[155px] px-3 text-center justify-center"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {monthOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className="capitalize">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <IconButton
          type="button"
          variant="ghost"
          size="sm"
          className="rounded-full text-text-secondary hover:text-foreground"
          onClick={goToNextMonth}
          aria-label="Próximo mês"
          tooltip="Próximo mês"
        >
          <ChevronRight className="size-4" />
        </IconButton>
      </GlassCard>

      {/* Considerar Saldo da Conta */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm">
        <span className="text-field-label">Considerar saldo da conta:</span>
        <Select value={currentAccountId} onValueChange={handleAccountChange}>
          <SelectTrigger
            aria-label="Considerar saldo da conta"
            className="w-[230px] sm:w-[260px] text-xs sm:text-sm"
          >
            <SelectValue placeholder="Contas Correntes (Agrupado)" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="checking_accounts" className="font-semibold text-primary">
              Contas Correntes (Agrupado)
            </SelectItem>
            <SelectItem value="all">Todas as Contas</SelectItem>
            {accounts.map((acc) => (
              <SelectItem key={acc.id} value={acc.id.toString()}>
                {acc.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
