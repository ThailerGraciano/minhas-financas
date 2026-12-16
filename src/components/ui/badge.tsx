import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full border border-transparent px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-[color,background-color,border-color,opacity] duration-180 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 aria-invalid:border-expense aria-invalid:ring-expense/25 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:brightness-110",
        secondary:
          "bg-surface-interactive text-foreground border-glass-border [a]:hover:bg-surface-interactive/80",
        destructive:
          "bg-expense-soft text-expense border-expense-border [a]:hover:bg-expense/22",
        expense:
          "bg-expense-soft text-expense border-expense-border [a]:hover:bg-expense/22",
        success:
          "bg-income-soft text-income border-income-border [a]:hover:bg-income/22",
        warning:
          "bg-warning-soft text-warning border-warning-border [a]:hover:bg-warning/22",
        info:
          "bg-info-soft text-info border-info-border [a]:hover:bg-info/22",
        lavender:
          "bg-primary/15 text-primary border-primary/30 [a]:hover:bg-primary/22",
        mint:
          "bg-aurora-mint/15 text-aurora-mint border-aurora-mint/30 [a]:hover:bg-aurora-mint/22",
        glass:
          "surface-glass text-foreground",
        outline:
          "border-border bg-transparent text-text-secondary [a]:hover:bg-surface-interactive/60 [a]:hover:text-foreground",
        ghost:
          "text-text-secondary hover:bg-surface-interactive/60 hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span";

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
