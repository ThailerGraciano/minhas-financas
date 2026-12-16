import { GlassCard as BaseGlassCard, type GlassCardProps as BaseGlassCardProps } from "@/components/ui/glass-card";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import React from "react";
import { type TransactionFormField } from "./types";

export interface GlassCardProps extends Omit<BaseGlassCardProps, "level"> {
  children: React.ReactNode;
  elevated?: boolean;
}

export const GlassCard = React.memo(function GlassCard({
  children,
  elevated = false,
  ...props
}: GlassCardProps) {
  return (
    <BaseGlassCard level={elevated ? "elevated" : "glass"} {...props}>
      {children}
    </BaseGlassCard>
  );
});

export interface FieldProps {
  label: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  error?: string;
  required?: boolean;
  fieldName?: TransactionFormField;
}

export const Field = React.memo(function Field({
  label,
  children,
  className,
  error,
  required,
  fieldName,
}: FieldProps) {
  const renderedLabel =
    typeof label === "string" ? (
      <span>
        {label}
        {required ? (
          <span className="text-destructive ml-0.5" aria-hidden="true">
            *
          </span>
        ) : null}
      </span>
    ) : (
      label
    );

  return (
    <div data-field={fieldName} className={cn("flex flex-col gap-2", className)}>
      <Label className={cn("text-xs font-medium", error ? "text-destructive" : "text-muted-foreground")}>
        {renderedLabel}
      </Label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
});
