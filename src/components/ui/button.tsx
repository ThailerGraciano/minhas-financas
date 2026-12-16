import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-xl bg-clip-padding text-sm font-medium whitespace-nowrap cursor-pointer transition-[color,background-color,border-color,box-shadow,transform,filter,opacity] duration-200 ease-out outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/25 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_6px_20px_-6px_rgba(167,139,250,0.55),inset_0_1px_0_rgba(255,255,255,0.28)] hover:brightness-110 data-[selected=true]:ring-2 data-[selected=true]:ring-ring/50",
        secondary:
          "bg-surface-interactive text-foreground border border-glass-border hover:bg-surface-interactive/85 hover:border-glass-border-elevated data-[selected=true]:border-glass-border-selected data-[selected=true]:bg-primary/15",
        glass:
          "surface-glass-interactive text-foreground hover:text-foreground",
        outline:
          "border border-border bg-transparent text-foreground hover:bg-surface-interactive/70 hover:border-glass-border-elevated data-[selected=true]:border-glass-border-selected data-[selected=true]:bg-primary/12",
        ghost:
          "bg-transparent text-text-secondary hover:bg-surface-interactive/60 hover:text-foreground aria-expanded:bg-surface-interactive/60 aria-expanded:text-foreground data-[selected=true]:bg-surface-interactive data-[selected=true]:text-foreground",
        destructive:
          "bg-expense-soft text-expense border border-expense-border hover:bg-expense/22 focus-visible:border-expense focus-visible:ring-expense/30",
        success:
          "bg-income-soft text-income border border-income-border hover:bg-income/22 focus-visible:border-income focus-visible:ring-income/30",
        link: "text-primary underline-offset-4 hover:text-aurora-periwinkle hover:underline",
      },
      size: {
        default:
          "h-10 gap-2 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-7 gap-1 rounded-lg px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-8 gap-1.5 rounded-lg px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 rounded-xl px-5 text-sm",
        icon: "size-10",
        "icon-xs": "size-7 rounded-lg [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8 rounded-lg [&_svg:not([class*='size-'])]:size-4",
        "icon-lg": "size-11 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  isLoading = false,
  selected = false,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    isLoading?: boolean;
    selected?: boolean;
  }) {
  if (asChild) {
    return (
      <Slot.Root
        data-slot="button"
        data-variant={variant}
        data-size={size}
        data-selected={selected || undefined}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      >
        {children}
      </Slot.Root>
    );
  }

  return (
    <button
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-selected={selected || undefined}
      aria-busy={isLoading || undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={props.disabled || isLoading}
      {...props}
    >
      {isLoading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export { Button, buttonVariants };
