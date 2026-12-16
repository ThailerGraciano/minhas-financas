"use client";

import { cn } from "@/lib/utils";
import * as React from "react";

type InputSize = "sm" | "default" | "lg";
type InputState = "default" | "error" | "success";

interface CurrencyInputProps extends Omit<
  React.ComponentProps<"input">,
  "type" | "value" | "onChange" | "defaultValue" | "size"
> {
  /** The form field name — a hidden input with this name will hold the decimal value */
  name: string;
  /** Controlled decimal value (e.g. 12.50). If omitted, the component is uncontrolled. */
  value?: number;
  /** Default decimal value (uncontrolled initialization). */
  defaultValue?: number | string;
  /** Called with the new decimal value on every keystroke */
  onValueChange?: (value: number) => void;
  /** Hide the "R$ " prefix in the formatted display value */
  hidePrefix?: boolean;
  /** Standardized input height */
  inputSize?: InputSize;
  /** Visual validation state */
  state?: InputState;
}

const SIZE_CLASSES: Record<InputSize, string> = {
  sm: "h-8 px-3 text-xs rounded-lg",
  default: "h-10 px-3.5 text-sm rounded-xl",
  lg: "h-11 px-4 text-base md:text-sm rounded-xl",
};

const STATE_CLASSES: Record<InputState, string> = {
  default:
    "border-border hover:border-text-muted/60 hover:bg-surface-elevated/55 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
  error:
    "border-expense focus-visible:border-expense focus-visible:ring-3 focus-visible:ring-expense/25",
  success:
    "border-income focus-visible:border-income focus-visible:ring-3 focus-visible:ring-income/25",
};

/**
 * Currency input with a right-to-left filling mask (BRL).
 *
 * Typing "1" → R$ 0,01
 * Typing "2" → R$ 0,12
 * Typing "3" → R$ 1,23
 *
 * The hidden <input name={name}> always holds the decimal string (e.g. "1.23").
 */
function CurrencyInput({
  name,
  value: controlledValue,
  defaultValue,
  onValueChange,
  hidePrefix = false,
  inputSize = "default",
  state = "default",
  className,
  id,
  required,
  placeholder,
  ...props
}: CurrencyInputProps) {
  const [cents, setCents] = React.useState<number>(() => {
    if (controlledValue !== undefined) {
      return Math.round(controlledValue * 100);
    }
    if (defaultValue !== undefined) {
      return Math.round(Number(defaultValue) * 100);
    }
    return 0;
  });

  React.useEffect(() => {
    if (controlledValue !== undefined) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCents(Math.round(controlledValue * 100));
    }
  }, [controlledValue]);

  const currentCents = controlledValue !== undefined ? Math.round(controlledValue * 100) : cents;
  const decimalValue = currentCents / 100;
  const displayValue = formatBRL(currentCents, hidePrefix);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (props.onKeyDown) {
      props.onKeyDown(e);
      if (e.defaultPrevented) return;
    }

    if (e.key === "Tab" || e.key === "Enter" || e.key === "Escape" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
      return;
    }

    e.preventDefault();

    if (e.key === "Backspace") {
      const next = Math.trunc(currentCents / 10);
      updateValue(next === 0 ? 0 : next);
      return;
    }

    if (e.key === "Delete") {
      updateValue(0);
      return;
    }

    if (e.key === "-") {
      if (Object.is(currentCents, 0)) {
        updateValue(-0);
      } else if (Object.is(currentCents, -0)) {
        updateValue(0);
      } else {
        updateValue(currentCents * -1);
      }
      return;
    }

    if (/^[0-9]$/.test(e.key)) {
      const isNegative = currentCents < 0 || Object.is(currentCents, -0);
      const base = Math.abs(currentCents);
      if (base > 9_999_999_999) return;
      const next = (base * 10 + Number(e.key)) * (isNegative ? -1 : 1);
      updateValue(next);
    }
  };

  const updateValue = (newCents: number) => {
    setCents(newCents);
    onValueChange?.(newCents / 100);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, "");
    if (raw) {
      const parsed = Number(raw);
      if (!Number.isNaN(parsed)) {
        updateValue(parsed);
      }
    }
  };

  const isInvalid = (required && currentCents === 0) || props["aria-invalid"] === true || props["aria-invalid"] === "true";
  const effectiveState: InputState = isInvalid && state === "default" ? "error" : state;

  return (
    <>
      <input type="hidden" name={name} value={decimalValue.toFixed(2)} />
      <input
        {...props}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        data-slot="input"
        data-state={effectiveState}
        className={cn(
          "tabular-financial w-full min-w-0 border bg-input font-medium text-foreground transition-[color,background-color,border-color,box-shadow] duration-180 outline-none placeholder:text-text-muted disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-expense aria-invalid:ring-3 aria-invalid:ring-expense/25",
          SIZE_CLASSES[inputSize],
          STATE_CLASSES[effectiveState],
          className,
        )}
        value={currentCents === 0 ? "" : displayValue}
        placeholder={placeholder ?? "R$ 0,00"}
        onKeyDown={handleKeyDown}
        onChange={handleChange}
        required={required}
        {...(required && currentCents === 0 ? { "aria-invalid": true as const } : {})}
      />
    </>
  );
}

/** Format cents integer to BRL display string (e.g. 123 → "R$ 1,23" or "1,23") */
function formatBRL(cents: number, hidePrefix = false): string {
  const value = cents / 100;
  if (hidePrefix) {
    return value.toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export { CurrencyInput };
