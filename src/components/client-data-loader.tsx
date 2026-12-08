"use client";

import { CompetencyFilter } from "@/components/competency-filter";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { ReactNode, useEffect, useRef, useState } from "react";

interface ClientDataLoaderProps<T> {
  closingDay: number;
  initialData: T;
  fetchAction: (month: string) => Promise<T>;
  children: (data: T, selectedMonth: string, isLoading: boolean) => ReactNode;
  headerContent?: ReactNode | ((data: T, selectedMonth: string, isLoading: boolean) => ReactNode);
  headerActions?: ReactNode | ((data: T, selectedMonth: string, isLoading: boolean) => ReactNode);
  initialMonth?: string;
}

export function ClientDataLoader<T>({
  closingDay,
  initialData,
  fetchAction,
  children,
  headerContent,
  headerActions,
  initialMonth,
}: ClientDataLoaderProps<T>) {
  const currentMonth = initialMonth || getDefaultCompetencyMonth(closingDay);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [data, setData] = useState<T>(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [prevInitialData, setPrevInitialData] = useState(initialData);
  const [refreshKey, setRefreshKey] = useState(0);
  const isFirstRender = useRef(true);

  // Sync state when server props change (e.g. after a Server Action)
  if (initialData !== prevInitialData) {
    setPrevInitialData(initialData);
    if (selectedMonth === currentMonth) {
      setData(initialData);
    } else {
      setRefreshKey((k) => k + 1);
    }
  }

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    let active = true;
    setIsLoading(true);
    fetchAction(selectedMonth)
      .then((newData) => {
        if (active) {
          setData(newData);
          setIsLoading(false);
        }
      })
      .catch((error) => {
        console.error("Failed to load data:", error);
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMonth, fetchAction, refreshKey]);

  const handleMonthChange = (month: string) => {
    setSelectedMonth(month);
  };

  const hasActions = Boolean(headerActions);

  return (
    <>
      <div
        className={cn(
          "flex flex-col justify-between gap-3 md:gap-4 mb-4 md:mb-6",
          hasActions ? "xl:flex-row xl:items-center" : "md:flex-row md:items-center",
        )}
      >
        {typeof headerContent === "function" ? (
          <div className={cn("flex-1 w-full", hasActions ? "xl:w-auto" : "md:w-auto")}>
            {headerContent(data, selectedMonth, isLoading)}
          </div>
        ) : headerContent ? (
          <div className={cn("flex-1 w-full hidden md:block", hasActions ? "xl:w-auto" : "md:w-auto")}>
            {headerContent}
          </div>
        ) : (
          <div className="hidden md:block" />
        )}
        <div
          role="toolbar"
          aria-label="Filtros e ações da página"
          className={cn(
            "flex flex-wrap items-center gap-2 xl:gap-2.5 w-full shrink-0",
            hasActions
              ? "justify-between lg:justify-start xl:w-auto xl:justify-end"
              : "md:w-auto md:justify-end",
          )}
        >
          <div
            role="group"
            aria-label="Período de competência"
            className={cn(
              "order-1 h-10 rounded-full bg-white/[0.04] backdrop-blur-xl px-1.5 sm:px-2.5 flex items-center gap-1 border border-white/[0.10] shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.22),0_4px_16px_rgba(0,0,0,0.4)]",
              hasActions ? "flex-1 min-w-0 lg:flex-none" : "w-full md:w-auto",
            )}
          >
            <CompetencyFilter
              closingDay={closingDay}
              value={selectedMonth}
              onChange={handleMonthChange}
              className={cn(
                "flex-1 min-w-0 justify-between",
                hasActions ? "lg:flex-none lg:w-auto lg:justify-center" : "md:flex-none md:w-auto md:justify-center",
              )}
            />
            {isLoading && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground shrink-0" aria-hidden="true" />
            )}
          </div>
          {typeof headerActions === "function" ? headerActions(data, selectedMonth, isLoading) : headerActions}
        </div>
      </div>

      <div
        className={
          isLoading
            ? "opacity-50 pointer-events-none transition-opacity duration-200"
            : "transition-opacity duration-200"
        }
      >
        {children(data, selectedMonth, isLoading)}
      </div>
    </>
  );
}
