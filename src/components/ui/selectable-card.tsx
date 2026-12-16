import { cn } from "@/lib/utils";
import React from "react";

export interface SelectableCardProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  selected?: boolean;
  layout?: "vertical" | "horizontal";
  activeAccent?: {
    primary: string;
    border: string;
    elevatedBg: string;
    glow?: string;
    subtleGlow?: string;
  };
}

export function SelectableCard({
  icon,
  title,
  subtitle,
  selected = false,
  layout = "vertical",
  activeAccent,
  className,
  style,
  onClick,
  onKeyDown,
  ...props
}: SelectableCardProps) {
  const dynamicStyle =
    selected && activeAccent
      ? {
          borderColor: activeAccent.border,
          background: `linear-gradient(145deg, ${activeAccent.elevatedBg} 0%, var(--glass-bg-elevated-fallback) 100%)`,
          boxShadow: activeAccent.glow
            ? `inset 0 1px 0 0 rgba(241, 242, 247, 0.16), 0 8px 24px -6px ${activeAccent.glow}`
            : "var(--glass-highlight-strong)",
          ...style,
        }
      : style;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (!e.defaultPrevented && onClick && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      e.currentTarget.click();
    }
  };

  return (
    <div
      role="radio"
      aria-checked={selected}
      tabIndex={0}
      data-selected={selected || undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={cn(
        "surface-glass-interactive relative flex rounded-2xl overflow-hidden outline-none",
        layout === "vertical" ? "flex-col p-3.5 sm:p-4" : "flex-row items-center p-3 gap-3",
        selected &&
          !activeAccent &&
          "border-glass-border-selected bg-primary/12 shadow-[inset_0_1px_0_rgba(241,242,247,0.16),var(--shadow-aurora-glow)]",
        className,
      )}
      style={dynamicStyle}
      {...props}
    >
      <div className="glass-rim-top" aria-hidden="true" />

      {/* Radio indicator */}
      <div
        className={cn(
          "absolute rounded-full border transition-colors duration-180 flex items-center justify-center",
          layout === "vertical" ? "top-3 right-3 size-4" : "right-3 top-1/2 -translate-y-1/2 size-4",
          selected
            ? !activeAccent && "border-primary bg-primary"
            : "border-border bg-surface",
        )}
        style={
          selected && activeAccent
            ? {
                borderColor: activeAccent.primary,
                backgroundColor: activeAccent.primary,
                boxShadow: `0 0 10px ${activeAccent.primary}`,
              }
            : undefined
        }
      >
        {selected && <div className="size-1.5 bg-background rounded-full" />}
      </div>

      {icon && (
        <div
          className={cn(
            "flex items-center justify-center rounded-xl transition-colors duration-200 border",
            layout === "vertical" ? "size-9 sm:size-10 mb-2.5 sm:mb-3" : "size-9 sm:size-10 shrink-0",
            selected
              ? !activeAccent && "text-primary bg-primary/15 border-primary/30"
              : "text-text-secondary bg-surface-elevated/80 border-glass-border",
          )}
          style={
            selected && activeAccent
              ? {
                  color: activeAccent.primary,
                  backgroundColor: "rgba(241, 242, 247, 0.08)",
                  borderColor: "rgba(241, 242, 247, 0.16)",
                  boxShadow: `inset 0 1px 0 rgba(241, 242, 247, 0.18), 0 0 12px ${activeAccent.subtleGlow || activeAccent.glow || "transparent"}`,
                }
              : undefined
          }
        >
          {icon}
        </div>
      )}

      <div className={cn("flex flex-col min-w-0", layout === "horizontal" && "flex-1 pr-6")}>
        <span
          className={cn(
            "font-semibold truncate leading-tight transition-colors text-sm",
            selected ? "text-foreground" : "text-foreground/80",
          )}
        >
          {title}
        </span>
        {subtitle && (
          <span className="text-xs text-text-secondary truncate mt-1">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
