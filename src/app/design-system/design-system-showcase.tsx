"use client";

import { AmbientLiquidBackground } from "@/components/ambient-liquid-background";
import {
  CHART_AXIS_TICK_STYLE,
  CHART_BAR_CURSOR,
  CHART_GRADIENTS,
  CHART_GRID_PROPS,
  CHART_SEMANTIC_COLORS,
  CHART_SERIES_COLORS,
  CHART_TOOLTIP_CURSOR,
  ChartEmptyState,
} from "@/components/charts/chart-theme";
import { MIDNIGHT_AURORA_TOKENS } from "@/components/transaction-theme";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Checkbox } from "@/components/ui/checkbox";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Divider } from "@/components/ui/divider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingState } from "@/components/ui/loading-spinner";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SelectableCard } from "@/components/ui/selectable-card";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCompactCurrency, formatCurrency, formatPercentage } from "@/lib/format-currency";
import {
  ArrowUpRight,
  Bell,
  Check,
  CreditCard,
  Download,
  Inbox,
  Landmark,
  MoreHorizontal,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

const STRUCTURE_SWATCHES = [
  { name: "Background", token: "--background", hex: MIDNIGHT_AURORA_TOKENS.structure.background },
  { name: "Surface", token: "--surface", hex: MIDNIGHT_AURORA_TOKENS.structure.surface },
  { name: "Surface Elevated", token: "--surface-elevated", hex: MIDNIGHT_AURORA_TOKENS.structure.surfaceElevated },
  { name: "Surface Interactive", token: "--surface-interactive", hex: MIDNIGHT_AURORA_TOKENS.structure.surfaceInteractive },
  { name: "Border", token: "--border", hex: MIDNIGHT_AURORA_TOKENS.structure.border },
  { name: "Text Primary", token: "--text-primary", hex: MIDNIGHT_AURORA_TOKENS.structure.textPrimary },
  { name: "Text Secondary", token: "--text-secondary", hex: MIDNIGHT_AURORA_TOKENS.structure.textSecondary },
  { name: "Text Muted", token: "--text-muted", hex: MIDNIGHT_AURORA_TOKENS.structure.textMuted },
] as const;

const IDENTITY_SWATCHES = [
  { name: "Lavender", token: "--aurora-lavender", hex: MIDNIGHT_AURORA_TOKENS.identity.lavender },
  { name: "Periwinkle", token: "--aurora-periwinkle", hex: MIDNIGHT_AURORA_TOKENS.identity.periwinkle },
  { name: "Mint", token: "--aurora-mint", hex: MIDNIGHT_AURORA_TOKENS.identity.mint },
] as const;

const SEMANTIC_SWATCHES = [
  { name: "Positive / Income", token: "--income", hex: MIDNIGHT_AURORA_TOKENS.semantic.income },
  { name: "Negative / Expense", token: "--expense", hex: MIDNIGHT_AURORA_TOKENS.semantic.expense },
  { name: "Warning", token: "--warning", hex: MIDNIGHT_AURORA_TOKENS.semantic.warning },
  { name: "Information", token: "--info", hex: MIDNIGHT_AURORA_TOKENS.semantic.info },
] as const;

const CASHFLOW_DATA = [
  { month: "Jul", income: 14200, expense: 8900 },
  { month: "Ago", income: 15100, expense: 9400 },
  { month: "Set", income: 14800, expense: 8650 },
  { month: "Out", income: 16200, expense: 10120 },
  { month: "Nov", income: 15900, expense: 9320 },
  { month: "Dez", income: 18450, expense: 9840 },
];

const CATEGORY_DATA = [
  { category: "Moradia", value: 3450 },
  { category: "Mercado", value: 2180 },
  { category: "Transporte", value: 1120 },
  { category: "Saúde", value: 890 },
  { category: "Lazer", value: 740 },
];

const cashflowConfig: ChartConfig = {
  income: {
    label: "Receitas",
    color: CHART_SEMANTIC_COLORS.income,
  },
  expense: {
    label: "Despesas",
    color: CHART_SEMANTIC_COLORS.expense,
  },
};

const categoryConfig: ChartConfig = {
  value: {
    label: "Total Gasto",
    color: CHART_SERIES_COLORS[0],
  },
};

export function DesignSystemShowcase() {
  const [selectedSurface, setSelectedSurface] = React.useState<"card" | "wallet">("card");
  const [selectedCardMethod, setSelectedCardMethod] = React.useState<"account" | "credit">("credit");
  const [currencyValue, setCurrencyValue] = React.useState<number>(2450.75);
  const [dateValue, setDateValue] = React.useState<string>("2026-12-15");
  const [selectValue, setSelectValue] = React.useState<string>("nubank");
  const [checkboxChecked, setCheckboxChecked] = React.useState<boolean>(true);
  const [switchEnabled, setSwitchEnabled] = React.useState<boolean>(true);
  const [radioValue, setRadioValue] = React.useState<string>("mensal");
  const [activeTab, setActiveTab] = React.useState<string>("resumo");

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <AmbientLiquidBackground />

      <div className="relative z-10 mx-auto max-w-7xl space-y-12 px-6 py-10">
        {/* Hero */}
        <header id="tokens-surfaces-typography" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <Badge variant="lavender">
                  <Sparkles className="size-3" />
                  Midnight Aurora
                </Badge>
                <Badge variant="glass">Liquid Glass Design System</Badge>
              </div>
              <h1 className="text-display-kpi text-foreground">
                Fundação Visual Midnight Aurora
              </h1>
              <p className="text-subtitle max-w-2xl">
                Sistema unificado Dark Premium com transparência discreta em camadas, tipografia financeira tabular e
                contraste rigoroso inspirado em visionOS, Linear, Revolut e Raycast.
              </p>
            </div>

            <div className="surface-glass relative flex items-center gap-4 rounded-2xl px-5 py-3.5 overflow-hidden">
              <div className="glass-rim-top" aria-hidden="true" />
              <div>
                <p className="text-helper text-text-secondary">Patrimônio Consolidado</p>
                <p className="text-metric text-foreground">{formatCurrency(148920.45)}</p>
              </div>
              <Badge variant="success">{formatPercentage(12.4)}</Badge>
            </div>
          </div>
        </header>

        {/* 1. Paleta & Tokens */}
        <section className="space-y-6">
          <div className="space-y-1">
            <h2 className="text-page-title text-foreground">1. Paleta de Cores & Tokens</h2>
            <p className="text-subtitle">
              Tokens centralizados em <code className="font-mono text-xs text-primary">globals.css</code> e{" "}
              <code className="font-mono text-xs text-primary">transaction-theme.ts</code>. Zero hexes espalhados.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card variant="glass" className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Estrutura</CardTitle>
                <CardDescription>Hierarquia de fundos, bordas e tipografia de alto contraste.</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {STRUCTURE_SWATCHES.map((swatch) => (
                  <div
                    key={swatch.token}
                    className="surface-base flex flex-col gap-2 rounded-xl p-2.5"
                  >
                    <div
                      className="h-10 w-full rounded-lg border border-glass-border-elevated"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-foreground truncate">{swatch.name}</p>
                      <p className="font-mono text-xs text-text-secondary">{swatch.hex}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card variant="glass">
                <CardHeader>
                  <CardTitle>Identidade</CardTitle>
                  <CardDescription>Acentos frios de baixa saturação neon.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-3 gap-2.5">
                  {IDENTITY_SWATCHES.map((swatch) => (
                    <div key={swatch.token} className="surface-base flex flex-col gap-2 rounded-xl p-2.5">
                      <div className="h-9 w-full rounded-lg" style={{ backgroundColor: swatch.hex }} />
                      <p className="text-xs font-semibold text-foreground">{swatch.name}</p>
                      <p className="font-mono text-xs text-text-secondary">{swatch.hex}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card variant="glass">
                <CardHeader>
                  <CardTitle>Semântica Financeira</CardTitle>
                  <CardDescription>Distinção imediata de fluxos e alertas.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2.5">
                  {SEMANTIC_SWATCHES.map((swatch) => (
                    <div key={swatch.token} className="surface-base flex items-center gap-2.5 rounded-xl p-2.5">
                      <span className="size-6 shrink-0 rounded-lg" style={{ backgroundColor: swatch.hex }} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">{swatch.name}</p>
                        <p className="font-mono text-xs text-text-secondary">{swatch.hex}</p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* 2. Liquid Glass (4 Níveis) & Tipografia */}
        <section className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="space-y-1">
              <h2 className="text-page-title text-foreground">2. Arquitetura Liquid Glass (4 Níveis)</h2>
              <p className="text-subtitle">
                Profundidade gradual por função, com chanfro especular de 1px e fallback automático para navegadores sem
                <code className="font-mono text-xs text-primary"> backdrop-filter</code>.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <GlassCard level="base" className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-section-title">1. Base</span>
                  <Badge variant="outline">Sólido</Badge>
                </div>
                <p className="text-subtitle">
                  Fundo sólido <code className="font-mono text-xs">#11131A</code> sem blur para linhas de tabela e listas
                  extensas com FPS máximo.
                </p>
              </GlassCard>

              <GlassCard level="glass" className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-section-title">2. Glass</span>
                  <Badge variant="glass">Blur 12px</Badge>
                </div>
                <p className="text-subtitle">
                  Transparência discreta (<code className="font-mono text-xs">72%</code>) com brilho interno superior para
                  cards de resumo e widgets.
                </p>
              </GlassCard>

              <GlassCard level="elevated" className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-section-title">3. Elevated Glass</span>
                  <Badge variant="lavender">Blur 18px</Badge>
                </div>
                <p className="text-subtitle">
                  Maior profundidade (<code className="font-mono text-xs">82%</code>) reservada a modais, drawers,
                  dropdowns, popovers e tooltips.
                </p>
              </GlassCard>

              <GlassCard
                level="interactive"
                selected={selectedSurface === "card"}
                onClick={() => setSelectedSurface((prev) => (prev === "card" ? "wallet" : "card"))}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedSurface((prev) => (prev === "card" ? "wallet" : "card"));
                  }
                }}
                className="space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-section-title">4. Interactive Glass</span>
                  <Badge variant={selectedSurface === "card" ? "lavender" : "outline"}>
                    {selectedSurface === "card" ? "Selected" : "Default"}
                  </Badge>
                </div>
                <p className="text-subtitle">
                  Clique para alternar o estado selecionado com borda lavanda e aura discreta.
                </p>
              </GlassCard>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-1">
              <h2 className="text-page-title text-foreground">3. Escala Tipográfica Tabular</h2>
              <p className="text-subtitle">Alinhamento numérico preciso com tamanho mínimo legível de 12px.</p>
            </div>

            <Card variant="glass">
              <CardContent className="space-y-4 pt-2">
                <div className="flex items-baseline justify-between border-b border-border/60 pb-3">
                  <div>
                    <p className="text-helper">Display KPI (.text-display-kpi)</p>
                    <p className="text-display-kpi text-foreground">{formatCurrency(148920.45)}</p>
                  </div>
                  <Badge variant="mint">Tabular</Badge>
                </div>

                <div className="grid grid-cols-2 gap-4 border-b border-border/60 pb-3">
                  <div>
                    <p className="text-helper">Receita (.text-metric)</p>
                    <p className="text-metric text-income">{formatCurrency(18450.0, { showSign: true })}</p>
                  </div>
                  <div>
                    <p className="text-helper">Despesa (.text-metric)</p>
                    <p className="text-metric text-expense">{formatCurrency(-6320.8)}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-page-title text-foreground">Título de Página (.text-page-title)</p>
                  <p className="text-section-title text-foreground">Título de Seção (.text-section-title)</p>
                  <p className="text-subtitle">Subtítulo e corpo de apoio (.text-subtitle)</p>
                  <p className="text-field-label">Rótulo de Campo (.text-field-label)</p>
                  <p className="text-helper">Informação auxiliar e timestamp (.text-helper • 12px mínimo)</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <Divider variant="glass" label="Componentes-Base & Estados Padronizados" />

        {/* 4. Botões, IconButtons, Badges & Tabs */}
        <section id="components-forms-states" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            <Card variant="glass" className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Button & IconButton</CardTitle>
                <CardDescription>
                  Estados padronizados: default, hover, active, focus, disabled, loading e selected.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button variant="default">
                    <Plus />
                    Primário
                  </Button>
                  <Button variant="glass">Glass</Button>
                  <Button variant="secondary">Secundário</Button>
                  <Button variant="outline">Outline</Button>
                  <Button variant="ghost">Ghost</Button>
                  <Button variant="success">Receita</Button>
                  <Button variant="destructive">Excluir</Button>
                  <Button variant="link">Link</Button>
                </div>

                <Divider variant="subtle" />

                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="default" isLoading>
                    Salvando...
                  </Button>
                  <Button variant="glass" selected>
                    <Check />
                    Selecionado
                  </Button>
                  <Button variant="outline" disabled>
                    Desabilitado
                  </Button>

                  <Divider orientation="vertical" className="h-6" />

                  <IconButton aria-label="Filtrar" tooltip="Filtrar transações" variant="glass">
                    <SlidersHorizontal />
                  </IconButton>
                  <IconButton aria-label="Notificações" tooltip="Notificações ativas" variant="secondary" selected>
                    <Bell />
                  </IconButton>
                  <IconButton aria-label="Exportar" tooltip="Baixar CSV" variant="outline">
                    <Download />
                  </IconButton>
                  <IconButton aria-label="Carregando" variant="glass" isLoading>
                    <Search />
                  </IconButton>
                  <IconButton aria-label="Remover" tooltip="Excluir item" variant="destructive">
                    <Trash2 />
                  </IconButton>
                </div>
              </CardContent>
            </Card>

            <Card variant="glass" className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Badges Semânticos</CardTitle>
                <CardDescription>Rótulos financeiros e indicadores de status sem vazamento neon.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="default">Primário</Badge>
                  <Badge variant="lavender">Lavender</Badge>
                  <Badge variant="mint">Mint</Badge>
                  <Badge variant="glass">Liquid Glass</Badge>
                  <Badge variant="secondary">Secondary</Badge>
                  <Badge variant="outline">Outline</Badge>
                </div>
                <Divider variant="subtle" />
                <div className="flex flex-wrap gap-2">
                  <Badge variant="success">
                    <TrendingUp />
                    Recebido
                  </Badge>
                  <Badge variant="expense">Despesa Vencida</Badge>
                  <Badge variant="warning">Pendente</Badge>
                  <Badge variant="info">Transferência</Badge>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Form Controls & States */}
          <Card variant="glass">
            <CardHeader>
              <CardTitle>Controles de Formulário & Estados (Error / Success / Disabled / Selected)</CardTitle>
              <CardDescription>
                Alturas (40px padrão), raios (12px) e anéis de foco unificados entre Input, CurrencyInput, DatePicker e
                Select.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6 md:grid-cols-3">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ds-input-default">Descrição (Default)</Label>
                  <Input id="ds-input-default" placeholder="Ex: Supermercado semanal" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ds-input-error" className="text-expense">
                    Campo com Erro (Error)
                  </Label>
                  <Input id="ds-input-error" state="error" defaultValue="Valor inválido" aria-invalid />
                  <p className="text-xs text-expense">Informe um valor maior que zero.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ds-input-success" className="text-income">
                    Campo Validado (Success)
                  </Label>
                  <Input id="ds-input-success" state="success" defaultValue="Salário Mensal" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ds-input-disabled">Desabilitado (Disabled)</Label>
                  <Input id="ds-input-disabled" disabled defaultValue="Bloqueado para edição" />
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ds-currency">Valor Monetário (CurrencyInput)</Label>
                  <CurrencyInput
                    id="ds-currency"
                    name="demoAmount"
                    value={currencyValue}
                    onValueChange={setCurrencyValue}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ds-date">Data de Vencimento (DatePicker)</Label>
                  <DatePicker id="ds-date" value={dateValue} onChange={setDateValue} />
                </div>
                <div className="space-y-1.5">
                  <Label>Conta / Instituição (Select)</Label>
                  <Select value={selectValue} onValueChange={setSelectValue}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Selecione uma conta" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="nubank">NuConta Principal</SelectItem>
                      <SelectItem value="inter">Banco Inter Reserva</SelectItem>
                      <SelectItem value="wallet">Carteira Pessoal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ds-notes">Observações (Textarea)</Label>
                  <Textarea id="ds-notes" placeholder="Notas opcionais sobre o lançamento..." className="min-h-16" />
                </div>
              </div>

              <div className="space-y-5">
                <div className="space-y-2.5">
                  <Label>Checkbox & Switch</Label>
                  <div className="surface-base space-y-3 rounded-xl p-3.5">
                    <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                      <Checkbox
                        checked={checkboxChecked}
                        onCheckedChange={(checked) => setCheckboxChecked(checked === true)}
                      />
                      <span>Conciliado no extrato bancário</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-sm cursor-not-allowed opacity-60">
                      <Checkbox disabled checked />
                      <span>Checkbox desabilitado</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-sm text-expense cursor-pointer">
                      <Checkbox aria-invalid />
                      <span>Confirmação obrigatória (Erro)</span>
                    </label>
                    <Divider variant="subtle" />
                    <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
                      <span>Considerar no fluxo projetado</span>
                      <Switch checked={switchEnabled} onCheckedChange={setSwitchEnabled} />
                    </label>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <Label>RadioGroup & SelectableCard</Label>
                  <RadioGroup value={radioValue} onValueChange={setRadioValue} className="flex gap-4">
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <RadioGroupItem value="mensal" />
                      <span>Mensal</span>
                    </label>
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <RadioGroupItem value="parcelado" />
                      <span>Parcelado</span>
                    </label>
                  </RadioGroup>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <SelectableCard
                      icon={<Landmark className="size-4" />}
                      title="Conta"
                      subtitle="À vista"
                      selected={selectedCardMethod === "account"}
                      onClick={() => setSelectedCardMethod("account")}
                    />
                    <SelectableCard
                      icon={<CreditCard className="size-4" />}
                      title="Crédito"
                      subtitle="Na fatura"
                      selected={selectedCardMethod === "credit"}
                      onClick={() => setSelectedCardMethod("credit")}
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* 5. Navegação, Tabs & Overlays (Modal, AlertDialog, Drawer, Dropdown, Tooltip, Toast) */}
        <section id="overlays-navigation" className="grid gap-6 lg:grid-cols-12">
          <Card variant="glass" className="lg:col-span-6">
            <CardHeader>
              <CardTitle>Tabs & Navegação Segmentada</CardTitle>
              <CardDescription>Variantes default, glass, pills e line com contraste consistente.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList variant="glass" className="w-full">
                  <TabsTrigger value="resumo">Resumo</TabsTrigger>
                  <TabsTrigger value="faturas">Faturas</TabsTrigger>
                  <TabsTrigger value="projecao">Projeção</TabsTrigger>
                </TabsList>
                <TabsContent value="resumo" className="surface-base rounded-xl p-3.5 text-text-secondary">
                  Saldo operacional em tempo real com reservas protegidas.
                </TabsContent>
                <TabsContent value="faturas" className="surface-base rounded-xl p-3.5 text-text-secondary">
                  Fechamento automático conforme dia de corte configurado.
                </TabsContent>
                <TabsContent value="projecao" className="surface-base rounded-xl p-3.5 text-text-secondary">
                  Simulação de fluxo diário incluindo lançamentos recorrentes.
                </TabsContent>
              </Tabs>

              <Tabs defaultValue="todas">
                <TabsList variant="pills">
                  <TabsTrigger value="todas">Todas</TabsTrigger>
                  <TabsTrigger value="receitas">Receitas</TabsTrigger>
                  <TabsTrigger value="despesas">Despesas</TabsTrigger>
                </TabsList>
              </Tabs>

              <Tabs defaultValue="geral">
                <TabsList variant="line" className="w-full justify-start">
                  <TabsTrigger value="geral">Visão Geral</TabsTrigger>
                  <TabsTrigger value="categorias">Categorias</TabsTrigger>
                  <TabsTrigger value="auditoria">Auditoria</TabsTrigger>
                </TabsList>
              </Tabs>
            </CardContent>
          </Card>

          <Card variant="glass" className="lg:col-span-6">
            <CardHeader>
              <CardTitle>Overlays: Modal, Drawer, Dropdown, Tooltip & Toast</CardTitle>
              <CardDescription>
                Superfícies Elevated Glass com backdrop sutil e rodapés perfeitamente alinhados.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              {/* Modal (Dialog) */}
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="default" data-testid="open-dialog-btn">
                    Abrir Modal (Dialog)
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Confirmar Transferência Interna</DialogTitle>
                    <DialogDescription>
                      Movimentação instantânea entre contas sem impacto no orçamento mensal.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-1">
                    <GlassCard level="base" padding="sm" className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 items-center justify-center rounded-xl bg-info-soft text-info">
                          <Wallet className="size-4" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">NuConta → Reserva Emergência</p>
                          <p className="text-xs text-text-secondary">Competência 12/2026</p>
                        </div>
                      </div>
                      <span className="text-metric-sm text-info">{formatCurrency(1500)}</span>
                    </GlassCard>
                    <div className="space-y-1.5">
                      <Label htmlFor="modal-obs">Observação</Label>
                      <Input id="modal-obs" defaultValue="Aporte mensal planejado" />
                    </div>
                  </div>
                  <DialogFooter showCloseButton>
                    <Button variant="default">Confirmar Transferência</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {/* Drawer (Sheet) */}
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="glass" data-testid="open-drawer-btn">
                    Abrir Drawer (Sheet)
                  </Button>
                </SheetTrigger>
                <SheetContent side="right">
                  <SheetHeader>
                    <SheetTitle>Últimos Lançamentos</SheetTitle>
                    <SheetDescription>Resumo rápido em Elevated Glass lateral.</SheetDescription>
                  </SheetHeader>
                  <div className="flex-1 space-y-2.5 overflow-y-auto px-4 sm:px-5">
                    {[
                      { label: "Supermercado Aurora", cat: "Mercado", value: -428.9 },
                      { label: "Pagamento Salário", cat: "Renda Fixa", value: 9450.0 },
                      { label: "Assinatura Cloud", cat: "Serviços", value: -89.9 },
                    ].map((tx) => (
                      <div
                        key={tx.label}
                        className="surface-base flex items-center justify-between rounded-xl px-3.5 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-medium text-foreground">{tx.label}</p>
                          <p className="text-xs text-text-secondary">{tx.cat}</p>
                        </div>
                        <span
                          className={
                            tx.value >= 0
                              ? "tabular-financial text-sm font-semibold text-income"
                              : "tabular-financial text-sm font-semibold text-expense"
                          }
                        >
                          {formatCurrency(tx.value, { showSign: tx.value > 0 })}
                        </span>
                      </div>
                    ))}
                  </div>
                  <SheetFooter>
                    <SheetClose asChild>
                      <Button variant="outline" className="w-full">
                        Fechar Painel
                      </Button>
                    </SheetClose>
                  </SheetFooter>
                </SheetContent>
              </Sheet>

              {/* AlertDialog */}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive">Abrir AlertDialog</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Excluir Lançamento Recorrente?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta ação removerá apenas a parcela selecionada ou todas as competências futuras vinculadas.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction variant="destructive">Excluir Lançamento</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              {/* DropdownMenu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" data-testid="open-dropdown-btn">
                    <MoreHorizontal />
                    DropdownMenu
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuLabel>Ações da Conta</DropdownMenuLabel>
                  <DropdownMenuItem>
                    <ArrowUpRight />
                    Ver Extrato
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <ShieldCheck />
                    Conciliar Saldo
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive">
                    <Trash2 />
                    Arquivar Conta
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Tooltip */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline">Tooltip (Hover/Focus)</Button>
                </TooltipTrigger>
                <TooltipContent>
                  Ciclo financeiro calculado do dia 26 ao dia 25.
                </TooltipContent>
              </Tooltip>

              {/* Sonner Toast */}
              <Button
                variant="glass"
                onClick={() =>
                  toast.success("Transação registrada com sucesso", {
                    description: "Saldo atualizado no ciclo 12/2026.",
                  })
                }
              >
                Disparar Toast
              </Button>
            </CardContent>
            <CardFooter className="justify-between text-xs text-text-secondary">
              <span>Overlay com blur discreto (backdrop-blur-sm) + painel Elevated Glass</span>
              <span className="font-mono text-primary">z-50</span>
            </CardFooter>
          </Card>
        </section>

        {/* 6. Gráficos & Estados de Feedback (Skeleton, Progress, Divider, EmptyState, LoadingState) */}
        <section id="charts-and-feedback" className="space-y-6">
          <div className="space-y-1">
            <h2 className="text-page-title text-foreground">4. Gráficos & Estados de Feedback</h2>
            <p className="text-subtitle">
              Tokens dedicados para séries, grid, eixos, gradientes suaves, tooltips em vidro e estados vazios.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card variant="glass" className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Fluxo Receitas × Despesas (AreaChart)</CardTitle>
                <CardDescription>
                  Separação semântica rígida: Receitas (#48C99A) e Despesas (#F07885).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer config={cashflowConfig} className="h-[240px] w-full aspect-auto">
                  <AreaChart data={CASHFLOW_DATA} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                    <defs>
                      <linearGradient id={CHART_GRADIENTS.income.id} x1="0" y1="0" x2="0" y2="1">
                        {CHART_GRADIENTS.income.stops.map((stop) => (
                          <stop
                            key={stop.offset}
                            offset={stop.offset}
                            stopColor={stop.stopColor}
                            stopOpacity={stop.stopOpacity}
                          />
                        ))}
                      </linearGradient>
                      <linearGradient id={CHART_GRADIENTS.expense.id} x1="0" y1="0" x2="0" y2="1">
                        {CHART_GRADIENTS.expense.stops.map((stop) => (
                          <stop
                            key={stop.offset}
                            offset={stop.offset}
                            stopColor={stop.stopColor}
                            stopOpacity={stop.stopOpacity}
                          />
                        ))}
                      </linearGradient>
                    </defs>
                    <CartesianGrid {...CHART_GRID_PROPS} />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} tick={CHART_AXIS_TICK_STYLE} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={68}
                      tick={CHART_AXIS_TICK_STYLE}
                      tickFormatter={(v: number) => formatCompactCurrency(v)}
                    />
                    <ChartTooltip cursor={CHART_TOOLTIP_CURSOR} content={<ChartTooltipContent />} />
                    <Area
                      type="monotone"
                      dataKey="income"
                      stroke={CHART_SEMANTIC_COLORS.income}
                      strokeWidth={2}
                      fill={`url(#${CHART_GRADIENTS.income.id})`}
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="expense"
                      stroke={CHART_SEMANTIC_COLORS.expense}
                      strokeWidth={2}
                      fill={`url(#${CHART_GRADIENTS.expense.id})`}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card variant="glass" className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Distribuição por Categoria (BarChart)</CardTitle>
                <CardDescription>Série harmônica (--chart-1 a --chart-5).</CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer config={categoryConfig} className="h-[240px] w-full aspect-auto">
                  <BarChart data={CATEGORY_DATA} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                    <CartesianGrid {...CHART_GRID_PROPS} />
                    <XAxis dataKey="category" tickLine={false} axisLine={false} tick={CHART_AXIS_TICK_STYLE} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={68}
                      tick={CHART_AXIS_TICK_STYLE}
                      tickFormatter={(v: number) => formatCompactCurrency(v)}
                    />
                    <ChartTooltip cursor={CHART_BAR_CURSOR} content={<ChartTooltipContent hideLabel />} />
                    <Bar dataKey="value" radius={[8, 8, 0, 0]} isAnimationActive={false}>
                      {CATEGORY_DATA.map((entry, idx) => (
                        <Cell key={entry.category} fill={CHART_SERIES_COLORS[idx % CHART_SERIES_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Progress & Skeleton */}
            <Card variant="glass">
              <CardHeader>
                <CardTitle>Progress & Skeleton</CardTitle>
                <CardDescription>Indicadores semânticos e placeholders de carregamento.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-text-secondary">Meta Reserva (Income)</span>
                    <span className="tabular-financial text-income font-medium">78%</span>
                  </div>
                  <Progress value={78} variant="income" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-text-secondary">Limite Cartão (Warning)</span>
                    <span className="tabular-financial text-warning font-medium">84%</span>
                  </div>
                  <Progress value={84} variant="warning" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-text-secondary">Orçamento Estourado (Expense)</span>
                    <span className="tabular-financial text-expense font-medium">96%</span>
                  </div>
                  <Progress value={96} variant="expense" />
                </div>

                <Divider variant="subtle" />

                <div className="flex items-center gap-3">
                  <Skeleton variant="circle" className="size-10 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton variant="text" className="w-3/4" />
                    <Skeleton variant="text" className="w-1/2" />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* EmptyState + ChartEmptyState */}
            <div className="space-y-4">
              <EmptyState
                icon={<Inbox className="size-5 text-primary" />}
                title="Nenhuma transação filtrada"
                description="Ajuste o período ou registre um novo lançamento."
                action={
                  <Button size="sm" variant="glass">
                    Limpar Filtros
                  </Button>
                }
              />
              <ChartEmptyState className="min-h-[140px]" />
            </div>

            {/* LoadingState */}
            <div className="space-y-4">
              <LoadingState
                variant="card"
                label="Sincronizando Open Finance"
                description="Atualizando saldos e faturas recentes"
              />
              <Card variant="base" className="p-4">
                <div className="flex items-center justify-between">
                  <LoadingState variant="inline" label="Calculando projeção..." />
                  <Badge variant="info">Em andamento</Badge>
                </div>
              </Card>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
