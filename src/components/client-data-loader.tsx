"use client";

import { CompetencyFilter } from "@/components/competency-filter";
import { GlassCard } from "@/components/ui/glass-card";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { getDefaultCompetencyMonth } from "@/lib/date-utils";
import { cn } from "@/lib/utils";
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
  const lastFetchedKeyRef = useRef(`${currentMonth}:0`);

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
    const fetchKey = `${selectedMonth}:${refreshKey}`;
    if (lastFetchedKeyRef.current === fetchKey) {
      return;
    }
    lastFetchedKeyRef.current = fetchKey;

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
          "flex flex-col justify-between gap-3 md:gap-4 mb-5 md:mb-6",
          hasActions ? "xl:flex-row xl:items-center" : "md:flex-row md:items-center",
        )}
      >
        {typeof headerContent === "function" ? (
          <div className={cn("flex-1 w-full", hasActions ? "xl:w-auto" : "md:w-auto")}>
            {headerContent(data, selectedMonth, isLoading)}
          </div>
        ) : headerContent ? (
          <div className={cn("flex-1 w-full min-w-0", hasActions ? "xl:w-auto" : "md:w-auto")}>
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
          <GlassCard
            level="glass"
            padding="none"
            role="group"
            aria-label="Período de competência"
            className={cn(
              "order-1 h-10 rounded-full px-1.5 sm:px-2.5 flex items-center gap-1",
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
            {isLoading && <LoadingSpinner size={14} className="shrink-0 mr-1" aria-hidden="true" />}
          </GlassCard>
          {typeof headerActions === "function" ? headerActions(data, selectedMonth, isLoading) : headerActions}
        </div>
      </div>

      <div
        className={
          isLoading
            ? "opacity-55 pointer-events-none transition-opacity duration-200"
            : "transition-opacity duration-200"
        }
      >
        {children(data, selectedMonth, isLoading)}
      </div>
    </>
  );
}
