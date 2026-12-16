"use client";

import * as React from "react";

import { Button, type buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { VariantProps } from "class-variance-authority";

export type IconButtonSize = "xs" | "sm" | "default" | "lg";

const SIZE_MAP: Record<IconButtonSize, NonNullable<VariantProps<typeof buttonVariants>["size"]>> = {
  xs: "icon-xs",
  sm: "icon-sm",
  default: "icon",
  lg: "icon-lg",
};

export interface IconButtonProps
  extends Omit<React.ComponentProps<typeof Button>, "size" | "aria-label"> {
  "aria-label": string;
  size?: IconButtonSize;
  tooltip?: React.ReactNode;
}

export function IconButton({
  "aria-label": ariaLabel,
  size = "default",
  variant = "ghost",
  tooltip,
  selected = false,
  isLoading = false,
  className,
  children,
  ...props
}: IconButtonProps) {
  const buttonNode = (
    <Button
      aria-label={ariaLabel}
      variant={variant}
      size={SIZE_MAP[size]}
      selected={selected}
      isLoading={isLoading}
      className={cn("shrink-0", className)}
      {...props}
    >
      {isLoading ? null : children}
    </Button>
  );

  if (!tooltip) {
    return buttonNode;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{buttonNode}</TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}
