"use client";

import { useTransactionModal } from "@/components/transaction-modal-provider";
import type { TransactionTab } from "@/components/transaction-theme";
import { IconButton } from "@/components/ui/icon-button";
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
    <IconButton
      type="button"
      variant="default"
      size="lg"
      onClick={() => openTransactionModal("expense")}
      aria-label="Nova transação"
      className="fixed bottom-20 right-4 z-40 md:hidden size-14 rounded-full shadow-[var(--shadow-aurora-glow),var(--shadow-elevation-2)]"
    >
      <Plus className="size-6" />
    </IconButton>
  );
}

export function QuickActionListener() {
  return (
    <Suspense fallback={null}>
      <QuickActionListenerInner />
    </Suspense>
  );
}
