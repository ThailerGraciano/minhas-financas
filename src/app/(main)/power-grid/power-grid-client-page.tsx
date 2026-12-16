"use client";

import { processBatchUpdates } from "@/app/actions/batch";
import {
  getGridFilterOptions,
  getTransactionsForGrid,
  type GridDateType,
  type GridFilters,
  type GridTransaction,
} from "@/app/actions/power-grid";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingState } from "@/components/ui/loading-spinner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { orderByMostUsedCategory } from "@/lib/category-utils";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { exportPowerGridToCSV, type ExportableTransaction } from "@/lib/utils/export";
import { addMonths, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CheckCircle2,
  Database,
  Download,
  Filter,
  Minimize2,
  Save,
  Search,
  TableProperties,
  X,
} from "lucide-react";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { ExcelGrid, type PendingChange } from "./excel-grid";

type FilterOptions = Awaited<ReturnType<typeof getGridFilterOptions>>;

interface PowerGridClientPageProps {
  filterOptions: FilterOptions;
}

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function generateInvoiceOptions(baseDateStr?: string): { value: string; label: string }[] {
  const baseDate = baseDateStr ? parseISO(baseDateStr) : new Date();

  const options = [];
  for (let i = -6; i <= 12; i++) {
    const d = addMonths(baseDate, i);
    const value = format(d, "yyyy-MM");
    const label = format(d, "MMMM/yyyy", { locale: ptBR });
    options.push({ value, label: label.charAt(0).toUpperCase() + label.slice(1) });
  }
  return options;
}

export function PowerGridClientPage({ filterOptions }: PowerGridClientPageProps) {
  // ─── Filter state ──────────────────────────────────────
  const [dateType, setDateType] = useState<GridDateType>("dueDate");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");
  const [amountMin, setAmountMin] = useState("");
  const [amountMax, setAmountMax] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("");
  const [creditCardId, setCreditCardId] = useState("");
  const [invoiceMonth, setInvoiceMonth] = useState("");

  // ─── Data state ────────────────────────────────────────
  const [data, setData] = useState<GridTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  // ─── Edit state ────────────────────────────────────────
  const [pendingChanges, setPendingChanges] = useState<Record<number, PendingChange>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [batchResult, setBatchResult] = useState<{
    batchId: string;
    updatedCount: number;
    deletedCount: number;
    balanceAdjustments: Array<{ accountId: number; delta: number }>;
  } | null>(null);

  const isMounted = useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);
  const invoiceOptions = useMemo(() => (isMounted ? generateInvoiceOptions() : []), [isMounted]);

  const orderedCategories = useMemo(
    () => orderByMostUsedCategory(filterOptions.categories, data),
    [filterOptions.categories, data],
  );

  const activeFilterCount = [
    dateStart,
    dateEnd,
    amountMin,
    amountMax,
    categoryId && categoryId !== "all" ? categoryId : null,
    status && status !== "all" ? status : null,
    creditCardId && creditCardId !== "all" ? creditCardId : null,
    invoiceMonth && invoiceMonth !== "all" ? invoiceMonth : null,
  ].filter(Boolean).length;

  const handleLoad = useCallback(async () => {
    setLoading(true);
    try {
      const filters: GridFilters = {
        dateType,
      };

      if (dateStart) filters.dateStart = dateStart;
      if (dateEnd) filters.dateEnd = dateEnd;
      if (amountMin) filters.amountMin = Number(amountMin);
      if (amountMax) filters.amountMax = Number(amountMax);
      if (categoryId && categoryId !== "all") filters.categoryId = Number(categoryId);
      if (status === "paid" || status === "pending") filters.status = status;
      if (creditCardId && creditCardId !== "all") filters.creditCardId = Number(creditCardId);
      if (invoiceMonth && invoiceMonth !== "all") filters.invoiceMonth = invoiceMonth;

      const result = await getTransactionsForGrid(filters);
      setData(result);
      setHasLoaded(true);
      setPendingChanges({});
    } catch (error) {
      console.error("Error loading grid data:", error);
      toast.error("Erro ao carregar transações da grade.");
    } finally {
      setLoading(false);
    }
  }, [dateType, dateStart, dateEnd, amountMin, amountMax, categoryId, status, creditCardId, invoiceMonth]);

  const handleClearFilters = useCallback(() => {
    setDateType("dueDate");
    setDateStart("");
    setDateEnd("");
    setAmountMin("");
    setAmountMax("");
    setCategoryId("");
    setStatus("");
    setCreditCardId("");
    setInvoiceMonth("");
  }, []);

  // ─── Change Handlers ───────────────────────────────────

  const handleFieldChange = (id: number, field: keyof GridTransaction, value: string | number | null) => {
    setPendingChanges((prev) => {
      const current = prev[id] || { type: "edit", changes: {} };
      if (current.type === "delete") return prev;

      const newChanges = { ...current.changes, [field]: value };
      return { ...prev, [id]: { type: "edit", changes: newChanges } };
    });
  };

  const handleToggleDelete = (id: number) => {
    setPendingChanges((prev) => {
      const current = prev[id];
      if (current?.type === "delete") {
        const newPrev = { ...prev };
        if (current.changes && Object.keys(current.changes).length > 0) {
          newPrev[id] = { type: "edit", changes: current.changes };
        } else {
          delete newPrev[id];
        }
        return newPrev;
      } else {
        return { ...prev, [id]: { type: "delete", changes: current?.changes } };
      }
    });
  };

  const handleSaveBatch = async () => {
    setIsSaving(true);
    try {
      const updates = [];
      const deletes = [];

      for (const [idStr, pending] of Object.entries(pendingChanges)) {
        const id = Number(idStr);
        const original = data.find((t) => t.id === id);
        if (!original) continue;

        if (pending.type === "delete") {
          deletes.push({ id, original: original as NonNullable<GridTransaction> });
        } else if (pending.type === "edit" && pending.changes) {
          const formattedChanges: Record<string, string | number | null | undefined> = {};

          if (pending.changes.dueDate) formattedChanges.dueDate = pending.changes.dueDate;
          if (pending.changes.launchDate) formattedChanges.launchDate = pending.changes.launchDate;
          if (pending.changes.description) formattedChanges.description = pending.changes.description;
          if (pending.changes.amount !== undefined) {
            formattedChanges.amount = String(pending.changes.amount);
          }
          if (pending.changes.categoryId) formattedChanges.categoryId = pending.changes.categoryId;
          if (pending.changes.subcategoryId !== undefined)
            formattedChanges.subcategoryId = pending.changes.subcategoryId;
          if (pending.changes.invoiceMonth !== undefined) formattedChanges.invoiceMonth = pending.changes.invoiceMonth;
          if (pending.changes.status) formattedChanges.status = pending.changes.status;

          if (Object.keys(formattedChanges).length > 0) {
            updates.push({ id, changes: formattedChanges, original: original as NonNullable<GridTransaction> });
          }
        }
      }

      const result = await processBatchUpdates(updates, deletes);
      if (result.success) {
        setBatchResult(result.summary || null);
      } else {
        toast.error("Erro ao salvar: " + result.error);
      }
    } catch (error) {
      console.error("Batch save error:", error);
      toast.error("Erro inesperado ao salvar alterações.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportCSV = useCallback(() => {
    if (data.length === 0) return;

    const exportRows: ExportableTransaction[] = [];
    for (const tx of data) {
      const pending = pendingChanges[tx.id];
      if (pending?.type === "delete") continue;

      const changes = pending?.changes;
      const effectiveCategoryId = changes?.categoryId ?? tx.categoryId;
      const effectiveSubcategoryId =
        changes?.subcategoryId !== undefined ? changes.subcategoryId : tx.subcategoryId;

      const catObj = filterOptions.categories.find((c) => c.id === effectiveCategoryId);
      const subcatObj = catObj?.subcategories.find((s) => s.id === effectiveSubcategoryId);

      exportRows.push({
        dueDate: changes?.dueDate ?? tx.dueDate,
        launchDate: tx.launchDate,
        description: changes?.description ?? tx.description,
        amount: changes?.amount ?? tx.amount,
        type: tx.type,
        status: changes?.status ?? tx.status,
        invoiceMonth: changes?.invoiceMonth !== undefined ? changes.invoiceMonth : tx.invoiceMonth,
        category: catObj ? { name: catObj.name } : tx.category,
        subcategory:
          effectiveSubcategoryId === null ? null : subcatObj ? { name: subcatObj.name } : tx.subcategory,
        account: tx.account,
        creditCard: tx.creditCard,
      });
    }

    exportPowerGridToCSV(exportRows);
  }, [data, pendingChanges, filterOptions.categories]);

  const handleCloseModal = () => {
    setBatchResult(null);
    handleLoad();
  };

  const pendingCount = Object.keys(pendingChanges).length;

  return (
    <div className={cn("space-y-6", pendingCount > 0 && !isFullscreen && "pb-24")}>
      {/* ─── Header ─────────────────────────────────────── */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/15 border border-primary/30 text-primary shrink-0">
            <TableProperties className="size-5" />
          </div>
          <div>
            <h1 className="text-page-title text-foreground">Power Grid</h1>
            <p className="text-subtitle">Edição em lote de transações</p>
          </div>
        </div>

        {hasLoaded && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="glass" className="tabular-financial h-8 gap-1.5 px-3">
              <Database className="size-3.5 text-text-secondary" />
              <span className="font-semibold text-foreground">{data.length}</span>
              <span>{data.length === 1 ? "transação" : "transações"}</span>
            </Badge>
            {data.length > 0 && (
              <Button variant="glass" size="sm" onClick={handleExportCSV} className="gap-2">
                <Download className="size-4" />
                Exportar CSV
              </Button>
            )}
          </div>
        )}
      </div>

      {/* ─── Filters Panel ──────────────────────────────── */}
      <Accordion type="single" collapsible defaultValue="filters">
        <AccordionItem value="filters" className="surface-glass rounded-2xl border border-glass-border px-1">
          <AccordionTrigger className="px-3.5 py-3 hover:no-underline">
            <div className="flex items-center gap-2">
              <Filter className="size-4 text-primary" />
              <span className="text-section-title text-foreground">Filtros</span>
              {activeFilterCount > 0 && (
                <Badge variant="lavender" className="tabular-financial">
                  {activeFilterCount}
                </Badge>
              )}
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-3.5 pb-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* ── Date Type ────────────────────────── */}
              <div className="space-y-1.5">
                <Label htmlFor="power-grid-date-type" className="text-field-label">
                  Tipo de Data
                </Label>
                <Select value={dateType} onValueChange={(v) => setDateType(v as GridDateType)}>
                  <SelectTrigger id="power-grid-date-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dueDate">Vencimento</SelectItem>
                    <SelectItem value="launchDate">Lançamento</SelectItem>
                    <SelectItem value="paidAt">Pagamento</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* ── Date Range ───────────────────────── */}
              <div className="space-y-1.5">
                <Label htmlFor="power-grid-date-start" className="text-field-label">
                  Data Início
                </Label>
                <Input
                  id="power-grid-date-start"
                  type="date"
                  value={dateStart}
                  onChange={(e) => setDateStart(e.target.value)}
                  className="tabular-financial"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="power-grid-date-end" className="text-field-label">
                  Data Fim
                </Label>
                <Input
                  id="power-grid-date-end"
                  type="date"
                  value={dateEnd}
                  onChange={(e) => setDateEnd(e.target.value)}
                  className="tabular-financial"
                />
              </div>

              {/* ── Amount Range ─────────────────────── */}
              <div className="space-y-1.5">
                <Label htmlFor="power-grid-amount-min" className="text-field-label">
                  Valor Mínimo
                </Label>
                <Input
                  id="power-grid-amount-min"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0,00"
                  value={amountMin}
                  onChange={(e) => setAmountMin(e.target.value)}
                  className="tabular-financial"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="power-grid-amount-max" className="text-field-label">
                  Valor Máximo
                </Label>
                <Input
                  id="power-grid-amount-max"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="99.999,99"
                  value={amountMax}
                  onChange={(e) => setAmountMax(e.target.value)}
                  className="tabular-financial"
                />
              </div>

              {/* ── Category ─────────────────────────── */}
              <div className="space-y-1.5">
                <Label htmlFor="power-grid-category" className="text-field-label">
                  Categoria
                </Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger id="power-grid-category" className="w-full">
                    <SelectValue placeholder="Todas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    {orderedCategories.map((cat) => (
                      <SelectItem key={cat.id} value={String(cat.id)}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* ── Status ───────────────────────────── */}
              <div className="space-y-1.5">
                <Label htmlFor="power-grid-status" className="text-field-label">
                  Status
                </Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger id="power-grid-status" className="w-full">
                    <SelectValue placeholder="Todos" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    <SelectItem value="paid">Pago</SelectItem>
                    <SelectItem value="pending">Pendente</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* ── Credit Card ──────────────────────── */}
              <div className="space-y-1.5">
                <Label htmlFor="power-grid-credit-card" className="text-field-label">
                  Cartão de Crédito
                </Label>
                <Select value={creditCardId} onValueChange={setCreditCardId}>
                  <SelectTrigger id="power-grid-credit-card" className="w-full">
                    <SelectValue placeholder="Todos" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    {filterOptions.creditCards.map((card) => (
                      <SelectItem key={card.id} value={String(card.id)}>
                        {card.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* ── Invoice Month ────────────────────── */}
              <div className="space-y-1.5">
                <Label htmlFor="power-grid-invoice-month" className="text-field-label">
                  Mês da Fatura
                </Label>
                <Select value={invoiceMonth} onValueChange={setInvoiceMonth}>
                  <SelectTrigger id="power-grid-invoice-month" className="w-full">
                    <SelectValue placeholder="Todas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as Faturas</SelectItem>
                    {invoiceOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* ── Actions ──────────────────────────────── */}
            <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {activeFilterCount > 0 && (
                <Button variant="ghost" size="sm" onClick={handleClearFilters} className="gap-1.5">
                  <X className="size-3.5" /> Limpar filtros
                </Button>
              )}
              <Button onClick={handleLoad} isLoading={loading} disabled={loading} className="gap-2">
                <Search className="size-4" />
                Carregar Dados
              </Button>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      {/* ─── Table Area ─────────────────────────────────── */}
      <div className="surface-base overflow-hidden rounded-2xl">
        {loading ? (
          <LoadingState
            variant="card"
            label="Carregando transações..."
            description="Preparando a grade editável."
            className="h-[400px] border-0 bg-transparent shadow-none"
          />
        ) : !hasLoaded ? (
          <EmptyState
            surface="transparent"
            icon={<TableProperties className="size-5 text-text-secondary" />}
            title="Nenhum dado carregado"
            description='Selecione os filtros desejados e clique em "Carregar Dados" para exibir as transações na grade.'
            className="h-[400px] border-0"
          />
        ) : data.length === 0 ? (
          <EmptyState
            surface="transparent"
            icon={<Search className="size-5 text-text-secondary" />}
            title="Nenhuma transação encontrada"
            description="Ajuste os filtros aplicados e tente novamente."
            className="h-[400px] border-0"
          />
        ) : !isFullscreen ? (
          <ExcelGrid
            data={data}
            pendingChanges={pendingChanges}
            orderedCategories={orderedCategories}
            allCategories={filterOptions.categories}
            invoiceOptions={invoiceOptions}
            onToggleFullscreen={() => setIsFullscreen(true)}
            onFieldChange={handleFieldChange}
            onToggleDelete={handleToggleDelete}
          />
        ) : null}
      </div>

      {/* ─── Fullscreen Grid Portal (escapes SidebarLayout z-10 stacking context) ── */}
      {isMounted &&
        isFullscreen &&
        hasLoaded &&
        data.length > 0 &&
        createPortal(
          <div className="fixed inset-0 z-[45] flex flex-col bg-background">
            <div className="surface-glass-elevated flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-glass-border-elevated px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2">
                  <TableProperties className="size-4 text-primary" />
                  <span className="font-semibold text-foreground">Power Grid</span>
                </div>
                <Badge variant="glass" className="tabular-financial">
                  {data.length} {data.length === 1 ? "transação" : "transações"}
                </Badge>
                {pendingCount > 0 && (
                  <Badge variant="lavender" className="tabular-financial">
                    {pendingCount} {pendingCount === 1 ? "alteração pendente" : "alterações pendentes"}
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {pendingCount > 0 && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPendingChanges({})}
                      disabled={isSaving}
                    >
                      Descartar
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleSaveBatch}
                      isLoading={isSaving}
                      disabled={isSaving}
                      className="gap-1.5"
                    >
                      <Save className="size-3.5" />
                      Salvar Tudo
                    </Button>
                  </>
                )}
                <Button variant="glass" size="sm" onClick={handleExportCSV} className="gap-1.5">
                  <Download className="size-3.5" />
                  Exportar CSV
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setIsFullscreen(false)} className="gap-1.5">
                  <Minimize2 className="size-3.5" />
                  Sair da tela cheia
                </Button>
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <ExcelGrid
                data={data}
                pendingChanges={pendingChanges}
                orderedCategories={orderedCategories}
                allCategories={filterOptions.categories}
                invoiceOptions={invoiceOptions}
                isFullscreen={true}
                onFieldChange={handleFieldChange}
                onToggleDelete={handleToggleDelete}
              />
            </div>
          </div>,
          document.body,
        )}

      {/* ─── Save Footer Bar ────────────────────────────── */}
      {pendingCount > 0 && !isFullscreen && (
        <div className="fixed bottom-16 md:bottom-0 left-0 right-0 z-[45] md:left-[var(--sidebar-width,256px)] animate-in slide-in-from-bottom-6 duration-300">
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
                    As modificações só serão aplicadas ao salvar.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 shrink-0">
                <Button variant="outline" onClick={() => setPendingChanges({})} disabled={isSaving}>
                  Descartar
                </Button>
                <Button onClick={handleSaveBatch} isLoading={isSaving} disabled={isSaving} className="gap-2">
                  <Save className="size-4" />
                  Salvar Tudo
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Batch Result Modal ─────────────────────────── */}
      <Dialog open={!!batchResult} onOpenChange={(open) => !open && handleCloseModal()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-5 text-income shrink-0" />
              Lote processado com sucesso
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3.5">
              <GlassCard level="base" padding="default" className="flex flex-col items-center justify-center text-center">
                <span className="text-display-kpi text-primary tabular-financial">
                  {batchResult?.updatedCount || 0}
                </span>
                <span className="text-xs text-text-secondary mt-1">Atualizadas</span>
              </GlassCard>
              <GlassCard level="base" padding="default" className="flex flex-col items-center justify-center text-center">
                <span className="text-display-kpi text-expense tabular-financial">
                  {batchResult?.deletedCount || 0}
                </span>
                <span className="text-xs text-text-secondary mt-1">Excluídas</span>
              </GlassCard>
            </div>

            {batchResult?.balanceAdjustments && batchResult.balanceAdjustments.length > 0 && (
              <GlassCard level="base" padding="sm" className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">Ajustes de Saldo</p>
                <div className="space-y-1.5">
                  {batchResult.balanceAdjustments.map((adj: { accountId: number; delta: number }) => (
                    <div key={adj.accountId} className="flex justify-between text-sm">
                      <span className="text-text-secondary">Conta ID: {adj.accountId}</span>
                      <span
                        className={cn(
                          "font-semibold tabular-financial",
                          adj.delta >= 0 ? "text-income" : "text-expense",
                        )}
                      >
                        {formatCurrency(adj.delta, { showSign: adj.delta >= 0 })}
                      </span>
                    </div>
                  ))}
                </div>
              </GlassCard>
            )}
            <p className="text-center text-xs text-text-muted">
              ID do Lote:{" "}
              <code className="rounded bg-surface-interactive px-1.5 py-0.5 font-mono text-primary">
                {batchResult?.batchId}
              </code>
            </p>
          </div>
          <DialogFooter>
            <Button onClick={handleCloseModal} className="w-full">
              Continuar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
