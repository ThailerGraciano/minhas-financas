import { cn } from "@/lib/utils";
import type * as React from "react";

export interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  leading?: React.ReactNode;
  actions?: React.ReactNode;
  stackAt?: "sm" | "md" | "lg";
  className?: string;
}

const STACK_ROW_CLASSES: Record<NonNullable<PageHeaderProps["stackAt"]>, string> = {
  sm: "sm:flex-row sm:items-center sm:justify-between",
  md: "md:flex-row md:items-center md:justify-between",
  lg: "lg:flex-row lg:items-center lg:justify-between",
};

export function PageHeader({
  title,
  subtitle,
  badge,
  icon,
  leading,
  actions,
  stackAt = "sm",
  className,
}: PageHeaderProps) {
  return (
    <div className={cn("flex flex-col gap-3", STACK_ROW_CLASSES[stackAt], className)}>
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        {leading ? <div className="shrink-0">{leading}</div> : null}

        {icon ? (
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/14 text-primary">
            {icon}
          </div>
        ) : null}

        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-page-title text-foreground min-w-0">{title}</h1>
            {badge}
          </div>
          {subtitle ? <p className="text-subtitle">{subtitle}</p> : null}
        </div>
      </div>

      {actions ? (
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">{actions}</div>
      ) : null}
    </div>
  );
}
