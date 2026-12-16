"use client";

import { Progress as ProgressPrimitive } from "radix-ui";
import * as React from "react";

import { cn } from "@/lib/utils";

export type ProgressVariant = "default" | "income" | "expense" | "warning" | "info";

const INDICATOR_VARIANTS: Record<ProgressVariant, string> = {
  default: "bg-primary",
  income: "bg-income",
  expense: "bg-expense",
  warning: "bg-warning",
  info: "bg-info",
};

function Progress({
  className,
  indicatorClassName,
  variant = "default",
  value,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root> & {
  indicatorClassName?: string;
  variant?: ProgressVariant;
}) {
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      data-variant={variant}
      className={cn(
        "relative flex h-1.5 w-full items-center overflow-x-hidden rounded-full bg-surface-interactive",
        className,
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn(
          "size-full flex-1 rounded-full transition-transform duration-300 ease-out",
          INDICATOR_VARIANTS[variant],
          indicatorClassName,
        )}
        style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
      />
    </ProgressPrimitive.Root>
  );
}

export { Progress };
