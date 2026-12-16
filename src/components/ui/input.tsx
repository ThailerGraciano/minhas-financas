import * as React from "react";

import { cn } from "@/lib/utils";

export type InputSize = "sm" | "default" | "lg";
export type InputState = "default" | "error" | "success";

export interface InputProps extends Omit<React.ComponentProps<"input">, "size"> {
  inputSize?: InputSize;
  state?: InputState;
}

const INPUT_SIZE_CLASSES: Record<InputSize, string> = {
  sm: "h-8 px-3 text-xs rounded-lg",
  default: "h-10 px-3.5 text-sm rounded-xl",
  lg: "h-11 px-4 text-base md:text-sm rounded-xl",
};

const INPUT_STATE_CLASSES: Record<InputState, string> = {
  default:
    "border-border hover:border-text-muted/60 hover:bg-surface-elevated/55 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
  error:
    "border-expense focus-visible:border-expense focus-visible:ring-3 focus-visible:ring-expense/25",
  success:
    "border-income focus-visible:border-income focus-visible:ring-3 focus-visible:ring-income/25",
};

function Input({
  className,
  type,
  inputSize = "default",
  state = "default",
  ...props
}: InputProps) {
  const effectiveState: InputState =
    props["aria-invalid"] === true || props["aria-invalid"] === "true" ? "error" : state;

  return (
    <input
      type={type}
      data-slot="input"
      data-state={effectiveState}
      className={cn(
        "w-full min-w-0 border bg-input font-medium text-foreground transition-[color,background-color,border-color,box-shadow] duration-180 outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-text-muted disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-expense aria-invalid:ring-3 aria-invalid:ring-expense/25",
        INPUT_SIZE_CLASSES[inputSize],
        INPUT_STATE_CLASSES[effectiveState],
        className,
      )}
      {...props}
    />
  );
}

export { Input };
