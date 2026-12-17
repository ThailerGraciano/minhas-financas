"use client";

import { AmbientLiquidBackground } from "@/components/ambient-liquid-background";
import { BrandLogo } from "@/components/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Divider } from "@/components/ui/divider";
import {
  ArrowRight,
  Bot,
  CreditCard,
  Eye,
  FileSpreadsheet,
  HandCoins,
  Home,
  Landmark,
  Layers,
  LogIn,
  Palette,
  PieChart,
  Receipt,
  RefreshCw,
  Settings,
  ShoppingCart,
  Smartphone,
  Sparkles,
  TableProperties,
  Target,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  PREVIEW_MODULES,
  PREVIEW_WAVE_LABELS,
  type PreviewModuleId,
  type PreviewWaveGroup,
} from "./preview-module-registry";

const MODULE_ICONS: Record<PreviewModuleId, ReactNode> = {
  dashboard: <Home className="size-4 text-primary" />,
  transactions: <Receipt className="size-4 text-income" />,
  accounts: <Landmark className="size-4 text-info" />,
  "credit-cards": <CreditCard className="size-4 text-primary" />,
  "credit-card-detail": <Layers className="size-4 text-aurora-periwinkle" />,
  "credit-card-reconcile": <FileSpreadsheet className="size-4 text-aurora-mint" />,
  budgets: <Target className="size-4 text-warning" />,
  planning: <TrendingUp className="size-4 text-info" />,
  "power-grid": <TableProperties className="size-4 text-primary" />,
  loans: <HandCoins className="size-4 text-expense" />,
  market: <ShoppingCart className="size-4 text-aurora-mint" />,
  categories: <PieChart className="size-4 text-primary" />,
  import: <RefreshCw className="size-4 text-info" />,
  assistant: <Bot className="size-4 text-primary" />,
  settings: <Settings className="size-4 text-text-secondary" />,
  widget: <Smartphone className="size-4 text-aurora-periwinkle" />,
};

const WAVE_ORDER: readonly PreviewWaveGroup[] = ["wave-1", "finance", "planning", "tools"];

export function PreviewIndexClient() {
  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <AmbientLiquidBackground />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
        <header className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <BrandLogo variant="horizontal" iconSize={38} />
              <Divider orientation="vertical" variant="glass" className="h-6 hidden sm:block" />
              <Badge variant="lavender">
                <Sparkles className="size-3" />
                Dev Preview Harness
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="glass" size="sm" asChild>
                <Link href="/design-system">
                  <Palette className="size-4" />
                  Design System
                </Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href="/login">
                  <LogIn className="size-4" />
                  /login
                </Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href="/register">
                  <UserPlus className="size-4" />
                  /register
                </Link>
              </Button>
            </div>
          </div>

          <Card variant="glass" className="p-6 gap-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Badge variant="mint">Fase 3 • Midnight Aurora</Badge>
                  <Badge variant="glass" className="tabular-financial">
                    {PREVIEW_MODULES.length} módulos conectados
                  </Badge>
                </div>
                <h1 className="text-page-title text-foreground">
                  Preview Harness Unificado de Módulos
                </h1>
                <p className="text-subtitle max-w-3xl">
                  Ambiente dev-only alimentado por fixtures determinísticas para inspeção visual, estados
                  interativos e responsividade sem depender de sessão autenticada ou banco em runtime.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button asChild>
                  <Link href="/design-system/preview/dashboard">
                    <Eye className="size-4" />
                    Abrir Dashboard
                  </Link>
                </Button>
                <Button variant="glass" asChild>
                  <Link href="/design-system/preview/transactions">
                    <Receipt className="size-4" />
                    Abrir Transações
                  </Link>
                </Button>
              </div>
            </div>
          </Card>
        </header>

        <div className="space-y-10">
          {WAVE_ORDER.map((wave) => {
            const waveMeta = PREVIEW_WAVE_LABELS[wave];
            const modules = PREVIEW_MODULES.filter((mod) => mod.wave === wave);

            return (
              <section key={wave} className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-section-title text-foreground">{waveMeta.title}</h2>
                    <p className="text-subtitle">{waveMeta.description}</p>
                  </div>
                  <Badge variant="glass" className="tabular-financial">
                    {modules.length} {modules.length === 1 ? "rota" : "rotas"}
                  </Badge>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {modules.map((mod) => (
                    <Card
                      key={mod.id}
                      variant="interactive"
                      className="flex flex-col justify-between gap-4 p-5"
                    >
                      <CardHeader className="p-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex size-9 items-center justify-center rounded-xl bg-surface-interactive border border-glass-border">
                            {MODULE_ICONS[mod.id]}
                          </div>
                          <Badge variant={mod.usesMainShell ? "glass" : "info"}>
                            {mod.usesMainShell ? "App Shell" : "Standalone"}
                          </Badge>
                        </div>
                        <div className="space-y-1">
                          <CardTitle className="text-base">{mod.title}</CardTitle>
                          <CardDescription className="text-xs leading-relaxed">
                            {mod.subtitle}
                          </CardDescription>
                        </div>
                      </CardHeader>

                      <CardContent className="p-0 space-y-3">
                        <p className="text-xs text-text-secondary">{mod.notes}</p>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <code className="font-mono text-xs text-text-secondary truncate">
                            {mod.realRoute}
                          </code>
                          <Button variant="glass" size="sm" asChild className="shrink-0">
                            <Link href={`/design-system/preview/${mod.id}`}>
                              Abrir
                              <ArrowRight className="size-3.5" />
                            </Link>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
