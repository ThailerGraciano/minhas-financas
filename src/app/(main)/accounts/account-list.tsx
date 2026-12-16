"use client";

import type { LinkedTargetSummary } from "@/app/actions/open-finance";
import { ScopedOpenFinanceTrigger } from "@/components/open-finance/scoped-open-finance-modal";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Progress } from "@/components/ui/progress";
import { formatCurrency, formatPercentage, MASKED_CURRENCY } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import {
  Archive,
  Coffee,
  Landmark,
  List,
  MoreHorizontal,
  Pencil,
  PiggyBank,
  RefreshCw,
  SlidersHorizontal,
  Utensils,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { AccountFormDialog } from "./account-form-dialog";
import { AdjustBalanceDialog } from "./adjust-balance-dialog";

export type Account = {
  id: number;
  name: string;
  type: string;
  currentBalance: string;
  targetAmount?: string | null;
};

const getTypeIconMeta = (type: string) => {
  switch (type) {
    case "savings":
      return {
        icon: <PiggyBank className="size-5 text-info" />,
        containerClass: "bg-info-soft border-info-border",
      };
    case "wallet":
      return {
        icon: <Wallet className="size-5 text-income" />,
        containerClass: "bg-income-soft border-income-border",
      };
    case "stash":
      return {
        icon: <Archive className="size-5 text-warning" />,
        containerClass: "bg-warning-soft border-warning-border",
      };
    case "food":
      return {
        icon: <Utensils className="size-5 text-aurora-mint" />,
        containerClass: "bg-aurora-mint/15 border-aurora-mint/30",
      };
    case "meal":
      return {
        icon: <Coffee className="size-5 text-aurora-mint" />,
        containerClass: "bg-aurora-mint/15 border-aurora-mint/30",
      };
    default:
      return {
        icon: <Landmark className="size-5 text-primary" />,
        containerClass: "bg-primary/15 border-primary/30",
      };
  }
};

const getSubtitle = (account: Account) => {
  switch (account.type) {
    case "checking":
      return "Conta Corrente • Movimentação";
    case "savings":
      return "Poupança • Reserva";
    case "stash":
      return "Caixinha • Metas";
    case "food":
      return "Vale Alimentação • Benefício";
    case "meal":
      return "Vale Refeição • Benefício";
    case "wallet":
      return "Carteira • Dinheiro físico";
    default:
      return "Conta Bancária";
  }
};

const getBalanceLabel = (type: string) => {
  switch (type) {
    case "savings":
    case "stash":
      return "Acumulado";
    case "food":
    case "meal":
      return "Saldo do vale";
    default:
      return "Saldo disponível";
  }
};

const getGoalData = (account: Account) => {
  const targetNum = Number(account.targetAmount);
  if (!account.targetAmount || Number.isNaN(targetNum) || targetNum <= 0) {
    return null;
  }

  const balanceNum = Number(account.currentBalance || 0);
  const percent = Math.round((balanceNum / targetNum) * 100);
  const displayPercent = Math.max(0, percent);
  const clampedVisualPercent = Math.min(100, displayPercent);
  const isReached = percent >= 100;

  return {
    targetNum,
    balanceNum,
    percent,
    displayPercent,
    clampedVisualPercent,
    isReached,
  };
};

const renderBadge = (account: Account, goalData: ReturnType<typeof getGoalData>) => {
  if (goalData) {
    return (
      <Badge variant={goalData.isReached ? "success" : "warning"} className="tabular-financial">
        {formatPercentage(goalData.isReached ? goalData.percent : goalData.displayPercent, 0)} da Meta
      </Badge>
    );
  }

  const balance = Number(account.currentBalance || 0);

  if (balance === 0) {
    return <Badge variant="expense">Zerado</Badge>;
  }

  if (account.type === "checking") {
    return <Badge variant="secondary">Principal</Badge>;
  }

  if (account.type === "savings") {
    return <Badge variant="info">Poupança</Badge>;
  }

  if (account.type === "stash") {
    return <Badge variant="warning">Caixinha</Badge>;
  }

  if (account.type === "food" || account.type === "meal") {
    return <Badge variant="mint">Benefício</Badge>;
  }

  return <Badge variant="success">Carteira</Badge>;
};

function AccountCard({
  account,
  showBalance = true,
  openFinanceLink,
}: {
  account: Account;
  showBalance?: boolean;
  openFinanceLink?: LinkedTargetSummary;
}) {
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const openImportBtnRef = useRef<HTMLButtonElement | null>(null);

  const balanceNum = Number(account.currentBalance || 0);
  const isNegative = balanceNum < 0;
  const goalData = getGoalData(account);
  const iconMeta = getTypeIconMeta(account.type);

  return (
    <Card variant="interactive" className="p-4 sm:p-5 gap-3">
      {/* Background link to make the whole card clickable except the actions */}
      <Link
        href={`/transactions?accountId=${account.id}`}
        className="absolute inset-0 z-0 rounded-[20px] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/35"
        aria-label={`Ver extrato de ${account.name}`}
      />

      <div className="relative z-10 flex flex-col gap-3 pointer-events-none flex-1">
        {/* Linha 1 (Cabeçalho do Card) */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                "size-10 rounded-xl border flex items-center justify-center shrink-0",
                iconMeta.containerClass,
              )}
            >
              {iconMeta.icon}
            </div>
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span className="text-section-title text-foreground truncate max-w-[150px] sm:max-w-[190px]">
                {account.name}
              </span>
              {renderBadge(account, goalData)}
            </div>
          </div>

          <div className="pointer-events-auto shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconButton
                  variant="ghost"
                  size="sm"
                  aria-label={`Ações para ${account.name}`}
                  className="text-text-secondary hover:text-foreground"
                >
                  <MoreHorizontal className="size-4" />
                </IconButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link
                    href={`/transactions?accountId=${account.id}`}
                    className="cursor-pointer flex items-center w-full"
                  >
                    <List className="mr-2 size-4" />
                    Ver Extrato
                  </Link>
                </DropdownMenuItem>

                {openFinanceLink && (
                  <DropdownMenuItem
                    onSelect={(e) => {
                      e.preventDefault();
                      openImportBtnRef.current?.click();
                    }}
                    className="cursor-pointer"
                  >
                    <RefreshCw className="mr-2 size-4 text-primary" />
                    Importar Open Finance
                  </DropdownMenuItem>
                )}

                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setIsEditOpen(true);
                  }}
                  className="cursor-pointer"
                >
                  <Pencil className="mr-2 size-4" />
                  Editar Conta
                </DropdownMenuItem>

                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setIsAdjustOpen(true);
                  }}
                  className="cursor-pointer"
                >
                  <SlidersHorizontal className="mr-2 size-4" />
                  Reajustar Saldo
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Linha 2 (Subtítulo) */}
        <p className="text-xs text-text-secondary">{getSubtitle(account)}</p>

        {/* Linha Intermediária (Progresso de Meta) */}
        {goalData && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs text-text-secondary tabular-financial">
              <span>Meta: {formatCurrency(goalData.targetNum)}</span>
              <span className={cn("font-semibold", goalData.isReached ? "text-income" : "text-warning")}>
                {formatPercentage(goalData.displayPercent, 0)}
              </span>
            </div>
            <Progress
              value={goalData.clampedVisualPercent}
              variant={goalData.isReached ? "income" : "warning"}
              className="h-1.5"
            />
          </div>
        )}

        {/* Linha 3 (Rodapé do Card) */}
        <div className="flex justify-between items-end gap-2 mt-auto pt-3 border-t border-border/60">
          <span className="text-sm text-text-secondary">{getBalanceLabel(account.type)}</span>
          <span
            className={cn(
              "text-metric-sm tabular-financial truncate",
              !showBalance
                ? "text-text-secondary tracking-widest"
                : isNegative
                  ? "text-expense"
                  : "text-foreground",
            )}
          >
            {showBalance ? formatCurrency(balanceNum) : MASKED_CURRENCY}
          </span>
        </div>

        {/* Linha 4 (Ação Open Finance para conta vinculada) */}
        {openFinanceLink && (
          <div className="pointer-events-auto relative z-20 pt-1">
            <ScopedOpenFinanceTrigger
              triggerRef={openImportBtnRef}
              targetKind="account"
              targetId={account.id}
              targetName={account.name}
              pendingCount={openFinanceLink.pendingCount}
              institutionNames={openFinanceLink.institutionNames}
              triggerVariant="card-button"
              buttonLabel={`Open Finance (${openFinanceLink.institutionNames[0] || "Importar"})`}
            />
          </div>
        )}
      </div>

      <AccountFormDialog accountToEdit={account} open={isEditOpen} onOpenChange={setIsEditOpen} hideTrigger />

      <AdjustBalanceDialog account={account} open={isAdjustOpen} onOpenChange={setIsAdjustOpen} hideTrigger />
    </Card>
  );
}

export function AccountList({
  accounts,
  showBalance = true,
  openFinanceByAccountId,
}: {
  accounts: Account[];
  showBalance?: boolean;
  openFinanceByAccountId?: Record<number, LinkedTargetSummary>;
}) {
  if (accounts.length === 0) {
    return (
      <EmptyState
        icon={<Wallet className="size-5 text-text-secondary" />}
        title="Nenhuma conta encontrada"
        description="Não há contas cadastradas nesta categoria ou filtro selecionado."
        surface="glass"
      />
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
      {accounts.map((account) => (
        <AccountCard
          key={account.id}
          account={account}
          showBalance={showBalance}
          openFinanceLink={openFinanceByAccountId?.[account.id]}
        />
      ))}
    </div>
  );
}
