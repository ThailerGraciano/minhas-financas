import { RecentTransactionsSheet } from "@/components/recent-transactions-sheet";
import {
  TRANSACTION_ACCENTS,
  type AccentColorConfig,
  type TransactionTab,
} from "@/components/transaction-theme";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogHeader } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/utils";
import { History, X } from "lucide-react";
import React from "react";

export interface FormHeaderProps {
  tab: TransactionTab;
  accent: AccentColorConfig;
  onTabChange: (value: TransactionTab) => void;
}

export const FormHeader = React.memo(function FormHeader({
  tab,
  accent,
  onTabChange,
}: FormHeaderProps) {
  return (
    <DialogHeader className="shrink-0 px-4 sm:px-6 pt-3 sm:pt-4 pb-3.5 space-y-0 border-b border-border/60 bg-surface-elevated/45">
      {/* Mobile sheet pull handle */}
      <div className="w-12 h-1.5 rounded-full bg-foreground/20 mx-auto mb-2 sm:hidden shrink-0" aria-hidden="true" />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-base font-semibold tracking-tight text-foreground">
            Nova transação
          </span>
          <span
            className="text-xs font-semibold px-2.5 py-0.5 rounded-full transition-colors duration-200 flex items-center gap-1.5 shrink-0"
            style={{
              backgroundColor: accent.softBg,
              borderColor: accent.border,
              borderWidth: 1,
              color: accent.primary,
            }}
          >
            <span
              className="size-1.5 rounded-full"
              style={{ backgroundColor: accent.primary }}
            />
            {accent.name}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <RecentTransactionsSheet
            trigger={
              <Button
                type="button"
                variant="glass"
                size="sm"
                title="Ver últimos cadastros"
                className="h-8 rounded-full px-3 text-xs text-text-secondary hover:text-foreground"
              >
                <History className="size-3.5 text-primary" />
                <span>Recentes</span>
              </Button>
            }
          />

          <DialogClose asChild>
            <IconButton
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Fechar"
              className="rounded-full"
            >
              <X className="size-4" />
            </IconButton>
          </DialogClose>
        </div>
      </div>

      {/* Segmented control for Type (Midnight Aurora Liquid Glass pill) */}
      <div
        role="tablist"
        aria-label="Tipo de transação"
        className="mt-3 grid grid-cols-3 gap-1.5 rounded-2xl surface-base p-1"
      >
        {(["expense", "income", "transfer"] as TransactionTab[]).map((item) => {
          const isSelected = tab === item;
          const tabConfig = TRANSACTION_ACCENTS[item];
          return (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-selected={isSelected || undefined}
              onClick={() => onTabChange(item)}
              className={cn(
                "relative flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-180 cursor-pointer overflow-hidden border border-transparent outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 active:scale-[0.985]",
                isSelected
                  ? "text-foreground font-semibold"
                  : "text-text-secondary hover:text-foreground hover:bg-surface-interactive/50",
              )}
              style={
                isSelected
                  ? {
                      background: `linear-gradient(145deg, ${tabConfig.elevatedBg} 0%, var(--glass-bg-elevated-fallback) 100%)`,
                      borderColor: tabConfig.border,
                      boxShadow: `inset 0 1px 0 0 rgba(241, 242, 247, 0.16), 0 4px 14px ${tabConfig.subtleGlow}`,
                    }
                  : undefined
              }
            >
              <span
                className="size-2 rounded-full transition-transform duration-200 shrink-0"
                style={{
                  backgroundColor: tabConfig.primary,
                  transform: isSelected ? "scale(1.15)" : "scale(1)",
                  boxShadow: isSelected ? `0 0 8px ${tabConfig.primary}` : "none",
                }}
              />
              <span>{tabConfig.name}</span>
            </button>
          );
        })}
      </div>
    </DialogHeader>
  );
});

