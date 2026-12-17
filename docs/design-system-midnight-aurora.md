# Design System Midnight Aurora — Contrato Visual Oficial

> **Status:** Obrigatório para todos os agentes da **Fase 3** e **Fase 4 (QA)**  
> **Tema Ativo:** `midnight_aurora` (configurado em `src/components/transaction-theme.ts` e aplicado via `<html data-theme={ACTIVE_THEME.id}>` em `src/app/layout.tsx`)  
> **Arquivos Fonte de Verdade:**  
> - CSS Tokens & Superfícies: `src/app/globals.css`  
> - Presets & Accents TS: `src/components/transaction-theme.ts`  
> - Tokens de Gráficos: `src/components/charts/chart-theme.ts`  
> - Formatação Financeira: `src/lib/format-currency.ts`

---

## 1. Direção Criativa

O **Midnight Aurora** adota uma estética **Dark Premium + Liquid Glass** equilibrada, substituindo o visual excessivamente neon e roxo saturado por superfícies escuras profundas, vidro discreto com chanfro especular de 1px e acentos frios inspirados em aurora boreal:

- **Apple visionOS:** profundidade espacial em camadas translúcidas e bordas luminosas sutis.
- **Linear:** hierarquia tipográfica precisa, minimalismo funcional e contraste rigoroso.
- **Revolut:** clareza financeira, alinhamento numérico tabular e semântica inequívoca de receita vs despesa.
- **Raycast:** consistência absoluta entre comandos, formulários, dropdowns e overlays.

---

## 2. Paleta de Cores e Tokens Oficiais

**Proibido** espalhar valores hexadecimais (`#...`) ou `rgb(...)` diretamente nos componentes. Consuma sempre as classes utilitárias Tailwind v4 ou CSS Custom Properties listadas abaixo.

### 2.1 Estrutura
| Papel | Hex | CSS Custom Property | Classes Tailwind |
|---|---|---|---|
| **Background** | `#08090D` | `--background` | `bg-background` |
| **Surface (Base)** | `#11131A` | `--surface` / `--card` | `bg-surface`, `bg-card` |
| **Surface Elevated** | `#191C26` | `--surface-elevated` / `--popover` | `bg-surface-elevated`, `bg-popover` |
| **Surface Interactive** | `#202431` | `--surface-interactive` / `--secondary` | `bg-surface-interactive`, `bg-secondary` |
| **Border** | `#292D3A` | `--border` | `border-border` |
| **Text Primary** | `#F1F2F7` | `--text-primary` / `--foreground` | `text-foreground`, `text-text-primary` |
| **Text Secondary** | `#9298AA` | `--text-secondary` / `--muted-foreground` | `text-text-secondary`, `text-muted-foreground` |
| **Text Muted** | `#666D80` | `--text-muted` | `text-text-muted` |

### 2.2 Identidade
| Papel | Hex | CSS Custom Property | Classes Tailwind | Contraste / Uso |
|---|---|---|---|---|
| **Lavender** | `#A78BFA` | `--aurora-lavender` / `--primary` | `text-primary`, `bg-primary`, `text-aurora-lavender` | Ação primária, seleções, foco e destaques de marca (texto sobre `bg-primary` deve usar `text-primary-foreground` `#08090D`). |
| **Periwinkle** | `#8298FF` | `--aurora-periwinkle` / `--ring` / `--info` | `text-aurora-periwinkle`, `ring-ring` | Anéis de foco, transferências, projeções e detalhes informativos. |
| **Mint** | `#75D6C0` | `--aurora-mint` | `text-aurora-mint`, `bg-aurora-mint/15` | Acentos auxiliares suaves, neblina ambiental e badges especiais. |

### 2.3 Semântica Financeira
| Semântica | Hex | Tokens CSS | Classes Tailwind |
|---|---|---|---|
| **Positive / Income** | `#48C99A` | `--income`, `--income-soft`, `--income-border`, `--success` | `text-income`, `bg-income-soft`, `border-income-border`, `bg-income` |
| **Negative / Expense** | `#F07885` | `--expense`, `--expense-soft`, `--expense-border`, `--destructive` | `text-expense`, `bg-expense-soft`, `border-expense-border`, `bg-expense` |
| **Warning** | `#F0B95C` | `--warning`, `--warning-soft`, `--warning-border` | `text-warning`, `bg-warning-soft`, `border-warning-border` |
| **Information / Transfer** | `#8298FF` | `--info`, `--info-soft`, `--info-border`, `--transfer` | `text-info`, `bg-info-soft`, `border-info-border`, `text-transfer` |

---

## 3. Arquitetura Liquid Glass (4 Níveis de Superfície)

O efeito Liquid Glass não deve ser aplicado de forma idêntica em toda a tela. A hierarquia de profundidade depende de **4 níveis distintos**, definidos em `src/app/globals.css`:

### 3.1 Tokens Liquid Glass
- **Opacidades:** `--glass-opacity-base` (`1`), `--glass-opacity-glass` (`0.72`), `--glass-opacity-elevated` (`0.82`), `--glass-opacity-interactive` (`0.84`)
- **Fundos & Fallbacks:** `--glass-bg`, `--glass-bg-fallback`, `--glass-bg-elevated`, `--glass-bg-elevated-fallback`, `--glass-bg-interactive`, `--glass-bg-interactive-hover`
- **Bordas:** `--glass-border` (`rgba(241, 242, 247, 0.09)`), `--glass-border-elevated` (`0.13`), `--glass-border-interactive` (`rgba(167, 139, 250, 0.28)`), `--glass-border-selected` (`0.52`)
- **Blur:** `--glass-blur-none` (`0px`), `--glass-blur-sm` (`12px`), `--glass-blur-md` (`18px`), `--glass-blur-lg` (`24px`)
- **Inner Highlight & Specular Rim:** `--glass-highlight`, `--glass-highlight-strong`, `--glass-rim-gradient`, `.glass-rim-top`
- **Elevação & Sombras:** `--shadow-elevation-1`, `--shadow-elevation-2`, `--shadow-elevation-3`, `--shadow-aurora-glow`

### 3.2 Os 4 Níveis e Onde Usar
| Nível | Classe CSS | Props em `Card` / `GlassCard` | Onde Aplicar | Blur |
|---|---|---|---|---|
| **1. Base** | `.surface-base` | `variant="base"` / `level="base"` | Linhas densas de listagens, tabelas (`Power Grid`, extratos extensos), subpainéis internos e fundos de tabs padrão. | `0px` (sólido `#11131A`, máximo contraste e FPS) |
| **2. Glass** | `.surface-glass` | `variant="glass"` / `level="glass"` | Widgets do Dashboard, cards KPI de resumo, containers principais de página e `EmptyState`. | `12px` via `@supports` |
| **3. Elevated Glass** | `.surface-glass-elevated` | `variant="elevated"` / `level="elevated"` | Modais (`Dialog`, `AlertDialog`), Drawers (`Sheet`), `DropdownMenu`, `Popover`, `SelectContent`, `Tooltip`, `ChartTooltipContent` e `Toaster`. | `18px` via `@supports` |
| **4. Interactive Glass** | `.surface-glass-interactive` | `variant="interactive"` / `level="interactive"` | Cartões clicáveis (`SelectableCard`), seletores de fatura/conta, atalhos rápidos e cards selecionáveis. | `12px` via `@supports` + brilho hover/selected |

### 3.3 Fallbacks e Regra de Performance
- Navegadores sem suporte a `backdrop-filter` recebem automaticamente `--glass-bg-fallback` (`rgba(17, 19, 26, 0.95)`) e `--glass-bg-elevated-fallback` (`rgba(25, 28, 38, 0.97)`).
- Usuários com `@media (prefers-reduced-transparency: reduce)` recebem superfícies opacas sem blur.
- **Regra de FPS:** Nunca adicionar `backdrop-blur-*` inline sobre cada `<tr>` de tabela ou centenas de itens de lista — use `surface-base` em itens repetidos e reserve `surface-glass` / `surface-glass-elevated` para containers e overlays. Nunca usar `transition-all` (usar apenas propriedades explícitas de cor/borda/sombra/transform).
- **Redução de Movimento:** `globals.css` inclui suporte global a `@media (prefers-reduced-motion: reduce)`, neutralizando durações de animação/transição e scroll animado para acessibilidade.
- **Mesclagem de Classes (`cn`):** `@/lib/utils` estende `tailwind-merge` (`extendTailwindMerge`) registrando as 8 classes tipográficas do sistema (`text-display-kpi`, `text-metric`, `text-metric-sm`, `text-page-title`, `text-section-title`, `text-subtitle`, `text-field-label`, `text-helper`) no grupo `font-size`, impedindo colisão com cores semânticas como `text-income` ou `text-expense`.

---

## 4. Background Ambiental

- `AmbientLiquidBackground` (`src/components/ambient-liquid-background.tsx`) e `InteractiveBackground` (`src/components/InteractiveBackground.tsx`) renderizam iluminação ambiente estática com 3 gradientes radiais CSS de baixa opacidade (`--aurora-glow-lavender`, `--aurora-glow-periwinkle`, `--aurora-glow-mint`) sobre `--background` (`#08090D`).
- **Proibido:** `<canvas>` animado, `requestAnimationFrame`, curvas SVG neon de alto contraste ou `feGaussianBlur`.

---

## 5. Tipografia e Valores Financeiros

- **Fontes:** `Inter` (`--font-inter` → `font-sans`) para interface e `JetBrains Mono` (`--font-jetbrains-mono` → `font-mono`) para códigos/hashes/atalhos.
- **Escala Oficial:**
  - `.text-display-kpi`: Saldo total e KPI herói (`clamp(1.75rem, 2.5vw, 2.25rem)`, `font-bold`, tabular).
  - `.text-metric`: Valores principais em cards (`clamp(1.375rem, 1.8vw, 1.625rem)`, `font-bold`, tabular).
  - `.text-metric-sm`: Valores secundários e subtotais (`1.125rem`, `font-semibold`, tabular).
  - `.text-page-title`: Título principal de página (`clamp(1.375rem, 2vw, 1.75rem)`, `font-semibold`).
  - `.text-section-title`: Títulos de card e seção (`1.0625rem`, `font-semibold`).
  - `.text-subtitle`: Descrições e subtítulos (`0.875rem`, `#9298AA`).
  - `.text-field-label`: Rótulos de campos (`0.8125rem`, `font-medium`, `#9298AA`).
  - `.text-helper`: Metadados auxiliares e legendas (`0.75rem` / `12px`, `#666D80`).
- **Regra de Legibilidade:** Não reduzir textos informativos abaixo de `12px` (`text-xs`).
- **Números Tabulares & Formatação:** Todo valor monetário ou percentual **deve** aplicar `.tabular-financial` (`tabular-nums lining-nums`) e utilizar `formatCurrency`, `formatCompactCurrency` ou `formatPercentage` de `src/lib/format-currency.ts` (não criar `new Intl.NumberFormat` inline).

---

## 6. Catálogo de Componentes-Base (`src/components/ui/`)

| Componente | Import | Variantes / Recursos Principais |
|---|---|---|
| **Button** | `@/components/ui/button` | `variant`: `default`, `secondary`, `glass`, `outline`, `ghost`, `destructive`, `success`, `link`; `size`: `xs`, `sm`, `default`, `lg`; `isLoading`, `selected`. |
| **IconButton** | `@/components/ui/icon-button` | Wrapper acessível de `Button` com `aria-label` obrigatório, `tooltip` integrado, `size`: `xs`, `sm`, `default`, `lg`, `selected`, `isLoading`. |
| **Input / Textarea** | `@/components/ui/input`, `textarea` | `inputSize`: `sm`, `default`, `lg`; `state`: `default`, `error`, `success` (ou `aria-invalid`). |
| **CurrencyInput / DatePicker** | `@/components/ui/currency-input`, `date-picker` | Padronizados em `h-10 rounded-xl bg-input border-border tabular-financial`, com `state`: `default`, `error`, `success`. |
| **Select** | `@/components/ui/select` | `SelectTrigger` (`sm` `h-8` / `default` `h-10`), `SelectContent` em Elevated Glass, `SelectItem` com indicador Lavender. |
| **Checkbox / RadioGroup / Switch** | `@/components/ui/checkbox`, `radio-group`, `switch` | Primitivos Radix acessíveis; estados `checked`, `indeterminate`, `focus-visible`, `disabled`, `aria-invalid`. |
| **Badge** | `@/components/ui/badge` | `default`, `secondary`, `destructive`, `expense`, `success`, `warning`, `info`, `lavender`, `mint`, `glass`, `outline`, `ghost`, `link`. |
| **Card** | `@/components/ui/card` | `variant`: `base`, `glass`, `elevated`, `interactive`; `size`: `default`, `sm`; `selected`. Subcomponentes: `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter`. |
| **GlassCard** | `@/components/ui/glass-card` | `level`: `base`, `glass`, `elevated`, `interactive`; `specular`, `selected`, `padding`: `none`, `sm`, `default`, `lg`, `asChild`. |
| **PageHeader** | `@/components/page-header` | Cabeçalho unificado (`title`, `subtitle`, `badge`, `icon`, `leading`, `actions`, `stackAt`: `sm` \| `md` \| `lg`). |
| **SelectableCard** | `@/components/ui/selectable-card` | `role="radio"`, navegação por teclado (`Enter`/`Space`), Interactive Glass e suporte a `activeAccent`. |
| **Modal (`Dialog` / `AlertDialog`)** | `@/components/ui/dialog`, `alert-dialog` | Overlay `bg-background/75 backdrop-blur-sm`, conteúdo Elevated Glass `rounded-3xl`, `DialogFooter`/`AlertDialogFooter` alinhados às bordas. |
| **Drawer (`Sheet`)** | `@/components/ui/sheet` | `side`: `top`, `right`, `bottom`, `left`; Elevated Glass + chanfro especular + `SheetHeader`/`SheetFooter`. |
| **Tabs** | `@/components/ui/tabs` | `TabsList` com `variant`: `default`, `glass`, `pills`, `line`; alto contraste no `TabsTrigger` ativo. |
| **Tooltip** | `@/components/ui/tooltip` | `TooltipProvider` global já montado em `src/app/layout.tsx`; `TooltipContent` em Elevated Glass. |
| **Dropdown / Popover** | `@/components/ui/dropdown-menu`, `popover` | `DropdownMenuContent`, `DropdownMenuSubContent` e `PopoverContent` unificados em Elevated Glass. |
| **Divider** | `@/components/ui/divider` | `orientation`: `horizontal`, `vertical`; `variant`: `default`, `subtle`, `glass`; `label` opcional. |
| **Progress / Skeleton** | `@/components/ui/progress`, `skeleton` | `Progress` (`default`, `income`, `expense`, `warning`, `info`, `indicatorClassName`); `Skeleton` (`default`, `text`, `circle`, `card`). |
| **EmptyState / LoadingState** | `@/components/ui/empty-state`, `loading-spinner` | `EmptyState` (`surface`: `base`/`glass`/`transparent`, `size`); `LoadingState` (`variant`: `inline`/`spinner`/`card`/`fullscreen`). |

### Exemplos de Utilização

```tsx
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatCurrency } from "@/lib/format-currency";

<Card variant="glass">
  <CardHeader>
    <CardTitle>Saldo Consolidado</CardTitle>
    <Badge variant="success">+4,8% no mês</Badge>
  </CardHeader>
  <CardContent className="space-y-3">
    <p className="text-display-kpi text-foreground">{formatCurrency(18450.9)}</p>
    <div className="flex items-center gap-2">
      <Button variant="default">Nova Transação</Button>
      <IconButton aria-label="Filtrar" tooltip="Filtrar período" variant="glass">
        <SlidersHorizontal className="size-4" />
      </IconButton>
    </div>
  </CardContent>
</Card>

<EmptyState
  icon={<Inbox className="size-5 text-text-secondary" />}
  title="Nenhuma fatura neste ciclo"
  description="Quando houver lançamentos no cartão, eles aparecerão aqui."
  action={<Button variant="glass">Adicionar Lançamento</Button>}
/>
```

---

## 7. Estados Padronizados

Todos os componentes interativos implementam de forma consistente os **9 estados** abaixo:

1. **Default:** superfície e borda do nível correspondente (`bg-input border-border`, `surface-glass`).
2. **Hover:** leve elevação de opacidade e borda (`hover:bg-surface-elevated/55`, `hover:border-glass-border-interactive`, `hover:brightness-110` em botões primários).
3. **Active:** feedback tátil discreto (`active:scale-[0.98]` em botões; `active:scale-[0.992]` em Interactive Glass).
4. **Focus (`focus-visible`):** anel Periwinkle de 3px (`ring-3 ring-ring/35 border-ring`).
5. **Disabled:** `opacity-50` + `pointer-events-none` / `cursor-not-allowed`.
6. **Loading:** `isLoading` em `Button`/`IconButton` (`aria-busy`, spinner `Loader2`, desabilitado) ou `LoadingState` / `Skeleton`.
7. **Selected:** `data-selected="true"` ou `data-state="checked"` / `data-active` com borda `--glass-border-selected` e brilho discreto `--shadow-aurora-glow`.
8. **Error:** `state="error"` ou `aria-invalid="true"` com borda e anel `--expense` (`#F07885`).
9. **Success:** `state="success"` com borda e anel `--income` (`#48C99A`).

---

## 8. Contrato de Gráficos (`src/components/charts/chart-theme.ts`)

- Sempre envolver gráficos Recharts com `<ChartContainer config={...}>` de `@/components/ui/chart` e utilizar `<ChartTooltip content={<ChartTooltipContent />} />`.
- **Separação Semântica Obrigatória:**
  - Receitas / Entradas / Saldo Positivo: `CHART_SEMANTIC_COLORS.income` (`#48C99A`) + `CHART_GRADIENTS.income`.
  - Despesas / Saídas / Estouro: `CHART_SEMANTIC_COLORS.expense` (`#F07885`) + `CHART_GRADIENTS.expense`.
  - Transferências / Projeções / Parceladas: `CHART_SEMANTIC_COLORS.transfer` (`#8298FF`) + `CHART_GRADIENTS.periwinkle`.
  - Alertas / Despesas Fixas: `CHART_SEMANTIC_COLORS.warning` (`#F0B95C`).
- **Grid, Eixos e Cursor:** usar `CHART_GRID_PROPS` (`--chart-grid`), `CHART_AXIS_TICK_STYLE` (`--chart-label`, 12px) e `CHART_TOOLTIP_CURSOR` (`--chart-cursor`).
- **Séries Categóricas:** usar `CHART_SERIES_COLORS` (`var(--chart-1)` até `var(--chart-10)`) ou `getChartSeriesColor(index)`.
- **Estado Vazio:** usar `<ChartEmptyState />` quando não houver pontos no intervalo.
- **Performance:** manter `isAnimationActive={false}` em séries dentro de dashboards com múltiplos gráficos.

---

## 9. Regras de Aplicação e Do's & Don'ts (Fase 3)

### Do's (Obrigatório)
- **Usar** `<Card variant="glass" | "base" | "elevated" | "interactive">` ou `<GlassCard>` em vez de recriar `<div>`s manuais com `shadow-[inset_0_1px...]`.
- **Usar** `formatCurrency` / `formatCompactCurrency` de `@/lib/format-currency` e `.tabular-financial` em todos os valores financeiros.
- **Usar** `Dialog`, `AlertDialog`, `Sheet`, `Select`, `Checkbox`, `RadioGroup` e `sonner` (`toast`) em vez de elementos nativos (`<select>`, `<input type="checkbox">`, `alert()`, `confirm()`).
- **Usar** `bg-background`, `bg-surface`, `text-foreground`, `text-text-secondary`, `text-income`, `text-expense`, `text-warning`, `text-info`.

### Don'ts (Proibido)
- **Não** usar hexes hardcoded (`#820AD1`, `#BA42FF`, `#FF6B00`, `#0B0B10`, `#1A1A22`, `#16161E`) ou classes `orange-*`, `green-50`, `red-50`, `bg-black/95`, `text-white` sobre botões primários.
- **Não** aplicar `backdrop-blur-*` em linhas repetidas de listagens/tabelas ou `transition-all` em nenhum componente.
- **Não** colocar `text-black` ou `text-white` arbitrário sobre cores semânticas; respeitar `--primary-foreground` (`#08090D`) e tokens de contraste.
- **Não** duplicar padding de container (`container md:p-8`) dentro de rotas já envolvidas por `src/app/(main)/layout.tsx`.
- **Não** criar um segundo sistema de temas nem modificar Server Actions, schemas Drizzle ou regras de negócio durante o redesign.
