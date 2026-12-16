import { AccountSelect } from "./account-select";
import { Field, GlassCard } from "./glass-card";
import { type Account, type Card, type TransactionFormErrors } from "./types";
import { type AccentColorConfig, type TransactionTab } from "@/components/transaction-theme";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SelectableCard } from "@/components/ui/selectable-card";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CreditCard, Landmark } from "lucide-react";
import React from "react";

export interface PaymentCardProps {
  tab: TransactionTab;
  accent: AccentColorConfig;
  payment: "account" | "credit_card";
  onPaymentChange: (value: "account" | "credit_card") => void;
  accountId: string;
  onAccountIdChange: (value: string) => void;
  incomeAccountId: string;
  onIncomeAccountIdChange: (value: string) => void;
  accounts: Account[];
  cardId: string;
  onCardChange: (value: string) => void;
  creditCards: Card[];
  card: Card | undefined;
  invoiceOptions: Date[];
  invoiceMonth: string;
  onInvoiceMonthChange: (value: string) => void;
  errors?: TransactionFormErrors;
}

export const PaymentCard = React.memo(function PaymentCard({
  tab,
  accent,
  payment,
  onPaymentChange,
  accountId,
  onAccountIdChange,
  incomeAccountId,
  onIncomeAccountIdChange,
  accounts,
  cardId,
  onCardChange,
  creditCards,
  card,
  invoiceOptions,
  invoiceMonth,
  onInvoiceMonthChange,
  errors,
}: PaymentCardProps) {
  if (tab === "transfer") return null;

  return (
    <GlassCard className="space-y-4">
      {tab === "expense" && (
        <>
          <div>
            <Label className="text-xs font-medium text-text-secondary">
              Forma de liquidação
            </Label>
            <div role="radiogroup" aria-label="Forma de liquidação" className="mt-2 grid grid-cols-2 gap-3">
              <SelectableCard
                icon={<Landmark />}
                title="Conta"
                subtitle="Saldo à vista"
                selected={payment === "account"}
                onClick={() => onPaymentChange("account")}
                activeAccent={accent}
              />
              <SelectableCard
                icon={<CreditCard />}
                title="Crédito"
                subtitle="Fatura do cartão"
                selected={payment === "credit_card"}
                onClick={() => onPaymentChange("credit_card")}
                activeAccent={accent}
              />
            </div>
          </div>

          {payment === "account" ? (
            <Field label="Selecione a conta" required fieldName="accountId" error={errors?.accountId}>
              <AccountSelect
                value={accountId}
                onChange={onAccountIdChange}
                accounts={accounts}
                invalid={Boolean(errors?.accountId)}
              />
            </Field>
          ) : (
            <div className="flex flex-col gap-3">
              <Field
                required
                fieldName="cardId"
                error={errors?.cardId}
                label={
                  <span className="flex items-center justify-between w-full gap-2">
                    <span>
                      Cartão de crédito
                      <span className="text-expense ml-0.5" aria-hidden="true">
                        *
                      </span>
                    </span>
                    {card && (
                      <span className="font-medium text-income tabular-financial">
                        Limite: {formatCurrency(Number(card.creditLimit))}
                      </span>
                    )}
                  </span>
                }
              >
                <Select value={cardId} onValueChange={onCardChange}>
                  <SelectTrigger
                    aria-invalid={Boolean(errors?.cardId) || undefined}
                    className="w-full min-w-0 h-11 overflow-hidden [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:flex-1 [&_[data-slot=select-value]]:overflow-hidden"
                  >
                    <SelectValue placeholder="Selecionar cartão" />
                  </SelectTrigger>
                  <SelectContent className="z-[120]">
                    {creditCards.map((item: Card) => (
                      <SelectItem key={item.id} value={String(item.id)}>
                        <div className="flex items-center justify-between w-full min-w-0 gap-2">
                          <span className="truncate min-w-0 flex-1">{item.name}</span>
                          <span className="text-xs text-text-secondary tabular-financial shrink-0">
                            Fecha dia {item.closingDay} • Vence dia {item.dueDay}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              {card && (
                <div data-field="invoiceMonth">
                  <div
                    className={cn(
                      "flex justify-between text-xs mb-2 font-medium",
                      errors?.invoiceMonth ? "text-expense" : "text-text-secondary",
                    )}
                  >
                    <span>
                      Fatura de lançamento
                      <span className="text-expense ml-0.5" aria-hidden="true">
                        *
                      </span>
                    </span>
                    <span className="text-text-muted tabular-financial">Fecha dia {card.closingDay}</span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Fatura de lançamento"
                    className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
                  >
                    {invoiceOptions.map((month) => {
                      const value = format(month, "yyyy-MM");
                      const isSelected = invoiceMonth === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          data-selected={isSelected || undefined}
                          onClick={() => onInvoiceMonthChange(value)}
                          className={cn(
                            "surface-glass-interactive relative flex flex-col items-center justify-center rounded-2xl p-2.5 text-sm font-semibold capitalize cursor-pointer overflow-hidden outline-none",
                            isSelected
                              ? "text-foreground"
                              : errors?.invoiceMonth
                                ? "border-expense/70 text-text-secondary hover:text-foreground"
                                : "text-text-secondary hover:text-foreground",
                          )}
                          style={
                            isSelected
                              ? {
                                  borderColor: accent.border,
                                  background: `linear-gradient(145deg, ${accent.elevatedBg} 0%, var(--glass-bg-elevated-fallback) 100%)`,
                                  boxShadow: `inset 0 1px 0 0 rgba(241, 242, 247, 0.16), 0 6px 20px -4px ${accent.glow}`,
                                }
                              : undefined
                          }
                        >
                          <div className="glass-rim-top" aria-hidden="true" />
                          <span className="font-semibold text-sm tabular-financial">
                            {format(month, "MMM/yy", { locale: ptBR })}
                          </span>
                          <span className="mt-1 block text-xs font-normal normal-case text-text-secondary tabular-financial">
                            Vence dia {card.dueDay}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {errors?.invoiceMonth ? (
                    <p role="alert" className="mt-2 text-xs font-medium text-expense">
                      {errors.invoiceMonth}
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {tab === "income" && (
        <Field label="Depositar na conta" required fieldName="incomeAccountId" error={errors?.incomeAccountId}>
          <AccountSelect
            value={incomeAccountId}
            onChange={onIncomeAccountIdChange}
            accounts={accounts}
            invalid={Boolean(errors?.incomeAccountId)}
          />
        </Field>
      )}
    </GlassCard>
  );
});

