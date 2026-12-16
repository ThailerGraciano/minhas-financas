"use client";

import { IconButton } from "@/components/ui/icon-button";
import { exportTransactionsToCSV } from "@/lib/utils/export";
import { Download } from "lucide-react";

interface ExportCSVButtonProps {
  transactions: {
    dueDate?: string;
    launchDate?: string;
    date?: string;
    description: string | null;
    amount: string | number;
    type: string;
    status: string;
    category?: { name: string } | null;
    subcategory?: { name: string } | null;
  }[];
  invoiceMonth: string;
  cardName: string;
}

export function ExportCSVButton({ transactions, invoiceMonth, cardName }: ExportCSVButtonProps) {
  return (
    <IconButton
      type="button"
      variant="outline"
      size="sm"
      aria-label="Exportar fatura em CSV"
      tooltip="Exportar CSV"
      onClick={() => exportTransactionsToCSV(transactions, invoiceMonth, cardName)}
    >
      <Download className="size-4" />
    </IconButton>
  );
}
