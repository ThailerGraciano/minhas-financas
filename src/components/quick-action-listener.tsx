"use client";

import { useTransactionModal } from "@/components/transaction-modal-provider";
import type { TransactionTab } from "@/components/transaction-theme";
import { Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

function QuickActionListenerInner() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { openTransactionModal } = useTransactionModal();

  const action = searchParams.get("action");

  useEffect(() => {
    if (!action) return;

    let targetTab: TransactionTab | null = null;
    if (action === "new-expense") targetTab = "expense";
    else if (action === "new-income") targetTab = "income";
    else if (action === "new-transfer") targetTab = "transfer";

    if (!targetTab) return;

    openTransactionModal(targetTab);

    const params = new URLSearchParams(searchParams.toString());
    params.delete("action");
    const nextQuery = params.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
  }, [action, openTransactionModal, pathname, router, searchParams]);

  return (
    <button
      type="button"
      onClick={() => openTransactionModal("expense")}
      aria-label="Nova transação"
      className="fixed bottom-20 right-4 z-40 md:hidden flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-lg shadow-primary/30 hover:brightness-110 active:scale-95 transition-[filter,transform] cursor-pointer"
    >
      <Plus className="h-6 w-6" />
    </button>
  );
}

export function QuickActionListener() {
  return (
    <Suspense fallback={null}>
      <QuickActionListenerInner />
    </Suspense>
  );
}

