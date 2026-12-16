import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import * as React from "react";

interface LoadingSpinnerProps {
  className?: string;
  size?: number;
}

export function LoadingSpinner({ className, size = 24 }: LoadingSpinnerProps) {
  return <Loader2 className={cn("animate-spin text-primary", className)} size={size} />;
}

export type LoadingStateVariant = "inline" | "spinner" | "card" | "fullscreen";

export interface LoadingStateProps extends React.ComponentProps<"div"> {
  variant?: LoadingStateVariant;
  label?: string;
  description?: string;
  size?: number;
}

export function LoadingState({
  variant = "card",
  label = "Carregando dados...",
  description,
  size,
  className,
  ...props
}: LoadingStateProps) {
  if (variant === "inline") {
    return (
      <div
        role="status"
        aria-live="polite"
        data-slot="loading-state"
        className={cn("inline-flex items-center gap-2 text-sm text-text-secondary", className)}
        {...props}
      >
        <LoadingSpinner size={size ?? 16} />
        <span>{label}</span>
      </div>
    );
  }

  if (variant === "spinner") {
    return (
      <div
        role="status"
        aria-live="polite"
        data-slot="loading-state"
        className={cn("flex flex-col items-center justify-center gap-3 p-6 text-center", className)}
        {...props}
      >
        <div className="surface-glass flex size-12 items-center justify-center rounded-2xl">
          <LoadingSpinner size={size ?? 24} />
        </div>
        {label ? <p className="text-sm font-medium text-text-secondary">{label}</p> : null}
      </div>
    );
  }

  if (variant === "fullscreen") {
    return (
      <div
        role="status"
        aria-live="polite"
        data-slot="loading-state"
        className={cn("flex min-h-[60vh] w-full items-center justify-center p-6", className)}
        {...props}
      >
        <div className="surface-glass-elevated relative flex flex-col items-center gap-3 rounded-3xl px-8 py-7 text-center overflow-hidden">
          <div className="glass-rim-top" aria-hidden="true" />
          <div className="flex size-12 items-center justify-center rounded-2xl border border-primary/25 bg-primary/12">
            <LoadingSpinner size={size ?? 28} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">{label}</p>
            {description ? <p className="text-xs text-text-secondary">{description}</p> : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-slot="loading-state"
      className={cn(
        "surface-glass relative flex flex-col items-center justify-center gap-3 rounded-2xl p-8 text-center overflow-hidden",
        className,
      )}
      {...props}
    >
      <div className="glass-rim-top" aria-hidden="true" />
      <LoadingSpinner size={size ?? 32} />
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">{label}</p>
        {description ? <p className="text-xs text-text-secondary">{description}</p> : null}
      </div>
    </div>
  );
}

export function FullPageLoader() {
  return <LoadingState variant="fullscreen" label="Carregando..." description="Preparando seus dados financeiros" />;
}
