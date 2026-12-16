"use client";

import type { TreemapDataSets, TreemapNode } from "@/app/actions/dashboard";
import { ExpenseTreemap } from "@/components/charts/ExpenseTreemap";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChevronDown, ChevronUp, Grid3X3, LayoutDashboard } from "lucide-react";
import { useMemo, useState } from "react";

interface InvoiceTransactionItem {
  id: number;
  description: string;
  amount: string | number;
  installmentTotal?: number | null;
  fixedTransactionId?: string | null;
  isFixed?: boolean | null;
  category?: { id?: number; name: string; icon?: string | null } | null;
  subcategory?: { id?: number; name: string; categoryId?: number } | null;
}

interface InvoiceDashboardSectionProps {
  transactions: InvoiceTransactionItem[];
}

export function InvoiceDashboardSection({ transactions }: InvoiceDashboardSectionProps) {
  const [isOpen, setIsOpen] = useState(false);

  const treemapData = useMemo<TreemapDataSets>(() => {
    const roots: TreemapDataSets = {
      all: { name: "Despesas", children: [] },
      variable: { name: "Despesas Variáveis", children: [] },
      installment: { name: "Despesas Parceladas", children: [] },
      fixed: { name: "Despesas Fixas", children: [] },
    };

    const maps = {
      all: { cat: new Map<string, TreemapNode>(), sub: new Map<string, TreemapNode>() },
      variable: { cat: new Map<string, TreemapNode>(), sub: new Map<string, TreemapNode>() },
      installment: { cat: new Map<string, TreemapNode>(), sub: new Map<string, TreemapNode>() },
      fixed: { cat: new Map<string, TreemapNode>(), sub: new Map<string, TreemapNode>() },
    };

    const addToTree = (
      treeType: keyof TreemapDataSets,
      desc: string,
      id: string | number,
      val: number,
      catName: string,
      subName: string,
    ) => {
      const root = roots[treeType];
      const { cat, sub } = maps[treeType];

      if (!cat.has(catName)) {
        const newCat: TreemapNode = { name: catName, children: [] };
        cat.set(catName, newCat);
        root.children!.push(newCat);
      }
      const catNode = cat.get(catName)!;
      const subcatKey = `${catName}-${subName}`;
      if (!sub.has(subcatKey)) {
        const newSub: TreemapNode = { name: subName, children: [] };
        sub.set(subcatKey, newSub);
        catNode.children!.push(newSub);
      }
      const subNode = sub.get(subcatKey)!;
      subNode.children!.push({
        name: desc,
        value: val,
        id: String(id),
      });
    };

    for (const t of transactions) {
      const val = Number(t.amount);
      if (val <= 0) continue;

      const catName = t.category?.name || "Sem Categoria";
      const subName = t.subcategory?.name || "Geral";
      const isInstallment = Boolean(t.installmentTotal && t.installmentTotal > 1);
      const isFixed = Boolean(t.fixedTransactionId || t.isFixed);

      addToTree("all", t.description, t.id, val, catName, subName);

      if (isInstallment) {
        addToTree("installment", t.description, t.id, val, catName, subName);
      } else if (isFixed) {
        addToTree("fixed", t.description, t.id, val, catName, subName);
      } else {
        addToTree("variable", t.description, t.id, val, catName, subName);
      }
    }

    return roots;
  }, [transactions]);

  return (
    <Card variant="glass">
      <CardHeader
        className="flex flex-row items-center justify-between gap-2 px-4 sm:px-6 cursor-pointer select-none"
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-9 rounded-xl bg-primary/15 border border-primary/30 text-primary flex items-center justify-center shrink-0">
            <LayoutDashboard className="size-4" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-section-title text-foreground">Dashboard da Fatura</CardTitle>
            <p className="text-xs text-text-secondary truncate">
              Mapeamento proporcional das despesas desta fatura
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="glass"
          size="sm"
          aria-expanded={isOpen}
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen((prev) => !prev);
          }}
          className="rounded-full text-xs font-semibold px-3.5 shrink-0"
        >
          {isOpen ? (
            <>
              Recolher
              <ChevronUp className="size-3.5" />
            </>
          ) : (
            <>
              Expandir
              <ChevronDown className="size-3.5" />
            </>
          )}
        </Button>
      </CardHeader>

      {isOpen && (
        <CardContent className="px-4 sm:px-6 pt-4 border-t border-glass-border animate-in fade-in-50 duration-200">
          <div className="flex flex-row items-center gap-2.5 mb-4">
            <Grid3X3 className="size-5 text-primary shrink-0" />
            <div>
              <h3 className="text-section-title text-foreground">Mapeamento de Despesas</h3>
              <p className="text-xs text-text-secondary">
                Distribuição proporcional de gastos por categoria nesta fatura
              </p>
            </div>
          </div>
          <ExpenseTreemap data={treemapData} />
        </CardContent>
      )}
    </Card>
  );
}
