"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { MASKED_CURRENCY, formatCurrency } from "@/lib/format-currency";
import { Archive, Landmark, PiggyBank, Wallet } from "lucide-react";

export type AccountCarouselItem = {
  id: string | number;
  name: string;
  currentBalance: string | number;
  type?: string | null;
};

export function AccountsCarousel({
  accounts,
  showBalance = true,
}: {
  accounts: AccountCarouselItem[];
  showBalance?: boolean;
}) {
  const getIcon = (type?: string | null) => {
    switch (type) {
      case "savings":
        return <PiggyBank className="size-4.5 text-info" />;
      case "wallet":
        return <Wallet className="size-4.5 text-income" />;
      case "stash":
        return <Archive className="size-4.5 text-warning" />;
      default:
        return <Landmark className="size-4.5 text-primary" />;
    }
  };

  const getTypeLabel = (type?: string | null) => {
    if (type === "checking") return "Corrente";
    if (type === "savings") return "Poupança";
    if (type === "wallet") return "Carteira";
    return "Conta";
  };

  if (accounts.length === 0) {
    return null;
  }

  return (
    <div className="relative w-full">
      <div className="scrollbar-hide flex gap-3 overflow-x-auto pb-1">
        {accounts.map((acc) => {
          const balance = Number(acc.currentBalance);
          return (
            <Card
              key={acc.id}
              variant="base"
              size="sm"
              className="w-[212px] shrink-0 rounded-2xl p-4 transition-[border-color,background-color] duration-150 hover:border-glass-border-interactive hover:bg-surface-elevated/80"
            >
              <CardContent className="flex flex-col gap-3 p-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex size-9 items-center justify-center rounded-xl border border-border bg-surface-elevated">
                    {getIcon(acc.type)}
                  </div>
                  <Badge variant="outline" className="text-xs font-medium text-text-secondary">
                    {getTypeLabel(acc.type)}
                  </Badge>
                </div>

                <div className="flex flex-col gap-0.5 pt-0.5 min-w-0">
                  <span className="truncate text-xs font-medium text-text-secondary">{acc.name}</span>
                  <span className="text-metric-sm tabular-financial text-foreground whitespace-nowrap">
                    {showBalance ? formatCurrency(balance) : MASKED_CURRENCY}
                  </span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
