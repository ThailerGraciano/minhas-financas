"use client";

import {
  getScopedOpenFinanceReviewData,
  syncScopedOpenFinanceTarget,
  type ScopedOpenFinanceReviewData,
} from "@/app/actions/open-finance";
import { OpenFinanceReviewQueue } from "@/components/open-finance/open-finance-review-queue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CreditCard, ExternalLink, Loader2, RefreshCw, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type RefObject } from "react";
import { toast } from "sonner";

export interface ScopedOpenFinanceTriggerProps {
  targetKind: "account" | "credit_card";
  targetId: number;
  targetName: string;
  pendingCount: number;
  institutionNames: string[];
  initialData?: ScopedOpenFinanceReviewData | null;
  triggerVariant?: "button" | "card-button" | "compact-outline";
  buttonLabel?: string;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

export function ScopedOpenFinanceTrigger({
  targetKind,
  targetId,
  targetName,
  pendingCount,
  institutionNames,
  initialData = null,
  triggerVariant = "button",
  buttonLabel,
  triggerRef,
}: ScopedOpenFinanceTriggerProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loadedData, setLoadedData] = useState<ScopedOpenFinanceReviewData | null>(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadScopedData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await getScopedOpenFinanceReviewData({ kind: targetKind, id: targetId });
      if (!data) {
        setLoadError("Não foi possível carregar os lançamentos do Open Finance para este item.");
        return;
      }
      setLoadedData(data);
    } catch {
      setLoadError("Erro ao carregar a fila de importação.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpen = () => {
    setOpen(true);
    void loadScopedData();
  };

  const handleSync = async (daysBack: number) => {
    const res = await syncScopedOpenFinanceTarget({
      kind: targetKind,
      id: targetId,
      daysBack,
    });
    if (!res.success) {
      toast.error(res.error);
      return;
    }

    toast.success(
      `Busca concluída (${daysBack}d): ${res.stagedNewCount} novos p/ revisão (${res.skippedExistingCount} já conhecidos).`,
    );
    await loadScopedData();
    router.refresh();
  };

  const handleAfterMutation = async () => {
    await loadScopedData();
    router.refresh();
  };

  const displayPending = loadedData ? loadedData.stagedCounts.pending : pendingCount;
  const resolvedInstitutions =
    loadedData && loadedData.links.length > 0
      ? Array.from(new Set(loadedData.links.map((l) => l.institutionName)))
      : institutionNames;

  const renderTriggerButton = () => {
    if (triggerVariant === "card-button") {
      return (
        <Button
          ref={triggerRef}
          type="button"
          variant="outline"
          size="sm"
          onClick={handleOpen}
          className="w-full rounded-full border-primary/35 bg-primary/10 hover:bg-primary/20 text-foreground justify-between px-3.5 h-9 text-xs cursor-pointer"
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            <RefreshCw className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="truncate">{buttonLabel || "Importar Open Finance"}</span>
          </span>
          <Badge
            className={
              displayPending > 0
                ? "bg-primary text-white border-0 text-[10px] px-1.5 py-0 shrink-0"
                : "bg-white/10 text-muted-foreground border-0 text-[10px] px-1.5 py-0 shrink-0"
            }
          >
            {displayPending > 0 ? `${displayPending} novo${displayPending === 1 ? "" : "s"}` : "Sincronizado"}
          </Badge>
        </Button>
      );
    }

    if (triggerVariant === "compact-outline") {
      return (
        <Button
          ref={triggerRef}
          type="button"
          variant="outline"
          size="sm"
          onClick={handleOpen}
          className="h-9 rounded-xl border-primary/35 bg-primary/10 hover:bg-primary/20 text-foreground gap-1.5 text-xs font-medium cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5 text-primary" />
          <span>{buttonLabel || "Importar Open Finance"}</span>
          {displayPending > 0 && (
            <Badge className="bg-primary text-white border-0 text-[10px] px-1.5 py-0 ml-0.5">{displayPending}</Badge>
          )}
        </Button>
      );
    }

    return (
      <Button
        ref={triggerRef}
        type="button"
        variant="default"
        size="sm"
        onClick={handleOpen}
        className="rounded-xl gap-1.5 text-xs font-semibold cursor-pointer"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        <span>{buttonLabel || "Importar Open Finance"}</span>
        {displayPending > 0 && (
          <Badge className="bg-white/20 text-white border-0 text-[10px] px-1.5 py-0 ml-0.5">{displayPending}</Badge>
        )}
      </Button>
    );
  };

  return (
    <>
      {renderTriggerButton()}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[96vw] max-w-[calc(100%-0.75rem)] sm:max-w-5xl max-h-[92vh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader className="pr-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
                {targetKind === "credit_card" ? (
                  <CreditCard className="w-5 h-5 text-primary shrink-0" />
                ) : (
                  <Wallet className="w-5 h-5 text-emerald-400 shrink-0" />
                )}
                <span className="truncate">Open Finance · {targetName}</span>
                {displayPending > 0 && (
                  <Badge className="bg-primary/20 text-primary border-primary/30 text-xs">
                    {displayPending} pendente{displayPending === 1 ? "" : "s"}
                  </Badge>
                )}
              </DialogTitle>

              <Link
                href="/import"
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
              >
                <span>Gerenciar vínculos</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            <DialogDescription className="flex flex-wrap items-center gap-1.5 text-xs pt-0.5">
              <span>Revise, renomeie e categorize antes de importar para {targetName}.</span>
              {resolvedInstitutions.map((inst) => (
                <Badge key={inst} variant="outline" className="text-[10px] border-white/15">
                  {inst}
                </Badge>
              ))}
            </DialogDescription>
          </DialogHeader>

          {isLoading && !loadedData ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-sm text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span>Carregando fila de revisão de {targetName}...</span>
            </div>
          ) : loadError ? (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300 space-y-2">
              <p>{loadError}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void loadScopedData()}>
                Tentar novamente
              </Button>
            </div>
          ) : loadedData ? (
            <OpenFinanceReviewQueue
              stagedTransactions={loadedData.stagedTransactions}
              stagedCounts={loadedData.stagedCounts}
              userCategories={loadedData.userCategories}
              userSubcategories={loadedData.userSubcategories}
              isConfigured={loadedData.isConfigured}
              tablesReady={loadedData.tablesReady}
              hasSyncableLinks={loadedData.links.length > 0}
              defaultFetchDays={7}
              gridMode="sheet"
              scopedTarget={{
                kind: targetKind,
                id: targetId,
                name: targetName,
              }}
              externalBusy={isLoading}
              onSync={handleSync}
              onAfterMutation={handleAfterMutation}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
