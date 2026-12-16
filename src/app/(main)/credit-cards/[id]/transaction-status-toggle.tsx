"use client";

import { toggleTransactionStatus } from "@/app/actions/transactions";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { CheckCircle2, Circle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface TransactionStatusToggleProps {
  transactionId: number;
  initialStatus: string;
}

export function TransactionStatusToggle({ transactionId, initialStatus }: TransactionStatusToggleProps) {
  const [isPending, setIsPending] = useState(false);
  const [status, setStatus] = useState(initialStatus);

  const handleToggle = async () => {
    setIsPending(true);
    const result = await toggleTransactionStatus(transactionId, status);
    if (result.success && result.newStatus) {
      setStatus(result.newStatus);
    } else if (!result.success) {
      toast.error(result.error || "Erro ao alterar status da transação.");
    }
    setIsPending(false);
  };

  const isPaid = status === "paid";
  const tooltipLabel = isPaid ? "Marcar como pendente" : "Dar baixa";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={tooltipLabel}
          className={cn(
            "h-8 gap-1.5 px-1.5 sm:px-3",
            isPaid
              ? "text-income hover:text-income hover:bg-income-soft"
              : "text-text-secondary hover:text-foreground hover:bg-surface-interactive/60",
          )}
          onClick={handleToggle}
          isLoading={isPending}
          disabled={isPending}
        >
          {isPaid ? (
            <>
              <CheckCircle2 className="size-4" />
              <span className="hidden sm:inline">Pago</span>
            </>
          ) : (
            <>
              <Circle className="size-4" />
              <span className="hidden sm:inline">Pendente</span>
            </>
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tooltipLabel}</TooltipContent>
    </Tooltip>
  );
}
