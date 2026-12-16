import { Field, GlassCard } from "./glass-card";
import { DatePicker } from "@/components/ui/date-picker";
import React from "react";

export interface DatesCardProps {
  launchDate: string;
  onLaunchDateChange: (value: string) => void;
  effectiveDueDate: string;
  onDueDateChange: (value: string) => void;
  isCreditCard: boolean;
}

export const DatesCard = React.memo(function DatesCard({
  launchDate,
  onLaunchDateChange,
  effectiveDueDate,
  onDueDateChange,
  isCreditCard,
}: DatesCardProps) {
  return (
    <GlassCard>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Data de lançamento">
          <DatePicker
            value={launchDate}
            onChange={onLaunchDateChange}
            className="h-11"
            popoverContentClassName="z-[120] p-2.5"
          />
        </Field>
        <Field
          label={
            <span className="flex items-center justify-between gap-2">
              <span>Data de vencimento</span>
              {isCreditCard && (
                <span className="text-xs font-normal text-text-muted">(Pela fatura)</span>
              )}
            </span>
          }
        >
          <DatePicker
            value={effectiveDueDate}
            onChange={onDueDateChange}
            disabled={isCreditCard}
            className="h-11"
            popoverContentClassName="z-[120] p-2.5"
          />
        </Field>
      </div>
    </GlassCard>
  );
});

