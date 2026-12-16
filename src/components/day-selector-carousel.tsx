"use client";

import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useEffect, useRef } from "react";

export interface DayItem {
  date: string;
  total_expenses?: number;
  total_incomes?: number;
  projected_balance?: number;
  hasOverdue?: boolean;
}

interface DaySelectorCarouselProps {
  days: DayItem[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

export function DaySelectorCarousel({ days, selectedDate, onSelectDate }: DaySelectorCarouselProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const activeEl = activeRef.current;
    if (!container || !activeEl) return;

    const containerRect = container.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();
    const activeCenterOffset =
      container.scrollLeft + (activeRect.left - containerRect.left) + activeRect.width / 2;
    const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    const targetLeft = Math.min(
      maxScrollLeft,
      Math.max(0, activeCenterOffset - container.clientWidth / 2),
    );

    container.scrollTo({
      left: targetLeft,
      behavior: "smooth",
    });
  }, [selectedDate]);

  return (
    <div
      ref={containerRef}
      role="listbox"
      aria-label="Selecionar dia da previsão"
      className="flex items-center gap-2.5 overflow-x-auto scrollbar-hide py-2 px-1 w-full -mx-1"
    >
      {days.map((item) => {
        const parsedDate = parseISO(item.date);
        const weekday = format(parsedDate, "EEE", { locale: ptBR }).toUpperCase().replace(".", "");
        const dayNumber = format(parsedDate, "dd");
        const isActive = item.date === selectedDate;

        return (
          <button
            key={item.date}
            ref={isActive ? activeRef : undefined}
            type="button"
            role="option"
            aria-selected={isActive}
            aria-label={`${weekday} dia ${dayNumber}${item.hasOverdue ? ", possui lançamento vencido" : ""}`}
            data-selected={isActive || undefined}
            onClick={() => onSelectDate(item.date)}
            className={cn(
              "relative flex flex-col items-center justify-center shrink-0 w-15 sm:w-16 py-3 px-2 rounded-2xl border cursor-pointer select-none outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 transition-[color,background-color,border-color,box-shadow,transform] duration-180 active:scale-[0.98]",
              isActive
                ? "surface-glass-interactive border-glass-border-selected bg-primary/14 text-foreground shadow-[var(--shadow-aurora-glow)]"
                : "surface-base text-text-secondary hover:bg-surface-interactive/75 hover:border-glass-border-interactive hover:text-foreground",
            )}
          >
            <span
              className={cn(
                "text-xs font-semibold uppercase tracking-wider mb-1",
                isActive ? "text-primary" : "text-text-secondary",
              )}
            >
              {weekday}
            </span>
            <span
              className={cn(
                "tabular-financial text-lg sm:text-xl leading-none",
                isActive ? "text-foreground font-bold" : "text-foreground font-semibold",
              )}
            >
              {dayNumber}
            </span>

            {/* Ponto de destaque abaixo do número: dia ativo ou dia com lançamento vencido */}
            <div className="h-2 flex items-center justify-center mt-1.5">
              {isActive ? (
                <span className="size-1.5 rounded-full bg-primary shadow-[0_0_8px_var(--aurora-lavender)]" />
              ) : item.hasOverdue ? (
                <span
                  className="size-1.5 rounded-full bg-expense"
                  title="Dia com lançamento vencido"
                />
              ) : (
                <span className="size-1.5 rounded-full bg-transparent" />
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
