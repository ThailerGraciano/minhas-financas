"use client";

import type { LinkedTargetSummary } from "@/app/actions/open-finance";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconButton } from "@/components/ui/icon-button";
import { formatCurrency, MASKED_CURRENCY } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { Eye, EyeOff, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { AccountFormDialog } from "./account-form-dialog";
import { AccountList, type Account } from "./account-list";

export function AccountsClientPage({
  initialAccounts,
  openFinanceByAccountId,
}: {
  initialAccounts: Account[];
  openFinanceByAccountId?: Record<number, LinkedTargetSummary>;
}) {
  const [showBalance, setShowBalance] = useState(true);
  const [selectedFilter, setSelectedFilter] = useState("all");

  const totalBalance = useMemo(() => {
    return initialAccounts.reduce((acc, curr) => acc + Number(curr.currentBalance || 0), 0);
  }, [initialAccounts]);

  const reservesTotal = useMemo(() => {
    return initialAccounts
      .filter((a) => a.type === "stash" || a.type === "savings" || Boolean(a.targetAmount && Number(a.targetAmount) > 0))
      .reduce((acc, curr) => acc + Number(curr.currentBalance || 0), 0);
  }, [initialAccounts]);

  const othersCount = useMemo(() => {
    return initialAccounts.filter((a) => a.type !== "checking" && a.type !== "savings" && a.type !== "stash").length;
  }, [initialAccounts]);

  const filterOptions = useMemo(() => {
    const opts = [
      { id: "all", label: `Todas (${initialAccounts.length})` },
      { id: "checking_savings", label: "Corrente & Poupança" },
      { id: "stash", label: "Caixinhas & Metas" },
    ];
    if (othersCount > 0) {
      opts.push({ id: "others", label: `Outros (${othersCount})` });
    }
    return opts;
  }, [initialAccounts.length, othersCount]);

  const filteredAccounts = useMemo(() => {
    if (selectedFilter === "checking_savings") {
      return initialAccounts.filter((a) => a.type === "checking" || a.type === "savings");
    }
    if (selectedFilter === "stash") {
      return initialAccounts.filter((a) => a.type === "stash" || Boolean(a.targetAmount && Number(a.targetAmount) > 0));
    }
    if (selectedFilter === "others") {
      return initialAccounts.filter((a) => a.type !== "checking" && a.type !== "savings" && a.type !== "stash");
    }
    return initialAccounts;
  }, [initialAccounts, selectedFilter]);

  return (
    <div className="flex flex-col space-y-6">
      {/* 1. Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-page-title text-foreground">Contas</h1>
          <p className="text-subtitle mt-0.5">Visão unificada das suas contas e reservas</p>
        </div>
        <AccountFormDialog
          trigger={
            <Button>
              <Plus className="size-4" />
              Nova Conta
            </Button>
          }
        />
      </div>

      {/* 2. Card de Saldo Consolidado */}
      <Card variant="glass" className="p-5 sm:p-6 gap-0">
        <div
          className="pointer-events-none absolute -top-16 -right-16 size-64 rounded-full bg-[radial-gradient(circle,var(--aurora-glow-lavender)_0%,transparent_70%)]"
          aria-hidden="true"
        />

        {/* Topo do card */}
        <div className="flex items-center justify-between gap-2 relative z-10">
          <div className="flex items-center gap-1.5 text-sm font-medium text-text-secondary">
            <span>Saldo Total Consolidado</span>
            <IconButton
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setShowBalance((prev) => !prev)}
              aria-label={showBalance ? "Ocultar saldos" : "Mostrar saldos"}
              tooltip={showBalance ? "Ocultar saldos" : "Mostrar saldos"}
            >
              {showBalance ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            </IconButton>
          </div>
        </div>

        {/* Centro do card */}
        <div className="my-4 relative z-10">
          <p
            className={cn(
              "text-display-kpi tabular-financial",
              !showBalance
                ? "text-text-secondary tracking-widest"
                : totalBalance < 0
                  ? "text-expense"
                  : "text-foreground",
            )}
          >
            {showBalance ? formatCurrency(totalBalance) : MASKED_CURRENCY}
          </p>
        </div>

        {/* Rodapé do card */}
        <div className="pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-2 text-xs relative z-10">
          <div className="flex items-center gap-2 text-text-secondary">
            <span className="size-2 rounded-full bg-income" aria-hidden="true" />
            <span className="tabular-financial">
              {initialAccounts.length} {initialAccounts.length === 1 ? "conta cadastrada" : "contas cadastradas"}
            </span>
          </div>
          {reservesTotal > 0 && (
            <div className="text-text-secondary tabular-financial">
              Em reservas e poupança:{" "}
              <span className="font-semibold text-foreground">
                {showBalance ? formatCurrency(reservesTotal) : MASKED_CURRENCY}
              </span>
            </div>
          )}
        </div>
      </Card>

      {/* 3. Barra de Filtros Horizontais */}
      <div className="flex overflow-x-auto gap-2.5 py-1 scrollbar-hide">
        {filterOptions.map((option) => {
          const isActive = selectedFilter === option.id;
          return (
            <Button
              key={option.id}
              type="button"
              variant={isActive ? "default" : "glass"}
              size="sm"
              selected={isActive}
              onClick={() => setSelectedFilter(option.id)}
              className="rounded-full px-4 shrink-0"
            >
              {option.label}
            </Button>
          );
        })}
      </div>

      {/* 4. Listagem de Contas */}
      <AccountList
        accounts={filteredAccounts}
        showBalance={showBalance}
        openFinanceByAccountId={openFinanceByAccountId}
      />
    </div>
  );
}
