"use client";

import { Separator as SeparatorPrimitive } from "radix-ui";
import * as React from "react";

import { cn } from "@/lib/utils";

export type DividerVariant = "default" | "subtle" | "glass";

export interface DividerProps extends React.ComponentProps<typeof SeparatorPrimitive.Root> {
  variant?: DividerVariant;
  label?: React.ReactNode;
}

const VARIANT_CLASSES: Record<DividerVariant, string> = {
  default: "bg-border",
  subtle: "bg-border/55",
  glass: "bg-gradient-to-r from-transparent via-foreground/18 to-transparent",
};

function Divider({
  className,
  orientation = "horizontal",
  decorative = true,
  variant = "default",
  label,
  ...props
}: DividerProps) {
  if (label && orientation === "horizontal") {
    return (
      <div
        data-slot="divider"
        role={decorative ? "none" : "separator"}
        className={cn("flex w-full items-center gap-3", className)}
      >
        <SeparatorPrimitive.Root
          decorative={decorative}
          orientation="horizontal"
          className={cn("h-px flex-1 shrink-0", VARIANT_CLASSES[variant])}
          {...props}
        />
        <span className="text-xs font-medium text-text-secondary whitespace-nowrap select-none">
          {label}
        </span>
        <SeparatorPrimitive.Root
          decorative={decorative}
          orientation="horizontal"
          className={cn("h-px flex-1 shrink-0", VARIANT_CLASSES[variant])}
        />
      </div>
    );
  }

  return (
    <SeparatorPrimitive.Root
      data-slot="divider"
      decorative={decorative}
      orientation={orientation}
      className={cn(
        "shrink-0",
        orientation === "horizontal" ? "h-px w-full" : "h-full w-px",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}

export { Divider };
