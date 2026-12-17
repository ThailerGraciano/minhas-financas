"use client";

import { getConsumptionIntelligenceData } from "@/app/actions/consumption-intelligence";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ConsumptionIntelligenceResult, ConsumptionNature } from "@/lib/consumption-intelligence";
import { formatPercentage } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileSearch,
  Layers,
  Settings2,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { AuditClassificationPanel } from "./audit-classification-panel";
import { CategoryBreakdownTable } from "./category-breakdown-table";
import { CONFIDENCE_META, STATUS_META, formatCurrencyBRL } from "./constants";
import { HistoricalEvolutionView } from "./historical-evolution-view";
import { WeeklyConsumptionChart } from "./weekly-consumption-chart";

interface ConsumptionIntelligenceCardProps {
  initialData: ConsumptionIntelligenceResult;
  selectedMonth: string;
  showBalance?: boolean;
}

type ActiveSectionTab = "weekly" | "categories" | "evolution" | "audit";

export function ConsumptionIntelligenceCard({
  initialData,
  selectedMonth,
  showBalance = true,
}: ConsumptionIntelligenceCardProps) {
  const router = useRouter();
  const [prevInitialData, setPrevInitialData] = useState(initialData);
  const [data, setData] = useState<ConsumptionIntelligenceResult>(initialData);
  const [activeTab, setActiveTab] = useState<ActiveSectionTab>("weekly");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [auditWeekFilter, setAuditWeekFilter] = useState<number | null>(null);
  const [auditNatureFilter, setAuditNatureFilter] = useState<ConsumptionNature | "all">("all");
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<number | null>(null);

  // Sincronização derivada sem setState síncrono dentro de useEffect (compatível com React 19 ESLint)
  if (initialData !== prevInitialData) {
    setPrevInitialData(initialData);
    setData(initialData);
    setSelectedCategoryId(null);
    setAuditWeekFilter(null);
    setAuditNatureFilter("all");
    setAuditCategoryFilter(null);
  }

  const refreshIntelligence = useCallback(async () => {
    const fresh = await getConsumptionIntelligenceData(selectedMonth);
    setData(fresh);
    router.refresh();
  }, [selectedMonth, router]);

  const selectedCategory = useMemo(
    () => (selectedCategoryId !== null ? (data.categories.find((c) => c.categoryId === selectedCategoryId) ?? null) : null),
    [data.categories, selectedCategoryId],
  );

  const displayedWeeks = selectedCategory ? selectedCategory.weeks : data.weeks;

  const currentWeek = useMemo(() => {
    if (selectedCategory) {
      return (
        selectedCategory.weeks.find((w) => w.state === "in_progress") ??
        selectedCategory.weeks[selectedCategory.weeks.length - 1] ??
        null
      );
    }
    return data.currentWeek;
  }, [selectedCategory, data.currentWeek]);

  const handleSelectWeekForAudit = (weekNumber: 1 | 2 | 3 | 4 | 5) => {
    setAuditWeekFilter(weekNumber);
    setAuditNatureFilter("all");
    setAuditCategoryFilter(selectedCategoryId);
    setActiveTab("audit");
  };

  const handleSelectCategoryForAudit = (categoryId: number) => {
    setAuditCategoryFilter(categoryId);
    setAuditWeekFilter(null);
    setAuditNatureFilter("all");
    setActiveTab("audit");
  };

  const overallStatusMeta = STATUS_META[data.summary.overallStatus];
  const overallConfMeta = CONFIDENCE_META[data.summary.overallConfidence];
  const { excludedTotals } = data.summary;

  return (
    <Card variant="glass" className="@container relative w-full min-w-0 gap-5 p-5 sm:p-6">
      <div
        className="pointer-events-none absolute -top-20 -right-20 size-72 rounded-full bg-[radial-gradient(circle,var(--aurora-glow-lavender)_0%,transparent_70%)]"
        aria-hidden="true"
      />

      {/* Cabeçalho */}
      <CardHeader className="relative z-10 p-0 gap-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
              <Activity className="size-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-section-title text-foreground">Inteligência de Consumo</h2>
                <Badge variant="outline" className={cn("text-xs", overallStatusMeta.badgeClass)}>
                  {overallStatusMeta.label}
                </Badge>
                <Badge
                  variant="outline"
                  className="text-xs"
                  title="Cálculo independente do fluxo de caixa: considera sempre a data real da compra (launch_date)."
                >
                  Base: data da compra
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-text-secondary">
                Consumo recorrente semanal ({data.cycleStartDate.split("-").reverse().join("/")} a{" "}
                {data.cycleEndDate.split("-").reverse().join("/")}) • Referência:{" "}
                <span className="tabular-financial">{data.summary.validBaselineCount}/3</span> competências anteriores
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="glass" size="sm" className="rounded-full">
              <Link
                href="/categories"
                title="Configurar a natureza padrão das categorias e subcategorias"
              >
                <Settings2 className="size-3.5 text-primary" />
                <span>Configurar categorias</span>
              </Link>
            </Button>

            {excludedTotals.unclassifiedCount > 0 && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setAuditNatureFilter("unclassified");
                  setAuditWeekFilter(null);
                  setAuditCategoryFilter(null);
                  setActiveTab("audit");
                }}
              >
                <AlertTriangle className="size-3.5" />
                <span>
                  {excludedTotals.unclassifiedCount} não classificado
                  {excludedTotals.unclassifiedCount > 1 ? "s" : ""}
                </span>
              </Button>
            )}

            {data.categories.length > 0 && (
              <Select
                value={selectedCategoryId === null ? "all" : String(selectedCategoryId)}
                onValueChange={(val) => setSelectedCategoryId(val === "all" ? null : Number(val))}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Filtrar gráfico semanal por categoria"
                  className="surface-glass-interactive w-full sm:w-[230px] rounded-full border-glass-border whitespace-nowrap"
                >
                  <SelectValue placeholder="Todas categorias" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas categorias (Consolidado)</SelectItem>
                  {data.categories.map((cat) => (
                    <SelectItem key={cat.categoryId} value={String(cat.categoryId)}>
                      {cat.categoryName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="relative z-10 flex flex-col gap-5 p-0">
        {/* Banner orientativo quando nenhuma categoria/subcategoria foi tipada ainda */}
        {data.summary.realizedTotal === 0 && excludedTotals.unclassifiedCount > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs">
            <div className="space-y-0.5">
              <p className="font-semibold text-foreground">
                Defina quais categorias ou subcategorias representam consumo recorrente
              </p>
              <p className="text-text-secondary">
                Subcategorias herdam a natureza da categoria pai e começam como &quot;Não definido&quot;. Assim você
                separa a compra do mês de compras pontuais de consumo.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button asChild size="sm" className="rounded-full">
                <Link href="/categories">Configurar em Categorias</Link>
              </Button>
              <Button
                type="button"
                variant="glass"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setAuditNatureFilter("unclassified");
                  setAuditWeekFilter(null);
                  setAuditCategoryFilter(null);
                  setActiveTab("audit");
                }}
              >
                Ver pendentes
              </Button>
            </div>
          </div>
        )}

        {/* KPIs Gerais */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
          <div className="surface-base flex flex-col justify-between rounded-xl p-3.5">
            <span className="text-xs font-medium text-text-secondary">Consumo realizado</span>
            <p className="text-metric-sm tabular-financial mt-1.5 text-foreground whitespace-nowrap">
              {formatCurrencyBRL(data.summary.realizedTotal, showBalance)}
            </p>
            <span className="mt-0.5 text-xs text-text-secondary">Consumo recorrente</span>
          </div>

          <div className="surface-base flex flex-col justify-between rounded-xl p-3.5">
            <span className="text-xs font-medium text-text-secondary">Esperado na comp.</span>
            <p className="text-metric-sm tabular-financial mt-1.5 text-foreground whitespace-nowrap">
              {data.summary.referenceSource === "none"
                ? "Sem base"
                : formatCurrencyBRL(data.summary.expectedCompetencyTotal, showBalance)}
            </p>
            <span className="tabular-financial mt-0.5 text-xs text-text-secondary truncate">
              {data.summary.referenceSource === "provisional_budget"
                ? "Provisório (orçamento)"
                : data.summary.referenceSource === "history"
                  ? `Até hoje: ${formatCurrencyBRL(data.summary.expectedToDateTotal, showBalance)}`
                  : "Aguardando histórico"}
            </span>
          </div>

          <div className="surface-base flex flex-col justify-between rounded-xl p-3.5">
            <span className="text-xs font-medium text-text-secondary">Previsão fechamento</span>
            <p className="text-metric-sm tabular-financial mt-1.5 text-primary whitespace-nowrap">
              {data.summary.projectedClosing !== null
                ? formatCurrencyBRL(data.summary.projectedClosing, showBalance)
                : "Sem previsão"}
            </p>
            <span className="tabular-financial mt-0.5 text-xs text-text-secondary truncate">
              {data.scenarios.hasStatisticalBasis &&
              data.scenarios.optimistic !== null &&
              data.scenarios.pessimistic !== null
                ? `${formatCurrencyBRL(data.scenarios.optimistic, showBalance)} – ${formatCurrencyBRL(data.scenarios.pessimistic, showBalance)}`
                : "Cenário provável"}
            </span>
          </div>

          <div className="surface-base flex flex-col justify-between rounded-xl p-3.5">
            <span className="text-xs font-medium text-text-secondary">Prev. vs. histórico</span>
            <p
              className={cn(
                "text-metric-sm tabular-financial mt-1.5 whitespace-nowrap",
                data.summary.differenceVsHistoryAmount === null
                  ? "text-text-secondary"
                  : data.summary.differenceVsHistoryAmount > 0
                    ? "text-expense"
                    : "text-income",
              )}
            >
              {data.summary.differenceVsHistoryAmount === null
                ? "—"
                : `${data.summary.differenceVsHistoryAmount > 0 ? "+" : ""}${formatCurrencyBRL(data.summary.differenceVsHistoryAmount, showBalance)}`}
            </p>
            <span className="tabular-financial mt-0.5 text-xs text-text-secondary">
              {data.summary.differenceVsHistoryPercent !== null
                ? `${data.summary.differenceVsHistoryPercent > 0 ? "+" : ""}${formatPercentage(data.summary.differenceVsHistoryPercent, 1)} vs. esp.`
                : "Sem comparativo"}
            </span>
          </div>

          <div className="surface-base flex flex-col justify-between rounded-xl p-3.5">
            <span className="text-xs font-medium text-text-secondary">% do orçamento</span>
            <p className="text-metric-sm tabular-financial mt-1.5 text-foreground whitespace-nowrap">
              {data.summary.budgetConsumptionPercent !== null
                ? formatPercentage(data.summary.budgetConsumptionPercent, 0)
                : "—"}
            </p>
            <span className="tabular-financial mt-0.5 text-xs text-text-secondary truncate">
              {data.summary.recurringBudgetTotal !== null
                ? `Teto: ${formatCurrencyBRL(data.summary.recurringBudgetTotal, showBalance)}`
                : "Sem orçamento"}
            </span>
          </div>

          <div className="surface-base flex flex-col justify-between rounded-xl p-3.5">
            <span className="text-xs font-medium text-text-secondary">Confiança geral</span>
            <div className="mt-1.5 flex items-center gap-1.5">
              <ShieldCheck className="size-4 shrink-0 text-primary" />
              <Badge variant="outline" className={cn("text-xs", overallConfMeta.badgeClass)}>
                {overallConfMeta.label}
              </Badge>
            </div>
            <span
              className="mt-0.5 block truncate text-xs text-text-secondary"
              title={data.summary.confidenceReasons.join(" ")}
            >
              {data.summary.confidenceReasons[0] ?? `${data.summary.validBaselineCount}/3 competências`}
            </span>
          </div>
        </div>

        {/* Abas da Seção */}
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ActiveSectionTab)} className="w-full gap-4">
          <TabsList variant="default" className="grid h-auto w-full grid-cols-2 lg:grid-cols-4">
            <TabsTrigger value="weekly" className="text-xs">
              <TrendingUp className="size-3.5" />
              <span>Visão Semanal</span>
            </TabsTrigger>
            <TabsTrigger value="categories" className="text-xs">
              <Layers className="size-3.5" />
              <span>Por Categoria ({data.categories.length})</span>
            </TabsTrigger>
            <TabsTrigger value="evolution" className="text-xs">
              <CalendarClock className="size-3.5" />
              <span>Evolução (3m)</span>
            </TabsTrigger>
            <TabsTrigger value="audit" className="text-xs">
              <FileSearch className="size-3.5" />
              <span>
                Auditoria ({data.auditTransactions.length})
                {excludedTotals.unclassifiedCount > 0 ? ` • ${excludedTotals.unclassifiedCount}` : ""}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="weekly" className="space-y-4 mt-0">
            {selectedCategory && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/35 bg-primary/10 px-3.5 py-2 text-xs">
                <span className="text-text-secondary">
                  Exibindo semanas da categoria <strong className="text-foreground">{selectedCategory.categoryName}</strong>
                </span>
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => setSelectedCategoryId(null)}
                  className="h-auto p-0 text-xs font-semibold"
                >
                  Voltar ao consolidado
                </Button>
              </div>
            )}

            <WeeklyConsumptionChart
              weeks={displayedWeeks}
              showBalance={showBalance}
              onSelectWeek={handleSelectWeekForAudit}
            />

            {/* Semana Atual (comparação parcial equivalente) + 3 Cenários da Competência */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {currentWeek && (
                <div className="surface-base rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-foreground block">
                        {currentWeek.state === "in_progress"
                          ? `Semana em andamento (${currentWeek.label})`
                          : `Resumo da ${currentWeek.label}`}
                      </span>
                      <span className="block text-xs text-text-secondary mt-0.5">
                        {currentWeek.dateRangeLabel}
                        {currentWeek.isPartial
                          ? ` • Comparando dias 1 a ${currentWeek.elapsedDays} de ${currentWeek.dayCount}`
                          : ""}
                      </span>
                    </div>
                    <Badge variant="outline" className={cn("shrink-0 text-xs", STATUS_META[currentWeek.status].badgeClass)}>
                      {STATUS_META[currentWeek.status].label}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 pt-0.5 text-xs">
                    <div>
                      <span className="block text-xs text-text-secondary">Realizado</span>
                      <span className="tabular-financial text-sm font-bold text-foreground">
                        {formatCurrencyBRL(currentWeek.actualToDate, showBalance)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs text-text-secondary">
                        {currentWeek.isPartial ? `Esp. até dia ${currentWeek.elapsedDays}` : "Esperado"}
                      </span>
                      <span className="tabular-financial text-sm font-semibold text-foreground/90">
                        {currentWeek.referenceSource === "none"
                          ? "—"
                          : formatCurrencyBRL(currentWeek.expectedToDateMean, showBalance)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs text-text-secondary">Previsão semana</span>
                      <span className="tabular-financial text-sm font-bold text-info">
                        {formatCurrencyBRL(currentWeek.projectedTotal, showBalance)}
                      </span>
                    </div>
                  </div>

                  {currentWeek.confidenceReasons.length > 0 && (
                    <p className="border-t border-border/60 pt-2 text-xs text-text-secondary">
                      {currentWeek.confidenceReasons.join(" ")}
                    </p>
                  )}
                </div>
              )}

              <div className="surface-base rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">Cenários de fechamento da competência</span>
                  <Badge variant="outline" className="text-xs">
                    {data.scenarios.hasStatisticalBasis
                      ? "Base estatística"
                      : data.scenarios.referenceSource === "provisional_budget"
                        ? "Orçamento provisório"
                        : "Dados limitados"}
                  </Badge>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-income-border bg-income-soft p-2.5">
                    <span className="block text-xs font-medium text-income">Otimista</span>
                    <span className="tabular-financial mt-0.5 block text-sm font-bold text-foreground">
                      {data.scenarios.optimistic !== null
                        ? formatCurrencyBRL(data.scenarios.optimistic, showBalance)
                        : "—"}
                    </span>
                  </div>
                  <div className="rounded-xl border border-primary/35 bg-primary/12 p-2.5">
                    <span className="block text-xs font-medium text-primary">Provável</span>
                    <span className="tabular-financial mt-0.5 block text-sm font-bold text-foreground">
                      {data.scenarios.probable !== null
                        ? formatCurrencyBRL(data.scenarios.probable, showBalance)
                        : "—"}
                    </span>
                  </div>
                  <div className="rounded-xl border border-expense-border bg-expense-soft p-2.5">
                    <span className="block text-xs font-medium text-expense">Pessimista</span>
                    <span className="tabular-financial mt-0.5 block text-sm font-bold text-foreground">
                      {data.scenarios.pessimistic !== null
                        ? formatCurrencyBRL(data.scenarios.pessimistic, showBalance)
                        : "—"}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-text-secondary">{data.scenarios.explanation}</p>
              </div>
            </div>

            {/* Acompanhamento separado de Compras Parceladas */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-info-border bg-info-soft/55 p-4">
              <div className="flex items-start gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-info-border bg-info-soft text-info">
                  <Layers className="size-4" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      Compras Parceladas (separado do consumo variável)
                    </span>
                    <Badge variant="info" className="text-xs">
                      {data.installmentsSummary.currentCount} parcela
                      {data.installmentsSummary.currentCount === 1 ? "" : "s"} na comp.
                    </Badge>
                  </div>
                  <p className="tabular-financial text-xs text-text-secondary">
                    {data.installmentsSummary.validBaselineCount > 0
                      ? `Média dos últimos ${data.installmentsSummary.validBaselineCount} mes(es): ${formatCurrencyBRL(data.installmentsSummary.historicalMean, showBalance)}`
                      : "Sem histórico anterior para comparação de parceladas."}
                    {data.installmentsSummary.differenceAmount !== null && (
                      <span
                        className={cn(
                          "ml-1.5 font-semibold",
                          data.installmentsSummary.differenceAmount > 0 ? "text-expense" : "text-income",
                        )}
                      >
                        ({data.installmentsSummary.differenceAmount > 0 ? "+" : ""}
                        {formatCurrencyBRL(data.installmentsSummary.differenceAmount, showBalance)}
                        {data.installmentsSummary.differencePercent !== null
                          ? `, ${data.installmentsSummary.differencePercent > 0 ? "+" : ""}${formatPercentage(data.installmentsSummary.differencePercent, 1)}`
                          : ""}
                        )
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <div className="text-left sm:text-right">
                  <span className="block text-xs text-text-secondary">Total parcelado no ciclo</span>
                  <span className="text-metric-sm tabular-financial font-bold text-info">
                    {formatCurrencyBRL(data.installmentsSummary.currentTotal, showBalance)}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAuditNatureFilter("installment");
                    setAuditWeekFilter(null);
                    setAuditCategoryFilter(null);
                    setActiveTab("audit");
                  }}
                  className="rounded-full border-info-border bg-info-soft text-info hover:bg-info/22"
                >
                  Ver parcelas
                </Button>
              </div>
            </div>

            {/* Indicadores separados (transparência do que NÃO contamina o consumo) */}
            <div className="surface-base flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs text-text-secondary">
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <CheckCircle2 className="size-3.5 shrink-0 text-income" />
                <span>Isolamento ativo (excluídos da média de consumo):</span>
              </div>
              <div className="tabular-financial flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  Parceladas:{" "}
                  <strong className="text-info">{formatCurrencyBRL(excludedTotals.installment, showBalance)}</strong>
                </span>
                <span>
                  Fixas:{" "}
                  <strong className="text-foreground">{formatCurrencyBRL(excludedTotals.fixed, showBalance)}</strong>
                </span>
                <span>
                  Extraordinárias:{" "}
                  <strong className="text-foreground">
                    {formatCurrencyBRL(excludedTotals.extraordinary, showBalance)}
                  </strong>
                </span>
                <span>
                  Movimentações/Fatura:{" "}
                  <strong className="text-foreground">
                    {formatCurrencyBRL(excludedTotals.financialMovement, showBalance)}
                  </strong>
                </span>
                {excludedTotals.individualWithdrawal > 0 && (
                  <span>
                    Retiradas:{" "}
                    <strong className="text-foreground">
                      {formatCurrencyBRL(excludedTotals.individualWithdrawal, showBalance)}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="categories" className="mt-0">
            <CategoryBreakdownTable
              categories={data.categories}
              showBalance={showBalance}
              selectedCategoryId={selectedCategoryId}
              onSelectCategory={(catId) => {
                setSelectedCategoryId(catId);
                if (catId !== null) setActiveTab("weekly");
              }}
              onAuditCategory={handleSelectCategoryForAudit}
            />
          </TabsContent>

          <TabsContent value="evolution" className="mt-0">
            <HistoricalEvolutionView
              months={data.historicalEvolution.months}
              trend={data.historicalEvolution.trend}
              trendPercent={data.historicalEvolution.trendPercent}
              showBalance={showBalance}
            />
          </TabsContent>

          <TabsContent value="audit" className="mt-0">
            <AuditClassificationPanel
              transactions={data.auditTransactions}
              showBalance={showBalance}
              filterWeek={auditWeekFilter}
              onFilterWeekChange={setAuditWeekFilter}
              filterNature={auditNatureFilter}
              onFilterNatureChange={setAuditNatureFilter}
              filterCategoryId={auditCategoryFilter}
              onFilterCategoryIdChange={setAuditCategoryFilter}
              onClassificationUpdated={refreshIntelligence}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
