"use client";

import {
  connectPluggyItem,
  disconnectOpenFinanceConnection,
  syncAllOpenFinanceConnections,
  syncOpenFinanceConnection,
  updateAccountLinkMapping,
  type OpenFinanceAccountLinkView,
  type OpenFinanceConnectionView,
  type OpenFinanceOverviewData,
} from "@/app/actions/open-finance";
import { PluggyConnectModal } from "@/components/open-finance/pluggy-connect-modal";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { formatDistanceToNow, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Landmark,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  Unlink,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

function formatCurrency(value: string | number | null): string {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(num);
}

function formatSyncTime(isoString: string | null): string {
  if (!isoString) return "Nunca sincronizado";
  const parsed = parseISO(isoString);
  if (Number.isNaN(parsed.getTime())) return "—";
  return `${formatDistanceToNow(parsed, { addSuffix: true, locale: ptBR })} (${format(parsed, "dd/MM HH:mm")})`;
}

function getStatusBadgeConfig(status: string): {
  label: string;
  className: string;
  needsReconnect: boolean;
} {
  switch (status) {
    case "UPDATED":
      return {
        label: "Atualizado",
        className: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
        needsReconnect: false,
      };
    case "UPDATING":
      return {
        label: "Sincronizando",
        className: "bg-blue-500/15 text-blue-400 border-blue-500/30",
        needsReconnect: false,
      };
    case "LOGIN_ERROR":
      return {
        label: "Erro de autenticação",
        className: "bg-red-500/15 text-red-400 border-red-500/30",
        needsReconnect: true,
      };
    case "WAITING_USER_INPUT":
    case "WAITING_USER_ACTION":
      return {
        label: "Aguardando autorização",
        className: "bg-amber-500/15 text-amber-400 border-amber-500/30",
        needsReconnect: true,
      };
    case "OUTDATED":
      return {
        label: "Desatualizado",
        className: "bg-amber-500/15 text-amber-400 border-amber-500/30",
        needsReconnect: true,
      };
    case "DELETED":
      return {
        label: "Removido no Pluggy",
        className: "bg-muted text-muted-foreground border-white/10",
        needsReconnect: true,
      };
    default:
      return {
        label: status,
        className: "bg-white/10 text-foreground border-white/15",
        needsReconnect: false,
      };
  }
}

function getSubtypeLabel(type: string, subtype: string | null): string {
  if (type === "CREDIT" || subtype === "CREDIT_CARD") return "Cartão de Crédito";
  if (subtype === "SAVINGS_ACCOUNT") return "Poupança";
  if (subtype === "CHECKING_ACCOUNT") return "Conta Corrente";
  return "Conta Bancária";
}

function InstitutionAvatar({
  imageUrl,
  name,
  primaryColor,
}: {
  imageUrl: string | null;
  name: string;
  primaryColor: string | null;
}) {
  const [hasError, setHasError] = useState(false);
  const accentHex =
    primaryColor && /^[0-9a-fA-F]{6}$/.test(primaryColor.replace(/^#/, ""))
      ? `#${primaryColor.replace(/^#/, "")}`
      : undefined;

  if (!imageUrl || hasError) {
    return (
      <div
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/5 text-primary"
        style={accentHex ? { borderColor: `${accentHex}55`, color: accentHex } : undefined}
      >
        <Landmark className="h-6 w-6" />
      </div>
    );
  }

  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-white p-1.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageUrl}
        alt={name}
        className="h-full w-full object-contain"
        onError={() => setHasError(true)}
      />
    </div>
  );
}

export function OpenFinanceClientPage({ initialData }: { initialData: OpenFinanceOverviewData }) {
  const router = useRouter();
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [updateItemId, setUpdateItemId] = useState<string | null>(null);
  const [isRegisteringItem, setIsRegisteringItem] = useState(false);

  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [manualItemId, setManualItemId] = useState("");
  const [isConnectingManual, setIsConnectingManual] = useState(false);

  const [syncingConnectionId, setSyncingConnectionId] = useState<string | null>(null);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [updatingLinkId, setUpdatingLinkId] = useState<string | null>(null);

  const [disconnectTarget, setDisconnectTarget] = useState<OpenFinanceConnectionView | null>(null);
  const [deleteRemoteItem, setDeleteRemoteItem] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  const { isConfigured, includeSandbox, connections, localAccounts, localCreditCards } = initialData;

  const stats = useMemo(() => {
    const totalLinks = connections.reduce((acc, conn) => acc + conn.accountLinks.length, 0);
    const activeLinks = connections.reduce(
      (acc, conn) =>
        acc +
        conn.accountLinks.filter((l) => l.syncEnabled && (l.localAccountId !== null || l.localCreditCardId !== null))
          .length,
      0,
    );
    const latestSync = connections
      .map((c) => c.lastSyncedAt)
      .filter((v): v is string => Boolean(v))
      .sort()
      .at(-1) ?? null;

    return { totalLinks, activeLinks, latestSync };
  }, [connections]);

  const handleOpenNewConnection = () => {
    if (!isConfigured) {
      toast.error("Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET antes de conectar.");
      return;
    }
    setUpdateItemId(null);
    setWidgetOpen(true);
  };

  const handleOpenReconnect = (externalItemId: string) => {
    if (!isConfigured) {
      toast.error("Configure as credenciais do Pluggy primeiro.");
      return;
    }
    setUpdateItemId(externalItemId);
    setWidgetOpen(true);
  };

  const handleWidgetSuccess = async (itemId: string) => {
    setWidgetOpen(false);
    setUpdateItemId(null);
    setIsRegisteringItem(true);

    try {
      const toastId = toast.loading("Registrando conexão e importando lançamentos...");
      const result = await connectPluggyItem({ itemId, syncImmediately: true });
      toast.dismiss(toastId);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      const imported = result.syncSummary?.importedCount ?? 0;
      toast.success(
        `${result.institutionName} conectado! ${imported} ${imported === 1 ? "transação importada" : "transações importadas"}.`,
      );
      router.refresh();
    } finally {
      setIsRegisteringItem(false);
    }
  };

  const handleManualConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualItemId.trim();
    if (!trimmed) {
      toast.error("Informe o Item ID da Pluggy.");
      return;
    }

    setIsConnectingManual(true);
    try {
      const result = await connectPluggyItem({ itemId: trimmed, syncImmediately: true });
      if (!result.success) {
        toast.error(result.error);
        return;
      }

      const imported = result.syncSummary?.importedCount ?? 0;
      toast.success(
        `${result.institutionName} vinculado! ${imported} ${imported === 1 ? "transação importada" : "transações importadas"}.`,
      );
      setManualItemId("");
      setManualDialogOpen(false);
      router.refresh();
    } finally {
      setIsConnectingManual(false);
    }
  };

  const handleSyncConnection = async (conn: OpenFinanceConnectionView) => {
    setSyncingConnectionId(conn.id);
    try {
      const result = await syncOpenFinanceConnection(conn.id);
      if (!result.success) {
        toast.error(result.error);
        return;
      }

      const { importedCount, skippedExistingCount } = result.summary;
      toast.success(
        `${conn.institutionName}: ${importedCount} ${importedCount === 1 ? "nova transação" : "novas transações"} (${skippedExistingCount} já existentes).`,
      );
      router.refresh();
    } finally {
      setSyncingConnectionId(null);
    }
  };

  const handleSyncAll = async () => {
    setIsSyncingAll(true);
    try {
      const result = await syncAllOpenFinanceConnections();
      if (!result.success) {
        toast.error(result.error);
        return;
      }

      if (result.errors.length > 0) {
        toast.warning(
          `Sincronizado ${result.syncedConnections}/${result.totalConnections} bancos (${result.totalImported} novas transações). ${result.errors.length} com erro.`,
        );
      } else {
        toast.success(
          `${result.syncedConnections} ${result.syncedConnections === 1 ? "instituição sincronizada" : "instituições sincronizadas"}! ${result.totalImported} novas transações.`,
        );
      }
      router.refresh();
    } finally {
      setIsSyncingAll(false);
    }
  };

  const handleUpdateLink = async (
    link: OpenFinanceAccountLinkView,
    patch: Partial<{
      localAccountId: number | null;
      localCreditCardId: number | null;
      syncEnabled: boolean;
      syncBalance: boolean;
    }>,
  ) => {
    setUpdatingLinkId(link.id);
    try {
      const result = await updateAccountLinkMapping({
        linkId: link.id,
        localAccountId: patch.localAccountId !== undefined ? patch.localAccountId : link.localAccountId,
        localCreditCardId: patch.localCreditCardId !== undefined ? patch.localCreditCardId : link.localCreditCardId,
        syncEnabled: patch.syncEnabled !== undefined ? patch.syncEnabled : link.syncEnabled,
        syncBalance: patch.syncBalance !== undefined ? patch.syncBalance : link.syncBalance,
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success("Configuração da conta atualizada.");
      router.refresh();
    } finally {
      setUpdatingLinkId(null);
    }
  };

  const handleConfirmDisconnect = async () => {
    if (!disconnectTarget) return;
    setIsDisconnecting(true);
    try {
      const result = await disconnectOpenFinanceConnection(disconnectTarget.id, deleteRemoteItem);
      if (!result.success) {
        toast.error(result.error);
        return;
      }

      toast.success(`${disconnectTarget.institutionName} desconectado. Seus dados locais foram mantidos.`);
      setDisconnectTarget(null);
      setDeleteRemoteItem(false);
      router.refresh();
    } finally {
      setIsDisconnecting(false);
    }
  };

  const isBusy = isRegisteringItem || isSyncingAll || syncingConnectionId !== null;

  return (
    <div className="flex flex-col space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Open Finance</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Conecte bancos e cartões via Pluggy para sincronizar saldos e transações automaticamente
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setManualDialogOpen(true)}
            disabled={!isConfigured || isBusy}
            className="rounded-xl border-white/10 bg-white/[0.03] hover:bg-white/[0.08]"
          >
            <KeyRound className="w-4 h-4 mr-2" />
            Vincular Item ID
          </Button>

          {connections.length > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={handleSyncAll}
              disabled={!isConfigured || isBusy}
              className="rounded-xl border-white/10 bg-white/[0.03] hover:bg-white/[0.08]"
            >
              {isSyncingAll ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4 mr-2" />
              )}
              Sincronizar Tudo
            </Button>
          )}

          <Button
            type="button"
            onClick={handleOpenNewConnection}
            disabled={!isConfigured || isBusy}
            className="bg-primary hover:bg-primary/90 text-white rounded-xl px-4 py-2 text-sm font-semibold shadow-sm cursor-pointer"
          >
            {isRegisteringItem ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Plus className="w-4 h-4 mr-2" />
            )}
            Conectar Banco
          </Button>
        </div>
      </div>

      {/* Hero Summary Card */}
      <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 sm:p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.12),0_8px_32px_rgba(0,0,0,0.4)] relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/15 border border-primary/30 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base font-semibold text-foreground">Integração Pluggy</span>
                {isConfigured ? (
                  <Badge className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    API Configurada
                  </Badge>
                ) : (
                  <Badge className="bg-amber-500/15 text-amber-400 border border-amber-500/30">
                    <AlertTriangle className="w-3 h-3 mr-1" />
                    Credenciais Pendentes
                  </Badge>
                )}
                {isConfigured && includeSandbox && (
                  <Badge variant="outline" className="border-primary/30 text-primary bg-primary/10">
                    Modo Sandbox Ativo
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Última sincronização: {formatSyncTime(stats.latestSync)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-6">
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Instituições</p>
              <p className="text-xl font-bold text-foreground tabular-nums">{connections.length}</p>
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Contas Ativas</p>
              <p className="text-xl font-bold text-foreground tabular-nums">
                {stats.activeLinks}/{stats.totalLinks}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-2xl bg-white/[0.03] border border-white/[0.06] px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Deduplicação</p>
              <p className="text-sm font-semibold text-emerald-400 mt-1">Ativa (importHash)</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Setup Guide when credentials are missing */}
      {!isConfigured && (
        <Card className="bg-amber-500/[0.06] backdrop-blur-xl border border-amber-500/25 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <Terminal className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-2 flex-1">
              <h2 className="text-base font-semibold text-foreground">Configure suas credenciais Pluggy</h2>
              <p className="text-sm text-muted-foreground">
                Para conectar seus bancos pelo widget ou via <strong>Meu Pluggy</strong> (gratuito para uso pessoal),
                adicione suas credenciais no arquivo <code className="text-xs bg-black/40 px-1.5 py-0.5 rounded">.env.local</code>{" "}
                e aplique a migration do banco:
              </p>
              <pre className="text-xs bg-black/60 border border-white/10 rounded-xl p-3 overflow-x-auto text-emerald-300">
{`PLUGGY_CLIENT_ID=seu_client_id
PLUGGY_CLIENT_SECRET=seu_client_secret
PLUGGY_INCLUDE_SANDBOX=true
# Opcional para atualizações automáticas via webhook:
# PLUGGY_WEBHOOK_SECRET=whsec_...
# PLUGGY_WEBHOOK_URL=https://seu-dominio.com/api/webhooks/pluggy`}
              </pre>
              <p className="text-xs text-muted-foreground">
                Migration do banco:{" "}
                <code className="bg-black/40 px-1.5 py-0.5 rounded text-foreground">
                  npx tsx scripts/migrate-open-finance.ts
                </code>
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Empty State */}
      {isConfigured && connections.length === 0 && (
        <Card className="bg-card/60 backdrop-blur-xl border border-dashed border-white/15 rounded-3xl p-8 sm:p-12 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 border border-primary/30 text-primary">
            <Link2 className="h-7 w-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="text-lg font-semibold text-foreground">Nenhuma instituição conectada</h2>
            <p className="text-sm text-muted-foreground">
              Clique em <strong>Conectar Banco</strong> para autenticar sua conta no Open Finance pelo widget Pluggy, ou
              use <strong>Vincular Item ID</strong> caso já tenha conectado suas contas no Meu Pluggy.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button
              type="button"
              onClick={handleOpenNewConnection}
              className="bg-primary hover:bg-primary/90 text-white rounded-xl cursor-pointer"
            >
              <Plus className="w-4 h-4 mr-2" />
              Conectar Primeiro Banco
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setManualDialogOpen(true)}
              className="rounded-xl border-white/10"
            >
              <KeyRound className="w-4 h-4 mr-2" />
              Vincular Item ID (Meu Pluggy)
            </Button>
          </div>
        </Card>
      )}

      {/* Connected Institutions List */}
      <div className="space-y-5">
        {connections.map((conn) => {
          const statusMeta = getStatusBadgeConfig(conn.status);
          const isSyncingThis = syncingConnectionId === conn.id;

          return (
            <Card
              key={conn.id}
              className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 sm:p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.08),0_8px_32px_rgba(0,0,0,0.35)] space-y-5"
            >
              {/* Connection Header */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-4">
                  <InstitutionAvatar
                    imageUrl={conn.institutionImageUrl}
                    name={conn.institutionName}
                    primaryColor={conn.institutionPrimaryColor}
                  />
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-lg font-bold text-foreground truncate">{conn.institutionName}</h3>
                      <Badge className={statusMeta.className}>{statusMeta.label}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>Sincronizado: {formatSyncTime(conn.lastSyncedAt)}</span>
                      {conn.consentExpiresAt && (
                        <span>
                          Consentimento até {format(parseISO(conn.consentExpiresAt), "dd/MM/yyyy", { locale: ptBR })}
                        </span>
                      )}
                      <span className="font-mono text-[11px] opacity-70">Item: {conn.externalItemId.slice(0, 8)}…</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleSyncConnection(conn)}
                    disabled={!isConfigured || isBusy}
                    className="rounded-xl border-white/10 bg-white/[0.03] hover:bg-white/[0.08]"
                  >
                    {isSyncingThis ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    Sincronizar
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant={statusMeta.needsReconnect ? "default" : "outline"}
                    onClick={() => handleOpenReconnect(conn.externalItemId)}
                    disabled={!isConfigured || isBusy}
                    className={
                      statusMeta.needsReconnect
                        ? "rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-semibold"
                        : "rounded-xl border-white/10 bg-white/[0.03] hover:bg-white/[0.08]"
                    }
                  >
                    <Link2 className="w-3.5 h-3.5 mr-1.5" />
                    Reconectar
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setDeleteRemoteItem(false);
                      setDisconnectTarget(conn);
                    }}
                    disabled={isBusy}
                    className="rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    Desconectar
                  </Button>
                </div>
              </div>

              {conn.lastErrorMessage && (
                <div className="rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-xs text-red-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{conn.lastErrorMessage}</span>
                </div>
              )}

              {/* Linked External Accounts */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Contas e Cartões Detectados ({conn.accountLinks.length})
                  </h4>
                </div>

                {conn.accountLinks.length === 0 ? (
                  <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-xs text-muted-foreground">
                    Nenhuma conta ou cartão encontrado nesta instituição ainda. Tente sincronizar novamente.
                  </div>
                ) : (
                  <div className="grid gap-3">
                    {conn.accountLinks.map((link) => {
                      const isCredit = link.externalAccountType === "CREDIT";
                      const currentSelectedValue = isCredit
                        ? link.localCreditCardId !== null
                          ? String(link.localCreditCardId)
                          : "none"
                        : link.localAccountId !== null
                          ? String(link.localAccountId)
                          : "none";

                      const isUpdatingThisLink = updatingLinkId === link.id;

                      return (
                        <div
                          key={link.id}
                          className="rounded-2xl border border-white/[0.08] bg-black/30 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
                        >
                          {/* External account details */}
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] border border-white/10 text-primary">
                              {isCredit ? <CreditCard className="w-5 h-5" /> : <Wallet className="w-5 h-5" />}
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm text-foreground truncate">
                                  {link.externalAccountName}
                                </span>
                                <Badge variant="outline" className="text-[10px] border-white/15 bg-white/[0.04]">
                                  {getSubtypeLabel(link.externalAccountType, link.externalAccountSubtype)}
                                </Badge>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                {link.externalAccountNumber && <span>Nº {link.externalAccountNumber}</span>}
                                <span className="font-medium text-foreground/90 tabular-nums">
                                  {isCredit ? "Fatura/Saldo atual: " : "Saldo no banco: "}
                                  {formatCurrency(link.lastKnownBalance)}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Mapping & toggles */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-4 shrink-0">
                            <div className="w-full sm:w-64 space-y-1">
                              <Label className="text-[11px] text-muted-foreground">
                                {isCredit ? "Cartão local vinculado" : "Conta local vinculada"}
                              </Label>
                              <Select
                                value={currentSelectedValue}
                                disabled={isUpdatingThisLink}
                                onValueChange={(value) => {
                                  const numericId = value === "none" ? null : Number.parseInt(value, 10);
                                  if (isCredit) {
                                    void handleUpdateLink(link, {
                                      localCreditCardId: numericId,
                                      localAccountId: null,
                                    });
                                  } else {
                                    void handleUpdateLink(link, {
                                      localAccountId: numericId,
                                      localCreditCardId: null,
                                    });
                                  }
                                }}
                              >
                                <SelectTrigger className="w-full h-9 text-xs">
                                  <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">Sem vínculo (ignorar)</SelectItem>
                                  {isCredit
                                    ? localCreditCards.map((card) => (
                                        <SelectItem key={card.id} value={String(card.id)}>
                                          {card.name}
                                        </SelectItem>
                                      ))
                                    : localAccounts.map((acc) => (
                                        <SelectItem key={acc.id} value={String(acc.id)}>
                                          {acc.name}
                                        </SelectItem>
                                      ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="flex items-center gap-5 pt-1 sm:pt-4">
                              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                                <Switch
                                  checked={link.syncEnabled}
                                  disabled={isUpdatingThisLink}
                                  onCheckedChange={(checked) => {
                                    void handleUpdateLink(link, { syncEnabled: checked });
                                  }}
                                />
                                <span>Transações</span>
                              </label>

                              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                                <Switch
                                  checked={link.syncBalance}
                                  disabled={isUpdatingThisLink}
                                  onCheckedChange={(checked) => {
                                    void handleUpdateLink(link, { syncBalance: checked });
                                  }}
                                />
                                <span>{isCredit ? "Limite" : "Saldo"}</span>
                              </label>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Pluggy Connect Widget */}
      <PluggyConnectModal
        open={widgetOpen}
        includeSandbox={includeSandbox}
        updateItemId={updateItemId}
        onSuccess={handleWidgetSuccess}
        onClose={() => {
          setWidgetOpen(false);
          setUpdateItemId(null);
        }}
        onError={(message) => {
          toast.error(message);
        }}
      />

      {/* Manual Item ID Dialog (Meu Pluggy / Existing Item) */}
      <Dialog open={manualDialogOpen} onOpenChange={setManualDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl border-white/[0.12] bg-card/95 backdrop-blur-2xl">
          <DialogHeader>
            <DialogTitle>Vincular Item ID do Pluggy</DialogTitle>
            <DialogDescription>
              Útil para conexões feitas no <strong>Meu Pluggy</strong> ou criadas via API/Sandbox. Cole o{" "}
              <code className="text-xs">itemId</code> abaixo para importar contas e transações.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleManualConnect} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="pluggy-item-id">Item ID</Label>
              <Input
                id="pluggy-item-id"
                placeholder="ex: 4e8f7c3a-12b4-4d9a-8a1e-..."
                value={manualItemId}
                onChange={(e) => setManualItemId(e.target.value)}
                disabled={isConnectingManual}
                className="font-mono text-sm"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setManualDialogOpen(false)}
                disabled={isConnectingManual}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isConnectingManual || !manualItemId.trim()}>
                {isConnectingManual ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Conectando...
                  </>
                ) : (
                  "Vincular e Sincronizar"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Disconnect Confirmation */}
      <AlertDialog
        open={disconnectTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isDisconnecting) {
            setDisconnectTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Unlink className="w-5 h-5 text-destructive" />
              Desconectar {disconnectTarget?.institutionName}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              A sincronização automática desta instituição será interrompida. Suas contas, cartões e transações já
              importadas permanecerão preservadas no Minhas Finanças.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-sm cursor-pointer">
            <div className="space-y-0.5">
              <span className="font-medium text-foreground block">Remover também da Pluggy</span>
              <span className="text-xs text-muted-foreground block">
                Revoga o item diretamente na API da Pluggy além de desvincular localmente
              </span>
            </div>
            <Switch checked={deleteRemoteItem} onCheckedChange={setDeleteRemoteItem} disabled={isDisconnecting} />
          </label>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDisconnecting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDisconnect();
              }}
              disabled={isDisconnecting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDisconnecting ? "Desconectando..." : "Desconectar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
