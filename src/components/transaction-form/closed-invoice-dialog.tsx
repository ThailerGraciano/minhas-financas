import { type AccentColorConfig } from "@/components/transaction-theme";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import React from "react";

export interface ClosedInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accent: AccentColorConfig;
  onConfirm: () => void;
}

export const ClosedInvoiceDialog = React.memo(function ClosedInvoiceDialog({
  open,
  onOpenChange,
  accent,
  onConfirm,
}: ClosedInvoiceDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="z-[200]">
        <AlertDialogHeader>
          <AlertDialogTitle>Fatura já fechada</AlertDialogTitle>
          <AlertDialogDescription>
            A fatura selecionada para este cartão já atingiu o dia de fechamento. Deseja realizar o lançamento mesmo assim?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Voltar</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="font-semibold hover:brightness-110"
            style={{
              backgroundColor: accent.primary,
              color: accent.foreground,
              boxShadow: `0 6px 20px -6px ${accent.glow}`,
            }}
          >
            Lançar mesmo assim
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
});

