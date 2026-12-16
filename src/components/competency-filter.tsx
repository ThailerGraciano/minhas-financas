"use client";

import { IconButton } from "@/components/ui/icon-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { cn } from "@/lib/utils";
import { addMonths, format, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useSyncExternalStore } from "react";

interface CompetencyFilterProps {
  /** Dia de fechamento do ciclo financeiro (ex: 25) */
  closingDay: number;
  /** Valor controlado opcional. Se passado, o componente não altera a URL. */
  value?: string;
  /** Mês padrão a ser assumido quando não houver valor na URL (fallback). */
  defaultMonth?: string;
  /** Callback para quando o mês muda. */
  onChange?: (month: string) => void;
  /** Classes adicionais para o container do filtro. */
  className?: string;
}

const emptySubscribe = () => () => {};

/**
 * Filtro de competência (mês/ano) com setas de navegação e select.
 * Usa searchParams (?month=YYYY-MM) para persistir o estado na URL,
 * permitindo que Server Components leiam o mês diretamente.
 */
export function CompetencyFilter({ closingDay, value, defaultMonth, onChange, className }: CompetencyFilterProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const fallbackMonth = defaultMonth || getDefaultCompetencyMonth(closingDay);

  // Se 'value' foi fornecido, usamos ele (controlled mode), senão usamos a URL
  const currentMonth = value !== undefined ? value : searchParams.get("month") || fallbackMonth;
  const currentDate = useMemo(() => new Date(`${currentMonth}-01T00:00:00`), [currentMonth]);

  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const activeMonthLabel = useMemo(() => {
    if (!currentMonth || Number.isNaN(currentDate.getTime())) return currentMonth;
    const rawLabel = format(currentDate, "MMMM yyyy", { locale: ptBR });
    return rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
  }, [currentMonth, currentDate]);

  // Gera opções: 12 meses passados + mês atual + 12 meses futuros (com fallback determinístico no SSR)
  const monthOptions = useMemo(() => {
    if (!isMounted) {
      return currentMonth ? [{ value: currentMonth, label: activeMonthLabel }] : [];
    }

    const options: { value: string; label: string }[] = [];
    const seen = new Set<string>();
    const now = new Date();

    for (let i = -12; i <= 12; i++) {
      const d = addMonths(now, i);
      const optValue = format(d, "yyyy-MM");
      const rawLabel = format(d, "MMMM yyyy", { locale: ptBR });
      options.push({
        value: optValue,
        label: rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1),
      });
      seen.add(optValue);
    }

    if (currentMonth && !seen.has(currentMonth) && !Number.isNaN(currentDate.getTime())) {
      options.push({
        value: currentMonth,
        label: activeMonthLabel,
      });
      options.sort((a, b) => a.value.localeCompare(b.value));
    }

    return options;
  }, [isMounted, currentMonth, currentDate, activeMonthLabel]);

  const navigateToMonth = (monthStr: string) => {
    if (onChange) {
      onChange(monthStr);
      return;
    }

    const params = new URLSearchParams(searchParams.toString());
    // Se for o mês padrão configurado, remove o param para URL limpa
    if (monthStr === fallbackMonth) {
      params.delete("month");
    } else {
      params.set("month", monthStr);
    }
    const query = params.toString();
    router.push(`${pathname}${query ? `?${query}` : ""}`);
  };

  const goToPrevMonth = () => {
    const prev = subMonths(currentDate, 1);
    navigateToMonth(format(prev, "yyyy-MM"));
  };

  const goToNextMonth = () => {
    const next = addMonths(currentDate, 1);
    navigateToMonth(format(next, "yyyy-MM"));
  };

  return (
    <div
      data-closing-day={closingDay}
      className={cn("flex items-center gap-1", className)}
    >
      <IconButton
        type="button"
        variant="ghost"
        size="xs"
        className="rounded-full text-text-secondary hover:text-foreground shrink-0"
        onClick={goToPrevMonth}
        aria-label="Mês anterior"
        tooltip="Mês anterior"
      >
        <ChevronLeft className="size-4" />
      </IconButton>

      <Select value={currentMonth} onValueChange={navigateToMonth}>
        <SelectTrigger
          aria-label={`Competência selecionada (fechamento dia ${closingDay})`}
          className="h-8 flex-1 w-auto min-w-0 sm:min-w-[136px] lg:flex-none lg:min-w-[144px] rounded-full border-0 bg-transparent hover:bg-surface-interactive/50 shadow-none font-semibold focus-visible:ring-2 focus-visible:ring-ring/40 capitalize text-xs sm:text-sm px-2.5 text-center justify-center gap-1.5 whitespace-nowrap"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="min-w-[190px]">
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
        size="xs"
        className="rounded-full text-text-secondary hover:text-foreground shrink-0"
        onClick={goToNextMonth}
        aria-label="Próximo mês"
        tooltip="Próximo mês"
      >
        <ChevronRight className="size-4" />
      </IconButton>
    </div>
  );
}
