"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { TransactionFormDialog } from "./transaction-form-dialog";
import type { TransactionTab } from "./transaction-theme";

export interface TransactionModalContextValue {
  openTransactionModal: (tab?: TransactionTab) => void;
  closeTransactionModal: () => void;
  isOpen: boolean;
}

const TransactionModalContext = createContext<TransactionModalContextValue | null>(null);

export function TransactionModalProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [initialTab, setInitialTab] = useState<TransactionTab>("expense");

  const openTransactionModal = useCallback((tab: TransactionTab = "expense") => {
    setInitialTab(tab);
    setOpen(true);
  }, []);

  const closeTransactionModal = useCallback(() => {
    setOpen(false);
  }, []);

  const value = useMemo<TransactionModalContextValue>(
    () => ({
      openTransactionModal,
      closeTransactionModal,
      isOpen: open,
    }),
    [openTransactionModal, closeTransactionModal, open],
  );

  return (
    <TransactionModalContext.Provider value={value}>
      {children}
      <TransactionFormDialog open={open} onOpenChange={setOpen} initialTab={initialTab} />
    </TransactionModalContext.Provider>
  );
}

export function useTransactionModal(): TransactionModalContextValue {
  const context = useContext(TransactionModalContext);
  if (!context) {
    throw new Error("useTransactionModal must be used within a TransactionModalProvider");
  }
  return context;
}

export function useOptionalTransactionModal(): TransactionModalContextValue | null {
  return useContext(TransactionModalContext);
}
