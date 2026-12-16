import * as React from "react";

import { cn } from "@/lib/utils";

export type EmptyStateSurface = "base" | "glass" | "transparent";
export type EmptyStateSize = "sm" | "default" | "lg";

export interface EmptyStateProps extends React.ComponentProps<"div"> {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  surface?: EmptyStateSurface;
  size?: EmptyStateSize;
}

const SURFACE_CLASSES: Record<EmptyStateSurface, string> = {
  base: "surface-base rounded-2xl",
  glass: "surface-glass rounded-2xl relative overflow-hidden",
  transparent: "border border-dashed border-border/80 rounded-2xl bg-transparent",
};

const SIZE_CLASSES: Record<EmptyStateSize, string> = {
  sm: "px-4 py-6 gap-2.5",
  default: "px-6 py-10 gap-3.5",
  lg: "px-8 py-14 gap-4",
};

export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  surface = "glass",
  size = "default",
  className,
  children,
  ...props
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      data-surface={surface}
      data-size={size}
      className={cn(
        "flex flex-col items-center justify-center text-center",
        SURFACE_CLASSES[surface],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {surface === "glass" ? <div className="glass-rim-top" aria-hidden="true" /> : null}

      {icon ? (
        <div className="flex size-11 items-center justify-center rounded-2xl border border-glass-border-elevated bg-surface-elevated text-text-secondary shadow-xs">
          {icon}
        </div>
      ) : null}

      <div className="max-w-md space-y-1">
        <h3 className="text-section-title text-foreground">{title}</h3>
        {description ? <p className="text-subtitle text-text-secondary">{description}</p> : null}
      </div>

      {children}

      {(action || secondaryAction) ? (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  );
}
