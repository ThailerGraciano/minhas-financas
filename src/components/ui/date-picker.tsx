"use client";

import { format, parse } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Calendar as CalendarIcon } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface DatePickerProps {
  id?: string;
  name?: string;
  defaultValue?: string; // Format: YYYY-MM-DD
  value?: string;
  onChange?: (date: string) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  required?: boolean;
  disabled?: boolean;
  state?: "default" | "error" | "success";
  className?: string;
  popoverContentClassName?: string;
}

export function DatePicker({
  id,
  name,
  defaultValue,
  value,
  onChange,
  onKeyDown,
  required,
  disabled,
  state = "default",
  className,
  popoverContentClassName,
}: DatePickerProps) {
  const isControlled = value !== undefined;

  const [internalDate, setInternalDate] = React.useState<Date | undefined>(
    defaultValue ? parse(defaultValue, "yyyy-MM-dd", new Date()) : undefined,
  );

  const date = isControlled ? (value ? parse(value, "yyyy-MM-dd", new Date()) : undefined) : internalDate;

  const handleSelect = (d: Date | undefined) => {
    if (d) {
      if (!isControlled) {
        setInternalDate(d);
      }
      if (onChange) {
        onChange(format(d, "yyyy-MM-dd"));
      }
    }
  };

  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "tabular-financial h-10 w-full justify-start rounded-xl border-border bg-input px-3.5 py-2 text-left text-sm font-medium hover:border-text-muted/60 hover:bg-surface-elevated/55",
              !date && "text-text-muted font-normal",
              state === "error" && "border-expense focus-visible:border-expense focus-visible:ring-expense/25",
              state === "success" && "border-income focus-visible:border-income focus-visible:ring-income/25",
              className,
            )}
            id={id}
            type="button"
            onKeyDown={onKeyDown}
            disabled={disabled}
          >
            <CalendarIcon className="size-4 text-text-secondary" />
            {date ? format(date, "dd/MM/yyyy") : <span>DD/MM/AAAA</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className={cn("w-auto p-0", popoverContentClassName)} align="start">
          <Calendar mode="single" selected={date} onSelect={handleSelect} initialFocus locale={ptBR} />
        </PopoverContent>
      </Popover>
      {name && <input type="hidden" name={name} value={date ? format(date, "yyyy-MM-dd") : ""} required={required} />}
    </>
  );
}
