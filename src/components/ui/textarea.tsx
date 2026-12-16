import * as React from "react";

import { cn } from "@/lib/utils";

export interface TextareaProps extends React.ComponentProps<"textarea"> {
  state?: "default" | "error" | "success";
}

function Textarea({ className, state = "default", ...props }: TextareaProps) {
  const effectiveState =
    props["aria-invalid"] === true || props["aria-invalid"] === "true" ? "error" : state;

  return (
    <textarea
      data-slot="textarea"
      data-state={effectiveState}
      className={cn(
        "flex field-sizing-content min-h-20 w-full rounded-xl border bg-input px-3.5 py-2.5 text-sm font-medium text-foreground transition-[color,background-color,border-color,box-shadow] duration-180 outline-none placeholder:text-text-muted disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-expense aria-invalid:ring-3 aria-invalid:ring-expense/25",
        effectiveState === "error"
          ? "border-expense focus-visible:border-expense focus-visible:ring-3 focus-visible:ring-expense/25"
          : effectiveState === "success"
            ? "border-income focus-visible:border-income focus-visible:ring-3 focus-visible:ring-income/25"
            : "border-border hover:border-text-muted/60 hover:bg-surface-elevated/55 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
