import { type Account } from "./types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency } from "@/lib/format-currency";
import React from "react";

export interface AccountSelectProps {
  value: string;
  onChange: (value: string) => void;
  accounts: Account[];
  placeholder?: string;
  invalid?: boolean;
}

export const AccountSelect = React.memo(function AccountSelect({
  value,
  onChange,
  accounts,
  placeholder = "Selecionar conta",
  invalid = false,
}: AccountSelectProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-invalid={invalid || undefined}
        className="w-full min-w-0 h-11 overflow-hidden [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:flex-1 [&_[data-slot=select-value]]:overflow-hidden"
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="z-[120]">
        {accounts.map((item: Account) => (
          <SelectItem key={item.id} value={String(item.id)}>
            <div className="flex items-center justify-between w-full min-w-0 gap-2">
              <span className="truncate min-w-0 flex-1">{item.name}</span>
              {item.currentBalance != null ? (
                <span className="text-xs text-text-secondary tabular-financial shrink-0">
                  {formatCurrency(Number(item.currentBalance))}
                </span>
              ) : null}
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
});

