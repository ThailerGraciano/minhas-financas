"use client";

import { TransactionFormDialog } from "@/components/transaction-form-dialog";
import { useOptionalTransactionModal } from "@/components/transaction-modal-provider";
import type { TransactionTab } from "@/components/transaction-theme";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Divider } from "@/components/ui/divider";
import { IconButton } from "@/components/ui/icon-button";
import { MASKED_CURRENCY, formatCurrency } from "@/lib/format-currency";
import {
  Archive,
  ArrowDownLeft,
  ArrowLeftRight,
  Barcode,
  Coffee,
  Eye,
  EyeOff,
  Landmark,
  MoreHorizontal,
  PiggyBank,
  Utensils,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export type BalanceSummary = {
  type: string;
  label: string;
  total: number;
};

export function AccountBalancesSummary({
  totalBalance,
  balancesByType,
  showBalance: controlledShowBalance,
  onToggleShowBalance,
}: {
  totalBalance: number;
  balancesByType?: BalanceSummary[];
  showBalance?: boolean;
  onToggleShowBalance?: () => void;
}) {
  const [internalShowBalance, setInternalShowBalance] = useState(true);
  const [fallbackModalTab, setFallbackModalTab] = useState<TransactionTab | null>(null);
  const transactionModal = useOptionalTransactionModal();
  const showBalance = controlledShowBalance !== undefined ? controlledShowBalance : internalShowBalance;

  const handleOpenTransaction = (tab: TransactionTab) => {
    if (transactionModal) {
      transactionModal.openTransactionModal(tab);
    } else {
      setFallbackModalTab(tab);
    }
  };

  const handleToggle = () => {
    if (onToggleShowBalance) {
      onToggleShowBalance();
    } else {
      setInternalShowBalance((prev) => !prev);
    }
  };

  const getAccountTypeIcon = (type: string) => {
    switch (type) {
      case "savings":
        return <PiggyBank className="size-3.5 text-info" />;
      case "wallet":
        return <Wallet className="size-3.5 text-income" />;
      case "stash":
        return <Archive className="size-3.5 text-warning" />;
      case "food":
        return <Utensils className="size-3.5 text-aurora-mint" />;
      case "meal":
        return <Coffee className="size-3.5 text-warning" />;
      default:
        return <Landmark className="size-3.5 text-primary" />;
    }
  };

  return (
    <Card variant="glass" className="relative h-full justify-between p-5 sm:p-6">
      <div
        className="pointer-events-none absolute -top-16 -right-16 size-64 rounded-full bg-[radial-gradient(circle,var(--aurora-glow-lavender)_0%,transparent_70%)]"
        aria-hidden="true"
      />

      <CardHeader className="relative z-10 p-0 gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-field-label">
            <span>Saldo Total Geral</span>
            <IconButton
              type="button"
              size="xs"
              variant="ghost"
              onClick={handleToggle}
              aria-label={showBalance ? "Ocultar saldo" : "Mostrar saldo"}
              tooltip={showBalance ? "Ocultar valores" : "Mostrar valores"}
            >
              {showBalance ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            </IconButton>
          </div>
          <Badge variant="success">Contas Ativas</Badge>
        </div>

        <div className="text-display-kpi text-foreground whitespace-nowrap min-w-0">
          {showBalance ? formatCurrency(totalBalance) : MASKED_CURRENCY}
        </div>
      </CardHeader>

      <CardContent className="relative z-10 flex flex-1 flex-col justify-between gap-4 p-0">
        {balancesByType && balancesByType.length > 0 && (
          <div className="space-y-2.5 pt-2">
            <Divider variant="subtle" />
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs font-semibold text-foreground">Distribuição por Tipo</span>
              <span className="text-helper text-text-secondary">
                {balancesByType.length} {balancesByType.length === 1 ? "tipo" : "tipos"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {balancesByType.slice(0, 4).map((b) => (
                <div
                  key={b.type}
                  className="surface-base flex min-w-0 flex-col justify-center rounded-xl p-2.5"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {getAccountTypeIcon(b.type)}
                    <span className="text-xs text-text-secondary truncate">{b.label}</span>
                  </div>
                  <span className="tabular-financial mt-1 text-xs sm:text-sm font-semibold text-foreground whitespace-nowrap">
                    {showBalance ? formatCurrency(b.total) : MASKED_CURRENCY}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-auto space-y-3 pt-1">
          <Divider variant="subtle" />
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => handleOpenTransaction("transfer")}
              className="surface-base group flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl p-2.5 text-text-secondary transition-[background-color,border-color,color,transform] duration-150 hover:border-info-border hover:bg-surface-interactive hover:text-foreground active:scale-[0.98]"
            >
              <div className="flex size-9 items-center justify-center rounded-full bg-info-soft text-info transition-transform duration-150 group-hover:scale-105">
                <ArrowLeftRight className="size-4" />
              </div>
              <span className="text-xs font-medium">Transferir</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenTransaction("income")}
              className="surface-base group flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl p-2.5 text-text-secondary transition-[background-color,border-color,color,transform] duration-150 hover:border-income-border hover:bg-surface-interactive hover:text-foreground active:scale-[0.98]"
            >
              <div className="flex size-9 items-center justify-center rounded-full bg-income-soft text-income transition-transform duration-150 group-hover:scale-105">
                <ArrowDownLeft className="size-4" />
              </div>
              <span className="text-xs font-medium">Depositar</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenTransaction("expense")}
              className="surface-base group flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl p-2.5 text-text-secondary transition-[background-color,border-color,color,transform] duration-150 hover:border-expense-border hover:bg-surface-interactive hover:text-foreground active:scale-[0.98]"
            >
              <div className="flex size-9 items-center justify-center rounded-full bg-expense-soft text-expense transition-transform duration-150 group-hover:scale-105">
                <Barcode className="size-4" />
              </div>
              <span className="text-xs font-medium">Pagar</span>
            </button>

            <Link
              href="/power-grid"
              className="surface-base group flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl p-2.5 text-text-secondary transition-[background-color,border-color,color,transform] duration-150 hover:border-glass-border-interactive hover:bg-surface-interactive hover:text-foreground active:scale-[0.98]"
            >
              <div className="flex size-9 items-center justify-center rounded-full bg-surface-interactive text-foreground transition-transform duration-150 group-hover:scale-105">
                <MoreHorizontal className="size-4" />
              </div>
              <span className="text-xs font-medium">Mais</span>
            </Link>
          </div>
        </div>
      </CardContent>

      {!transactionModal && (
        <TransactionFormDialog
          open={fallbackModalTab !== null}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setFallbackModalTab(null);
          }}
          initialTab={fallbackModalTab ?? "expense"}
        />
      )}
    </Card>
  );
}
