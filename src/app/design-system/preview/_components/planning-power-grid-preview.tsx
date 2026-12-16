"use client";

import { PlanningWorkspace } from "@/app/(main)/planning/planning-workspace";
import { ExcelGrid, type PendingChange } from "@/app/(main)/power-grid/excel-grid";
import { PowerGridClientPage } from "@/app/(main)/power-grid/power-grid-client-page";
import type { GridTransaction } from "@/app/actions/power-grid";
import { PlanningTemporalNav } from "@/components/planning-temporal-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { orderByMostUsedCategory } from "@/lib/category-utils";
import { cn } from "@/lib/utils";
import { addMonths, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Database, Save, TableProperties } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  PREVIEW_ACCOUNTS_LIST,
  PREVIEW_ALLOCATION_SETTINGS,
  PREVIEW_CLOSING_DAY,
  PREVIEW_GRID_TRANSACTIONS,
  PREVIEW_MONTH,
  PREVIEW_PLANNING_CASH_FLOW,
  PREVIEW_POWER_GRID_FILTER_OPTIONS,
} from "../fixtures";

export function PlanningPreview() {
  return (
    <div className="space-y-6">
      <div className="hidden md:block space-y-1">
        <h1 className="text-page-title text-foreground">Planejamento</h1>
        <p className="text-subtitle">Gestão e projeções financeiras do período.</p>
      </div>

      <Suspense fallback={null}>
        <PlanningTemporalNav
          closingDay={PREVIEW_CLOSING_DAY}
          defaultMonth={PREVIEW_MONTH}
          accounts={PREVIEW_ACCOUNTS_LIST}
        />
      </Suspense>

      <PlanningWorkspace
        cashFlow={PREVIEW_PLANNING_CASH_FLOW}
        competencyMonth={PREVIEW_MONTH}
        allocationSettings={PREVIEW_ALLOCATION_SETTINGS}
      />
    </div>
  );
}

function buildPreviewInvoiceOptions(): Array<{ value: string; label: string }> {
  const baseDate = parseISO(`${PREVIEW_MONTH}-01`);
  const options: Array<{ value: string; label: string }> = [];
  for (let i = -3; i <= 6; i++) {
    const d = addMonths(baseDate, i);
    const value = format(d, "yyyy-MM");
    const label = format(d, "MMMM/yyyy", { locale: ptBR });
    options.push({ value, label: label.charAt(0).toUpperCase() + label.slice(1) });
  }
  return options;
}

export function PowerGridPreview() {
  const [mode, setMode] = useState<"populated" | "real">("populated");
  const [pendingChanges, setPendingChanges] = useState<Record<number, PendingChange>>({
    1005: { type: "edit", changes: { description: "Supermercado Pão de Açúcar (Ajustado)" } },
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const orderedCategories = useMemo(
    () => orderByMostUsedCategory(PREVIEW_POWER_GRID_FILTER_OPTIONS.categories, PREVIEW_GRID_TRANSACTIONS),
    [],
  );

  const invoiceOptions = useMemo(() => buildPreviewInvoiceOptions(), []);
  const pendingCount = Object.keys(pendingChanges).length;

  const handleFieldChange = (id: number, field: keyof GridTransaction, value: string | number | null) => {
    setPendingChanges((prev) => {
      const current = prev[id] || { type: "edit", changes: {} };
      if (current.type === "delete") return prev;
      return {
        ...prev,
        [id]: {
          type: "edit",
          changes: {
            ...current.changes,
            [field]: value,
          },
        },
      };
    });
  };

  const handleToggleDelete = (id: number) => {
    setPendingChanges((prev) => {
      const current = prev[id];
      if (current?.type === "delete") {
        const next = { ...prev };
        if (current.changes && Object.keys(current.changes).length > 0) {
          next[id] = { type: "edit", changes: current.changes };
        } else {
          delete next[id];
        }
        return next;
      }
      return {
        ...prev,
        [id]: {
          type: "delete",
          changes: current?.changes,
        },
      };
    });
  };

  return (
    <div className="space-y-6">
      <GlassCard level="glass" padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge variant="lavender">Preview Harness</Badge>
          <span className="text-xs text-text-secondary">
            Alterne entre o estado inicial real e a grade editável populada com fixtures
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant={mode === "populated" ? "default" : "glass"}
            onClick={() => setMode("populated")}
          >
            Grade Populada (Fixtures)
          </Button>
          <Button
            type="button"
            size="xs"
            variant={mode === "real" ? "default" : "glass"}
            onClick={() => setMode("real")}
          >
            Componente Real (Empty/Filtros)
          </Button>
        </div>
      </GlassCard>

      {mode === "real" ? (
        <PowerGridClientPage filterOptions={PREVIEW_POWER_GRID_FILTER_OPTIONS} />
      ) : (
        <div className={cn("space-y-6", pendingCount > 0 && !isFullscreen && "pb-24")}>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-primary/15 border border-primary/30 text-primary shrink-0">
                <TableProperties className="size-5" />
              </div>
              <div>
                <h1 className="text-page-title text-foreground">Power Grid</h1>
                <p className="text-subtitle">Edição em lote de transações (Preview com Fixtures)</p>
              </div>
            </div>

            <Badge variant="glass" className="tabular-financial h-8 gap-1.5 px-3 self-start md:self-auto">
              <Database className="size-3.5 text-text-secondary" />
              <span className="font-semibold text-foreground">{PREVIEW_GRID_TRANSACTIONS.length}</span>
              <span>transações carregadas</span>
            </Badge>
          </div>

          <div className="surface-base overflow-hidden rounded-2xl">
            <ExcelGrid
              data={PREVIEW_GRID_TRANSACTIONS}
              pendingChanges={pendingChanges}
              orderedCategories={orderedCategories}
              allCategories={PREVIEW_POWER_GRID_FILTER_OPTIONS.categories}
              invoiceOptions={invoiceOptions}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
              onFieldChange={handleFieldChange}
              onToggleDelete={handleToggleDelete}
            />
          </div>

          {pendingCount > 0 && !isFullscreen && (
            <div className="fixed bottom-16 md:bottom-0 left-0 right-0 z-[45] md:left-[var(--sidebar-width,256px)]">
              <div className="surface-glass-elevated relative border-t border-glass-border-elevated px-4 py-3 sm:px-6">
                <div className="glass-rim-top" aria-hidden="true" />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 border border-primary/30 text-primary">
                      <Save className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground tabular-financial truncate">
                        {pendingCount} {pendingCount === 1 ? "alteração pendente" : "alterações pendentes"}
                      </p>
                      <p className="text-xs text-text-secondary truncate">
                        Barra fixa alinhada à sidebar (--sidebar-width) e acima da bottom nav no mobile.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <Button variant="outline" onClick={() => setPendingChanges({})}>
                      Descartar
                    </Button>
                    <Button
                      onClick={() => toast.info("Modo preview: alterações em lote simuladas com sucesso.")}
                      className="gap-2"
                    >
                      <Save className="size-4" />
                      Salvar Tudo
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
