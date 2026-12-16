import { Slot } from "radix-ui";
import * as React from "react";

import { cn } from "@/lib/utils";

export type GlassSurfaceLevel = "base" | "glass" | "elevated" | "interactive";
export type GlassCardPadding = "none" | "sm" | "default" | "lg";

export interface GlassCardProps extends React.ComponentProps<"div"> {
  level?: GlassSurfaceLevel;
  specular?: boolean;
  selected?: boolean;
  padding?: GlassCardPadding;
  asChild?: boolean;
}

const LEVEL_CLASSES: Record<GlassSurfaceLevel, string> = {
  base: "surface-base",
  glass: "surface-glass",
  elevated: "surface-glass-elevated",
  interactive: "surface-glass-interactive cursor-pointer",
};

const PADDING_CLASSES: Record<GlassCardPadding, string> = {
  none: "",
  sm: "p-3.5 sm:p-4",
  default: "p-4 sm:p-5",
  lg: "p-5 sm:p-6",
};

export function GlassCard({
  level = "glass",
  specular = level !== "base",
  selected = false,
  padding = "default",
  asChild = false,
  className,
  children,
  ...props
}: GlassCardProps) {
  const Comp = asChild ? Slot.Root : "div";

  return (
    <Comp
      data-slot="glass-card"
      data-level={level}
      data-selected={selected || undefined}
      className={cn(
        "relative overflow-hidden rounded-2xl text-card-foreground",
        LEVEL_CLASSES[level],
        PADDING_CLASSES[padding],
        className,
      )}
      {...props}
    >
      {specular && !asChild ? <div className="glass-rim-top" aria-hidden="true" /> : null}
      {children}
    </Comp>
  );
}
