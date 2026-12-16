"use client";

import AssistantPage from "@/app/(main)/assistant/page";
import { CategoryTree } from "@/app/(main)/categories/category-tree";
import { AddCategoryDialog } from "@/app/(main)/categories/client-components";
import { SettingsClient } from "@/app/(main)/settings/settings-client";
import { WidgetClientPage } from "@/app/widget/widget-client-page";
import { PageHeader } from "@/components/page-header";
import type { AssistantConversation } from "@/components/assistant/assistant-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/ui/glass-card";
import { Sparkles, Trash2 } from "lucide-react";
import { Suspense } from "react";
import {
  PREVIEW_CATEGORIES_TREE_EXPENSE,
  PREVIEW_CATEGORIES_TREE_INCOME,
  PREVIEW_CLOSING_DAY,
  PREVIEW_TECHNICAL_OVERVIEW,
  PREVIEW_WIDGET_DATA,
} from "../fixtures";
import { PREVIEW_USER } from "./preview-main-shell";

const ASSISTANT_STORAGE_KEY = `minhas-financas-assistant-conversations-v1:${PREVIEW_USER.id}`;
const ASSISTANT_CHANGE_EVENT = "mf-assistant-conversations-change";

const SAMPLE_ASSISTANT_CONVERSATIONS: AssistantConversation[] = [
  {
    id: "preview-conv-1",
    title: "Resumo da competência Dezembro",
    updatedAt: 1765800000000,
    messages: [
      {
        id: "msg-1",
        role: "user",
        text: "Como está meu fluxo de caixa e gastos de cartão em dezembro?",
        createdAt: 1765800000000,
      },
      {
        id: "msg-2",
        role: "model",
        text: "Em **Dezembro/2026**, suas receitas somam **R$ 15.480,00** e despesas totais **R$ 8.742,50**, mantendo saldo projetado positivo. A fatura do **Nubank Ultravioleta** está em **R$ 4.285,40** (R$ 1.200,00 já pagos e R$ 3.085,40 pendentes).",
        toolsUsed: ["getDashboardSummary", "getCreditCardInvoices"],
        createdAt: 1765800010000,
      },
    ],
  },
  {
    id: "preview-conv-2",
    title: "Previsão de Mercado & Orçamento",
    updatedAt: 1765700000000,
    messages: [
      {
        id: "msg-3",
        role: "user",
        text: "Qual categoria está mais próxima do limite?",
        createdAt: 1765700000000,
      },
      {
        id: "msg-4",
        role: "model",
        text: "A categoria **Transporte** atingiu **131,0%** do limite definido (R$ 1.309,60 de R$ 1.000,00), seguida por **Moradia** com **93,5%**.",
        toolsUsed: ["getBudgetOverview"],
        createdAt: 1765700010000,
      },
    ],
  },
];

export function CategoriesPreview() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Categorias"
        subtitle="Gerencie suas categorias, subcategorias, previsão e natureza padrão de consumo."
        actions={<AddCategoryDialog />}
      />

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <section className="space-y-3.5" aria-labelledby="preview-categories-expense-heading">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="preview-categories-expense-heading"
              className="text-section-title text-foreground flex items-center gap-2"
            >
              <span className="size-2.5 rounded-full bg-expense" aria-hidden="true" />
              Despesas
            </h2>
            <Badge variant="expense" className="tabular-financial">
              {PREVIEW_CATEGORIES_TREE_EXPENSE.length}
            </Badge>
          </div>
          <CategoryTree categories={PREVIEW_CATEGORIES_TREE_EXPENSE} />
        </section>

        <section className="space-y-3.5" aria-labelledby="preview-categories-income-heading">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="preview-categories-income-heading"
              className="text-section-title text-foreground flex items-center gap-2"
            >
              <span className="size-2.5 rounded-full bg-income" aria-hidden="true" />
              Receitas
            </h2>
            <Badge variant="success" className="tabular-financial">
              {PREVIEW_CATEGORIES_TREE_INCOME.length}
            </Badge>
          </div>
          <CategoryTree categories={PREVIEW_CATEGORIES_TREE_INCOME} />
        </section>
      </div>
    </div>
  );
}

export function AssistantPreview() {
  const seedConversations = () => {
    window.localStorage.setItem(ASSISTANT_STORAGE_KEY, JSON.stringify(SAMPLE_ASSISTANT_CONVERSATIONS));
    window.dispatchEvent(new Event(ASSISTANT_CHANGE_EVENT));
  };

  const clearConversations = () => {
    window.localStorage.removeItem(ASSISTANT_STORAGE_KEY);
    window.dispatchEvent(new Event(ASSISTANT_CHANGE_EVENT));
  };

  return (
    <div className="space-y-4">
      <GlassCard level="glass" padding="sm" className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="lavender">Preview Harness</Badge>
          <span className="text-xs text-text-secondary">
            Controle local do histórico do Assistente para validar estado vazio e mensagens
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" size="xs" variant="glass" onClick={seedConversations}>
            <Sparkles className="size-3.5 text-primary" />
            Popular Conversas Exemplo
          </Button>
          <Button type="button" size="xs" variant="outline" onClick={clearConversations}>
            <Trash2 className="size-3.5" />
            Limpar Histórico
          </Button>
        </div>
      </GlassCard>

      <AssistantPage />
    </div>
  );
}

export function SettingsPreview() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Ajustes"
        subtitle="Personalize sua experiência no aplicativo, consulte os dados técnicos e exporte backups locais."
      />

      <SettingsClient
        initialClosingDay={PREVIEW_CLOSING_DAY}
        initialTechnicalOverview={PREVIEW_TECHNICAL_OVERVIEW}
      />
    </div>
  );
}

export function WidgetPreview() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <WidgetClientPage initialData={PREVIEW_WIDGET_DATA} />
    </Suspense>
  );
}
