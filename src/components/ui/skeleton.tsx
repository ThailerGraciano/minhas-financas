import * as React from "react";

import { cn } from "@/lib/utils";

export type SkeletonVariant = "default" | "text" | "circle" | "card";

const VARIANT_CLASSES: Record<SkeletonVariant, string> = {
  default: "rounded-xl",
  text: "h-4 rounded-md",
  circle: "rounded-full",
  card: "rounded-2xl border border-glass-border",
};

function Skeleton({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & {
  variant?: SkeletonVariant;
}) {
  return (
    <div
      data-slot="skeleton"
      data-variant={variant}
      className={cn(
        "animate-pulse bg-gradient-to-r from-foreground/[0.06] via-foreground/[0.13] to-foreground/[0.06]",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
