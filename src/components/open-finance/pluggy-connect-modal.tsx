"use client";

import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { ShieldCheck, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const PluggyConnect = dynamic(
  () => import("react-pluggy-connect").then((mod) => mod.PluggyConnect),
  { ssr: false },
);

export interface PluggyConnectModalProps {
  open: boolean;
  includeSandbox: boolean;
  updateItemId?: string | null;
  onSuccess: (itemId: string) => void | Promise<void>;
  onClose: () => void;
  onError?: (message: string) => void;
}

function PluggyConnectSession({
  includeSandbox,
  updateItemId,
  onSuccess,
  onClose,
  onError,
}: Omit<PluggyConnectModalProps, "open">) {
  const [connectToken, setConnectToken] = useState<string | null>(null);
  const [isFetchingToken, setIsFetchingToken] = useState(true);

  const onCloseRef = useRef(onClose);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onCloseRef.current = onClose;
    onErrorRef.current = onError;
  }, [onClose, onError]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function fetchConnectToken() {
      try {
        const res = await fetch("/api/connect-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updateItemId ? { itemId: updateItemId } : {}),
          signal: controller.signal,
        });

        const payload = (await res.json()) as { accessToken?: string; error?: string };

        if (!res.ok || !payload.accessToken) {
          throw new Error(payload.error || "Não foi possível iniciar a conexão com o Pluggy.");
        }

        if (!cancelled) {
          setConnectToken(payload.accessToken);
        }
      } catch (err) {
        if (controller.signal.aborted || cancelled) return;
        const message = err instanceof Error ? err.message : "Erro ao gerar token de conexão Pluggy.";
        onErrorRef.current?.(message);
        onCloseRef.current();
      } finally {
        if (!cancelled) {
          setIsFetchingToken(false);
        }
      }
    }

    void fetchConnectToken();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [updateItemId]);

  return (
    <>
      {isFetchingToken && !connectToken && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/75 backdrop-blur-sm p-4">
          <div className="surface-glass-elevated relative overflow-hidden w-full max-w-sm rounded-3xl p-6 text-center space-y-4">
            <div className="glass-rim-top" aria-hidden="true" />
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/14 border border-primary/30 text-primary">
              <LoadingSpinner size={24} />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                {updateItemId ? "Reconectando instituição..." : "Preparando Open Finance..."}
              </h3>
              <p className="text-xs text-text-secondary flex items-center justify-center gap-1.5">
                <ShieldCheck className="size-3.5 text-income" />
                Gerando sessão segura via Pluggy
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="text-text-secondary hover:text-foreground"
            >
              <X className="size-4" />
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {connectToken && (
        <PluggyConnect
          key={`${updateItemId ?? "new"}-${connectToken.slice(-10)}`}
          connectToken={connectToken}
          includeSandbox={includeSandbox}
          updateItem={updateItemId || undefined}
          language="pt"
          theme="dark"
          onSuccess={(data) => {
            void onSuccess(data.item.id);
          }}
          onError={(err) => {
            onError?.(err.message || "Falha ao conectar instituição financeira.");
          }}
          onLoadError={(err) => {
            onError?.(err.message || "Não foi possível carregar o widget do Pluggy.");
            onClose();
          }}
          onClose={() => {
            onClose();
          }}
        />
      )}
    </>
  );
}

export function PluggyConnectModal({
  open,
  includeSandbox,
  updateItemId,
  onSuccess,
  onClose,
  onError,
}: PluggyConnectModalProps) {
  if (!open) {
    return null;
  }

  return (
    <PluggyConnectSession
      key={updateItemId ?? "new"}
      includeSandbox={includeSandbox}
      updateItemId={updateItemId}
      onSuccess={onSuccess}
      onClose={onClose}
      onError={onError}
    />
  );
}
