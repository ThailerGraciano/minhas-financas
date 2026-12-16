export type PreviewModuleId =
  | "dashboard"
  | "transactions"
  | "accounts"
  | "credit-cards"
  | "credit-card-detail"
  | "credit-card-reconcile"
  | "budgets"
  | "planning"
  | "power-grid"
  | "loans"
  | "market"
  | "categories"
  | "import"
  | "assistant"
  | "settings"
  | "widget";

export type PreviewWaveGroup = "wave-1" | "finance" | "planning" | "tools";

export interface PreviewModuleMeta {
  id: PreviewModuleId;
  title: string;
  subtitle: string;
  realRoute: string;
  wave: PreviewWaveGroup;
  usesMainShell: boolean;
  notes: string;
}

export const PREVIEW_MODULES: readonly PreviewModuleMeta[] = [
  {
    id: "dashboard",
    title: "Dashboard",
    subtitle: "KPIs, Inteligência de Consumo, Gráficos e Grid Drag-and-Drop",
    realRoute: "/",
    wave: "wave-1",
    usesMainShell: true,
    notes: "17+ widgets reais alimentados com PREVIEW_DASHBOARD_DATA",
  },
  {
    id: "transactions",
    title: "Transações",
    subtitle: "Extrato, Resumo, Modais Nova/Editar/Detalhes e Drawer Recentes",
    realRoute: "/transactions",
    wave: "wave-1",
    usesMainShell: true,
    notes: "Inclui gatilhos rápidos de preview para modais e sheet",
  },
  {
    id: "accounts",
    title: "Contas",
    subtitle: "Saldo consolidado, filtros, metas e integração Open Finance",
    realRoute: "/accounts",
    wave: "finance",
    usesMainShell: true,
    notes: "Pronto para revisão visual com PREVIEW_ACCOUNTS_LIST",
  },
  {
    id: "credit-cards",
    title: "Cartões de Crédito",
    subtitle: "Limites, uso de fatura, resumo global e distribuição por categoria",
    realRoute: "/credit-cards",
    wave: "finance",
    usesMainShell: true,
    notes: "Usa PREVIEW_CREDIT_CARDS_WITH_SUMMARY e badges Open Finance",
  },
  {
    id: "credit-card-detail",
    title: "Fatura do Cartão",
    subtitle: "Detalhamento da fatura, pagamentos, ajuste e lista de lançamentos",
    realRoute: "/credit-cards/1",
    wave: "finance",
    usesMainShell: true,
    notes: "Cartão Nubank Ultravioleta com PREVIEW_INVOICE_SUMMARY",
  },
  {
    id: "credit-card-reconcile",
    title: "Conciliação de Fatura (IA)",
    subtitle: "Upload CSV/PDF, conferência em lote e conciliação inteligente",
    realRoute: "/credit-cards/1/reconcile",
    wave: "finance",
    usesMainShell: true,
    notes: "InvoiceReconciliationView com categorias de despesa",
  },
  {
    id: "budgets",
    title: "Orçamentos",
    subtitle: "Orçamento Base Zero, pilares 50/30/20 e planejador visual",
    realRoute: "/budgets",
    wave: "finance",
    usesMainShell: true,
    notes: "BudgetsClientPage com fontes de renda e hierarquia de limites",
  },
  {
    id: "planning",
    title: "Planejamento",
    subtitle: "Curva de saldo projetado, previsão dia a dia e alocador",
    realRoute: "/planning",
    wave: "planning",
    usesMainShell: true,
    notes: "Inclui itens vencidos, próximos lançamentos e BalanceAllocator",
  },
  {
    id: "power-grid",
    title: "Power Grid",
    subtitle: "Matriz editável estilo planilha com barra fixa de salvamento",
    realRoute: "/power-grid",
    wave: "planning",
    usesMainShell: true,
    notes: "Alternância entre estado inicial real e grade populada com fixtures",
  },
  {
    id: "loans",
    title: "Empréstimos",
    subtitle: "Dívida externa, empréstimos pessoais, contas de origem e amortização",
    realRoute: "/loans",
    wave: "planning",
    usesMainShell: true,
    notes: "LoansClientPage com gráfico de área e diálogos de detalhes/exclusão",
  },
  {
    id: "market",
    title: "Mercado Inteligente",
    subtitle: "Análise de compras, histórico de cupons, itens e scanner IA",
    realRoute: "/market",
    wave: "tools",
    usesMainShell: true,
    notes: "Pronto para revisão visual com PREVIEW_MARKET_DATA",
  },
  {
    id: "categories",
    title: "Categorias",
    subtitle: "Árvore de despesas e receitas, ícones, previsão e natureza padrão",
    realRoute: "/categories",
    wave: "tools",
    usesMainShell: true,
    notes: "CategoryTree e AddCategoryDialog com catálogo completo",
  },
  {
    id: "import",
    title: "Open Finance",
    subtitle: "Fila de aprovação, conexões Pluggy, importados e diagnóstico",
    realRoute: "/import",
    wave: "tools",
    usesMainShell: true,
    notes: "OpenFinanceHub com fila de revisão e alertas de duplicidade",
  },
  {
    id: "assistant",
    title: "Assistente AI",
    subtitle: "Histórico de conversas e chat financeiro com Gemini",
    realRoute: "/assistant",
    wave: "tools",
    usesMainShell: true,
    notes: "Suporta popular/limpar conversas de exemplo no preview",
  },
  {
    id: "settings",
    title: "Configurações",
    subtitle: "Dia de fechamento da competência, dados técnicos e backup SQL",
    realRoute: "/settings",
    wave: "tools",
    usesMainShell: true,
    notes: "Tabs Geral e Dados Técnicos & Backup com PREVIEW_TECHNICAL_OVERVIEW",
  },
  {
    id: "widget",
    title: "Widget Android",
    subtitle: "Painel compacto PWA e atalhos rápidos para tela inicial",
    realRoute: "/widget",
    wave: "tools",
    usesMainShell: false,
    notes: "Renderização standalone idêntica à rota pública /widget",
  },
] as const;

export const PREVIEW_WAVE_LABELS: Record<PreviewWaveGroup, { title: string; description: string }> = {
  "wave-1": {
    title: "Onda 1 — Shell, Dashboard & Transações",
    description: "Núcleo principal de navegação, visão executiva e fluxos de lançamento.",
  },
  finance: {
    title: "Onda 2 — Financeiro & Orçamentos",
    description: "Gestão de contas, cartões de crédito, faturas, conciliação e orçamento base zero.",
  },
  planning: {
    title: "Onda 2 — Planejamento, Grade & Dívidas",
    description: "Fluxo de caixa projetado, edição em lote Power Grid e amortização de empréstimos.",
  },
  tools: {
    title: "Onda 2 — Ferramentas, IA & Standalone",
    description: "Mercado inteligente, categorias, Open Finance, assistente, ajustes e widget PWA.",
  },
};

export function isPreviewModuleId(value: string): value is PreviewModuleId {
  return PREVIEW_MODULES.some((mod) => mod.id === value);
}

export function getPreviewModuleMeta(id: PreviewModuleId): PreviewModuleMeta {
  const found = PREVIEW_MODULES.find((mod) => mod.id === id);
  if (!found) {
    throw new Error(`Unknown preview module: ${id}`);
  }
  return found;
}
