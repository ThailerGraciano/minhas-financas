"use client";

import {
  connectPluggyItem,
  disconnectOpenFinanceConnection,
  ensureOpenFinanceTables,
  inspectPluggyItemLive,
  syncAllOpenFinanceConnections,
  syncOpenFinanceConnection,
  testPluggyApiConnection,
  updateAccountLinkMapping,
  type LivePluggyInspectionData,
  type OpenFinanceAccountLinkView,
  type OpenFinanceConnectionView,
  type OpenFinanceOverviewData,
  type PluggyApiTestResult,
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Activity,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Copy,
  CreditCard,
  Database,
  Eye,
  KeyRound,
  Landmark,
  Link2,
  Loader2,
  PiggyBank,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Terminal,
  Trash2,
  TrendingUp,
  Unlink,
  Wallet,
  Webhook,
  Wrench,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

type HubTab = "connections" | "local" | "transactions" | "inspector";
type TxTypeFilter = "all" | "expense" | "income" | "credit_card_expense";

const subscribeNoop = () => () => {};

function useClientOrigin(): string {
  return useSyncExternalStore(
    subscribeNoop,
    () => (typeof window !== "undefined" ? window.location.origin : ""),
    () => "",
  );
}

function formatCurrency(value: string | number | null | undefined, currencyCode = "BRL"): string {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: currencyCode || "BRL",
    }).format(num);
  } catch {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(num);
  }
}

function formatDateBr(dateOnly: string | null | undefined): string {
  if (!dateOnly) return "—";
  const match = dateOnly.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const parsed = new Date(dateOnly);
  if (Number.isNaN(parsed.getTime())) return dateOnly;
  return format(parsed, "dd/MM/yyyy", { locale: ptBR });
}

function formatSyncTime(isoString: string | null | undefined): string {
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

function getLocalAccountTypeLabel(type: string): string {
  switch (type) {
    case "checking":
      return "Conta Corrente";
    case "savings":
      return "Poupança";
    case "wallet":
      return "Carteira";
    case "stash":
      return "Caixinha / Meta";
    case "food":
      return "Vale Alimentação";
    case "meal":
      return "Vale Refeição";
    default:
      return type;
  }
}

function getTransactionTypeMeta(type: string): { label: string; className: string } {
  switch (type) {
    case "income":
      return {
        label: "Receita",
        className: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
      };
    case "credit_card_expense":
      return {
        label: "Cartão",
        className: "bg-primary/15 text-primary border-primary/30",
      };
    default:
      return {
        label: "Despesa",
        className: "bg-rose-500/15 text-rose-400 border-rose-500/30",
      };
  }
}

function getSkipReasonLabel(reason?: string): string {
  switch (reason) {
    case "credit_card_credit_entry":
      return "Crédito/pagamento no cartão (evita duplicidade)";
    case "zero_amount":
      return "Valor zerado";
    case "invalid_date":
      return "Data inválida";
    default:
      return reason || "Ignorada";
  }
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

function EnvPill({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  return (
    <div
      className={
        ok
          ? "flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300"
          : "flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300"
      }
    >
      {ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
      <span className="font-mono font-semibold">{label}</span>
      {detail && <span className="opacity-80">· {detail}</span>}
    </div>
  );
}

export function OpenFinanceHub({ initialData }: { initialData: OpenFinanceOverviewData }) {
  const router = useRouter();
  const clientOrigin = useClientOrigin();

  const {
    diagnostics,
    tablesReady,
    missingTables,
    isConfigured,
    connections,
    localAccounts,
    localCreditCards,
    importedTransactions,
    totalImportedTransactions,
  } = initialData;

  const [activeTab, setActiveTab] = useState<HubTab>("connections");
  const [sandboxEnabled, setSandboxEnabled] = useState<boolean>(diagnostics.includeSandbox);

  // Widget / Connect state
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [updateItemId, setUpdateItemId] = useState<string | null>(null);
  const [isRegisteringItem, setIsRegisteringItem] = useState(false);

  // Manual Item ID Dialog
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [manualItemId, setManualItemId] = useState("");
  const [isConnectingManual, setIsConnectingManual] = useState(false);

  // Sync & DB setup state
  const [isEnsuringTables, setIsEnsuringTables] = useState(false);
  const [syncingConnectionId, setSyncingConnectionId] = useState<string | null>(null);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [updatingLinkId, setUpdatingLinkId] = useState<string | null>(null);

  // API diagnostic test state
  const [isTestingApi, setIsTestingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<PluggyApiTestResult | null>(null);

  // Live inspector state
  const [inspectorConnectionId, setInspectorConnectionId] = useState<string>(connections[0]?.id ?? "");
  const [inspectorDays, setInspectorDays] = useState<number>(30);
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectionError, setInspectionError] = useState<string | null>(null);
  const [inspectionData, setInspectionData] = useState<LivePluggyInspectionData | null>(null);

  // Imported transactions filters
  const [txSearch, setTxSearch] = useState("");
  const [txTypeFilter, setTxTypeFilter] = useState<TxTypeFilter>("all");

  // Disconnect modal state
  const [disconnectTarget, setDisconnectTarget] = useState<OpenFinanceConnectionView | null>(null);
  const [deleteRemoteItem, setDeleteRemoteItem] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  const effectiveInspectorConnectionId = useMemo(() => {
    if (connections.some((c) => c.id === inspectorConnectionId)) {
      return inspectorConnectionId;
    }
    return connections[0]?.id ?? "";
  }, [connections, inspectorConnectionId]);

  const webhookEndpointUrl = useMemo(() => {
    if (diagnostics.webhookUrl) {
      return diagnostics.webhookUrl;
    }
    if (clientOrigin) {
      return `${clientOrigin}/api/webhooks/pluggy`;
    }
    return "/api/webhooks/pluggy";
  }, [diagnostics.webhookUrl, clientOrigin]);

  const stats = useMemo(() => {
    const totalLinks = connections.reduce((acc, conn) => acc + conn.accountLinks.length, 0);
    const activeLinks = connections.reduce(
      (acc, conn) =>
        acc +
        conn.accountLinks.filter((l) => l.syncEnabled && (l.localAccountId !== null || l.localCreditCardId !== null))
          .length,
      0,
    );
    const latestSync =
      connections
        .map((c) => c.lastSyncedAt)
        .filter((v): v is string => Boolean(v))
        .sort()
        .at(-1) ?? null;

    return { totalLinks, activeLinks, latestSync };
  }, [connections]);

  const localLinkMap = useMemo(() => {
    const accountMap = new Map<number, { institutionName: string; externalName: string; syncEnabled: boolean }>();
    const cardMap = new Map<number, { institutionName: string; externalName: string; syncEnabled: boolean }>();

    for (const conn of connections) {
      for (const link of conn.accountLinks) {
        if (link.localAccountId !== null) {
          accountMap.set(link.localAccountId, {
            institutionName: conn.institutionName,
            externalName: link.externalAccountName,
            syncEnabled: link.syncEnabled,
          });
        }
        if (link.localCreditCardId !== null) {
          cardMap.set(link.localCreditCardId, {
            institutionName: conn.institutionName,
            externalName: link.externalAccountName,
            syncEnabled: link.syncEnabled,
          });
        }
      }
    }

    return { accountMap, cardMap };
  }, [connections]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return importedTransactions.filter((tx) => {
      if (txTypeFilter !== "all" && tx.type !== txTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        tx.categoryName.toLowerCase().includes(q) ||
        (tx.accountName ?? "").toLowerCase().includes(q) ||
        (tx.creditCardName ?? "").toLowerCase().includes(q) ||
        tx.competencyMonth.toLowerCase().includes(q) ||
        (tx.invoiceMonth ?? "").toLowerCase().includes(q)
      );
    });
  }, [importedTransactions, txSearch, txTypeFilter]);

  const previewCounts = useMemo(() => {
    if (!inspectionData) return { willImport: 0, alreadyImported: 0, willSkip: 0 };
    let willImport = 0;
    let alreadyImported = 0;
    let willSkip = 0;
    for (const tx of inspectionData.transactionsPreview) {
      if (tx.mappedAction === "will_import") willImport += 1;
      else if (tx.mappedAction === "already_imported") alreadyImported += 1;
      else willSkip += 1;
    }
    return { willImport, alreadyImported, willSkip };
  }, [inspectionData]);

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copiado!`);
    } catch {
      toast.error("Não foi possível copiar para a área de transferência.");
    }
  };

  const handleEnsureTables = async () => {
    setIsEnsuringTables(true);
    try {
      const res = await ensureOpenFinanceTables();
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Tabelas do Open Finance verificadas/criadas no banco com sucesso!");
      router.refresh();
    } finally {
      setIsEnsuringTables(false);
    }
  };

  const handleTestPluggyApi = async () => {
    setIsTestingApi(true);
    try {
      const res = await testPluggyApiConnection(sandboxEnabled);
      setApiTestResult(res);
      if (res.success) {
        toast.success(`API Pluggy OK (${res.latencyMs}ms) · ${res.totalConnectors} conectores disponíveis`);
      } else {
        toast.error(res.error);
      }
    } finally {
      setIsTestingApi(false);
    }
  };

  const handleOpenNewConnection = () => {
    if (!isConfigured) {
      toast.error("Configure PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET antes de conectar.");
      return;
    }
    if (!tablesReady) {
      toast.error("Crie as tabelas do Open Finance no banco antes de conectar uma instituição.");
      return;
    }
    setUpdateItemId(null);
    setWidgetOpen(true);
  };

  const handleOpenReconnect = (externalItemId: string) => {
    if (!isConfigured || !tablesReady) {
      toast.error("Verifique credenciais e tabelas do banco antes de reconectar.");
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
      setInspectorConnectionId(result.connectionId);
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
      setInspectorConnectionId(result.connectionId);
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

  const runLiveInspection = async (targetConnectionId: string, days: number = inspectorDays) => {
    if (!targetConnectionId) {
      toast.error("Selecione uma instituição conectada para inspecionar.");
      return;
    }

    setIsInspecting(true);
    setInspectionError(null);
    try {
      const res = await inspectPluggyItemLive(targetConnectionId, days);
      if (!res.success) {
        setInspectionError(res.error);
        toast.error(res.error);
        return;
      }
      setInspectionData(res.data);
      toast.success(`Inspeção ao vivo concluída (${res.data.accounts.length} contas, ${res.data.transactionsPreview.length} transações analisadas).`);
    } finally {
      setIsInspecting(false);
    }
  };

  const handleInspectFromConnectionCard = (connId: string) => {
    setInspectorConnectionId(connId);
    setActiveTab("inspector");
    void runLiveInspection(connId, inspectorDays);
  };

  const isBusy = isRegisteringItem || isSyncingAll || syncingConnectionId !== null || isEnsuringTables;

  return (
    <div className="flex flex-col space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Open Finance</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Central de integração, diagnóstico e testes da API Pluggy em produção e sandbox
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-muted-foreground cursor-pointer">
            <Switch checked={sandboxEnabled} onCheckedChange={setSandboxEnabled} disabled={isBusy} />
            <span>Incluir Sandbox</span>
          </label>

          <Button
            type="button"
            variant="outline"
            onClick={handleTestPluggyApi}
            disabled={!isConfigured || isTestingApi || isBusy}
            className="rounded-xl border-white/10 bg-white/[0.03] hover:bg-white/[0.08]"
          >
            {isTestingApi ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Activity className="w-4 h-4 mr-2 text-primary" />
            )}
            Testar API Pluggy
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => setManualDialogOpen(true)}
            disabled={!isConfigured || !tablesReady || isBusy}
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
              disabled={!isConfigured || !tablesReady || isBusy}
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
            disabled={!isConfigured || !tablesReady || isBusy}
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

      {/* Hero Summary + Env Diagnostics */}
      <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 sm:p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.12),0_8px_32px_rgba(0,0,0,0.4)] relative overflow-hidden space-y-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/15 border border-primary/30 text-primary">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base font-semibold text-foreground">Status da Integração Pluggy</span>
                {isConfigured && tablesReady ? (
                  <Badge className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    Pronta para uso
                  </Badge>
                ) : (
                  <Badge className="bg-amber-500/15 text-amber-400 border border-amber-500/30">
                    <AlertTriangle className="w-3 h-3 mr-1" />
                    Ação pendente
                  </Badge>
                )}
                <Badge variant="outline" className="border-white/15 bg-white/[0.04]">
                  NODE_ENV: {diagnostics.nodeEnv}
                </Badge>
                {diagnostics.includeSandbox ? (
                  <Badge variant="outline" className="border-primary/30 text-primary bg-primary/10">
                    Env Sandbox: Ativo
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-emerald-500/30 text-emerald-400 bg-emerald-500/10">
                    Env Sandbox: Produção
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Última sincronização: {formatSyncTime(stats.latestSync)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Instituições</p>
              <p className="text-xl font-bold text-foreground tabular-nums">{connections.length}</p>
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Contas Sync</p>
              <p className="text-xl font-bold text-foreground tabular-nums">
                {stats.activeLinks}/{stats.totalLinks}
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Locais (Contas/Cartões)</p>
              <p className="text-xl font-bold text-foreground tabular-nums">
                {localAccounts.length} / {localCreditCards.length}
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] px-4 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Tx Open Finance</p>
              <p className="text-xl font-bold text-emerald-400 tabular-nums">{totalImportedTransactions}</p>
            </div>
          </div>
        </div>

        {/* Readiness checklist pills + Webhook endpoint */}
        <div className="relative z-10 flex flex-col gap-3 pt-2 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-2">
            <EnvPill ok={diagnostics.hasClientId} label="PLUGGY_CLIENT_ID" detail={diagnostics.hasClientId ? "OK" : "Faltando"} />
            <EnvPill
              ok={diagnostics.hasClientSecret}
              label="PLUGGY_CLIENT_SECRET"
              detail={diagnostics.hasClientSecret ? "OK" : "Faltando"}
            />
            <EnvPill
              ok={diagnostics.hasWebhookSecret}
              label="PLUGGY_WEBHOOK_SECRET"
              detail={
                diagnostics.hasWebhookSecret
                  ? `${diagnostics.webhookSecretCount} segredo(s)`
                  : "Opcional em dev / Obrigatório em prod"
              }
            />
            <EnvPill
              ok={tablesReady}
              label="Banco (Migration 0014)"
              detail={tablesReady ? "Tabelas prontas" : `Faltando: ${missingTables.join(", ")}`}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-black/30 px-4 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Webhook className="h-4 w-4 text-primary shrink-0" />
              <span className="text-xs text-muted-foreground shrink-0">Endpoint Webhook:</span>
              <code className="text-xs font-mono text-foreground truncate">{webhookEndpointUrl}</code>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void copyText(webhookEndpointUrl, "URL do webhook")}
              className="h-7 px-2.5 text-xs shrink-0 self-end sm:self-auto"
            >
              <Copy className="w-3.5 h-3.5 mr-1.5" />
              Copiar URL
            </Button>
          </div>
        </div>
      </Card>

      {/* Server/DB Load Error Banner */}
      {initialData.loadError && (
        <Card className="bg-red-500/[0.08] backdrop-blur-xl border border-red-500/30 rounded-3xl p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                Erro ao consultar dados no servidor
              </h2>
              <p className="text-xs font-mono text-red-300 break-all">{initialData.loadError}</p>
            </div>
          </div>
        </Card>
      )}

      {/* Missing database tables alert */}
      {!tablesReady && (
        <Card className="bg-red-500/[0.08] backdrop-blur-xl border border-red-500/30 rounded-3xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Database className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Tabelas do Open Finance ainda não existem neste banco
                </h2>
                <p className="text-xs text-muted-foreground">
                  Faltando: <code className="text-red-300">{missingTables.join(", ")}</code>. Clique no botão ao lado para
                  criar as tabelas automaticamente (ou execute{" "}
                  <code className="text-foreground">npx tsx scripts/migrate-open-finance.ts</code>).
                </p>
              </div>
            </div>
            <Button
              type="button"
              onClick={handleEnsureTables}
              disabled={isEnsuringTables}
              className="shrink-0 rounded-xl bg-red-500 hover:bg-red-600 text-white font-semibold"
            >
              {isEnsuringTables ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Criando tabelas...
                </>
              ) : (
                <>
                  <Wrench className="w-4 h-4 mr-2" />
                  Criar Tabelas Agora
                </>
              )}
            </Button>
          </div>
        </Card>
      )}

      {/* Missing credentials guide */}
      {!isConfigured && (
        <Card className="bg-amber-500/[0.06] backdrop-blur-xl border border-amber-500/25 rounded-3xl p-5 sm:p-6 space-y-3">
          <div className="flex items-start gap-3">
            <Terminal className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-2 flex-1">
              <h2 className="text-base font-semibold text-foreground">Credenciais Pluggy ausentes neste ambiente</h2>
              <p className="text-xs text-muted-foreground">
                Configure as variáveis abaixo no painel do servidor (ou em <code className="bg-black/40 px-1 py-0.5 rounded">.env.local</code>):
              </p>
              <pre className="text-xs bg-black/60 border border-white/10 rounded-xl p-3 overflow-x-auto text-emerald-300">
{`PLUGGY_CLIENT_ID=seu_client_id
PLUGGY_CLIENT_SECRET=seu_client_secret
PLUGGY_INCLUDE_SANDBOX=false
PLUGGY_WEBHOOK_SECRET=whsec_...
PLUGGY_WEBHOOK_URL=https://seu-dominio.com/api/webhooks/pluggy`}
              </pre>
            </div>
          </div>
        </Card>
      )}

      {/* API Test Result Panel */}
      {apiTestResult && (
        <Card
          className={
            apiTestResult.success
              ? "bg-emerald-500/[0.05] backdrop-blur-xl border border-emerald-500/30 rounded-3xl p-5 space-y-4"
              : "bg-red-500/[0.06] backdrop-blur-xl border border-red-500/30 rounded-3xl p-5 space-y-2"
          }
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {apiTestResult.success ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : (
                <XCircle className="w-5 h-5 text-red-400" />
              )}
              <h3 className="text-sm font-semibold text-foreground">
                {apiTestResult.success
                  ? "Comunicação com API Pluggy validada com sucesso"
                  : "Falha no teste de comunicação com a API Pluggy"}
              </h3>
            </div>
            <Badge variant="outline" className="w-fit font-mono text-xs border-white/15">
              Latência: {apiTestResult.latencyMs} ms
            </Badge>
          </div>

          {apiTestResult.success ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span>
                  <strong className="text-emerald-400">Connect Token:</strong> Gerado com sucesso
                </span>
                <span>
                  <strong className="text-foreground">Total Conectores BR:</strong> {apiTestResult.totalConnectors}
                </span>
                <span>
                  <strong className="text-foreground">Open Finance:</strong> {apiTestResult.openFinanceConnectors}
                </span>
                <span>
                  <strong className="text-foreground">Sandbox:</strong> {apiTestResult.sandboxConnectors}
                </span>
              </div>

              {apiTestResult.sampleConnectors.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {apiTestResult.sampleConnectors.map((c) => (
                    <Badge
                      key={c.id}
                      variant="outline"
                      className="text-[11px] border-white/15 bg-black/30 font-normal"
                    >
                      <span className="font-semibold text-foreground mr-1.5">{c.name}</span>
                      <span className="text-muted-foreground">
                        #{c.id}
                        {c.isSandbox ? " · Sandbox" : c.isOpenFinance ? " · Open Finance" : ""}
                      </span>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-red-300">{apiTestResult.error}</p>
          )}
        </Card>
      )}

      {/* Main Control Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as HubTab)} className="space-y-5">
        <TabsList className="h-auto w-full sm:w-fit flex flex-wrap justify-start gap-1 p-1">
          <TabsTrigger value="connections" className="px-3.5 py-2 text-xs sm:text-sm">
            <Link2 className="w-4 h-4" />
            Instituições ({connections.length})
          </TabsTrigger>
          <TabsTrigger value="local" className="px-3.5 py-2 text-xs sm:text-sm">
            <Wallet className="w-4 h-4" />
            Contas &amp; Cartões ({localAccounts.length + localCreditCards.length})
          </TabsTrigger>
          <TabsTrigger value="transactions" className="px-3.5 py-2 text-xs sm:text-sm">
            <Receipt className="w-4 h-4" />
            Transações Importadas ({totalImportedTransactions})
          </TabsTrigger>
          <TabsTrigger value="inspector" className="px-3.5 py-2 text-xs sm:text-sm">
            <Eye className="w-4 h-4" />
            Inspetor Pluggy (Ao Vivo)
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Connections & Account Links */}
        <TabsContent value="connections" className="space-y-5">
          {connections.length === 0 ? (
            <Card className="bg-card/60 backdrop-blur-xl border border-dashed border-white/15 rounded-3xl p-8 sm:p-12 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 border border-primary/30 text-primary">
                <Link2 className="h-7 w-7" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h2 className="text-lg font-semibold text-foreground">Nenhuma instituição conectada</h2>
                <p className="text-sm text-muted-foreground">
                  Use <strong>Testar API Pluggy</strong> acima para confirmar suas credenciais, e clique em{" "}
                  <strong>Conectar Banco</strong> (ou <strong>Vincular Item ID</strong>) para iniciar a primeira
                  sincronização.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Button
                  type="button"
                  onClick={handleOpenNewConnection}
                  disabled={!isConfigured || !tablesReady || isBusy}
                  className="bg-primary hover:bg-primary/90 text-white rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Conectar Primeiro Banco
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setManualDialogOpen(true)}
                  disabled={!isConfigured || !tablesReady || isBusy}
                  className="rounded-xl border-white/10"
                >
                  <KeyRound className="w-4 h-4 mr-2" />
                  Vincular Item ID
                </Button>
              </div>
            </Card>
          ) : (
            connections.map((conn) => {
              const statusMeta = getStatusBadgeConfig(conn.status);
              const isSyncingThis = syncingConnectionId === conn.id;

              return (
                <Card
                  key={conn.id}
                  className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 sm:p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.08),0_8px_32px_rgba(0,0,0,0.35)] space-y-5"
                >
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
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
                          {conn.executionStatus && (
                            <Badge variant="outline" className="text-[10px] font-mono border-white/15">
                              {conn.executionStatus}
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span>Sincronizado: {formatSyncTime(conn.lastSyncedAt)}</span>
                          {conn.consentExpiresAt && (
                            <span>
                              Consentimento até{" "}
                              {format(parseISO(conn.consentExpiresAt), "dd/MM/yyyy", { locale: ptBR })}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void copyText(conn.externalItemId, "Item ID")}
                            className="inline-flex items-center gap-1 font-mono text-[11px] hover:text-foreground cursor-pointer"
                            title="Copiar Item ID completo"
                          >
                            <span>Item: {conn.externalItemId}</span>
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleInspectFromConnectionCard(conn.id)}
                        disabled={!isConfigured || isBusy}
                        className="rounded-xl border-white/10 bg-white/[0.03] hover:bg-white/[0.08]"
                      >
                        <Eye className="w-3.5 h-3.5 mr-1.5" />
                        Inspecionar Ao Vivo
                      </Button>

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
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Contas e Cartões Detectados ({conn.accountLinks.length})
                    </h4>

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
                                      {formatCurrency(link.lastKnownBalance, link.currencyCode)}
                                    </span>
                                    <span className="font-mono text-[10px] opacity-70">
                                      ID: {link.externalAccountId.slice(0, 10)}…
                                    </span>
                                  </div>
                                </div>
                              </div>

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
            })
          )}
        </TabsContent>

        {/* TAB 2: Local Accounts & Credit Cards */}
        <TabsContent value="local" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Wallet className="w-5 h-5 text-primary" />
                  <h2 className="text-base font-semibold text-foreground">
                    Contas Bancárias Locais ({localAccounts.length})
                  </h2>
                </div>
              </div>

              {localAccounts.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">Nenhuma conta local cadastrada ainda.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-white/10">
                      <TableHead>Conta</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Vínculo Open Finance</TableHead>
                      <TableHead className="text-right">Saldo Atual</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {localAccounts.map((acc) => {
                      const linked = localLinkMap.accountMap.get(acc.id);
                      return (
                        <TableRow key={acc.id}>
                          <TableCell className="font-medium text-foreground">{acc.name}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {getLocalAccountTypeLabel(acc.type)}
                          </TableCell>
                          <TableCell>
                            {linked ? (
                              <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">
                                {linked.institutionName} · {linked.externalName}
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] border-white/15 text-muted-foreground">
                                Manual
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(acc.currentBalance)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </Card>

            <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <CreditCard className="w-5 h-5 text-primary" />
                  <h2 className="text-base font-semibold text-foreground">
                    Cartões de Crédito Locais ({localCreditCards.length})
                  </h2>
                </div>
              </div>

              {localCreditCards.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">Nenhum cartão local cadastrado ainda.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="border-white/10">
                      <TableHead>Cartão</TableHead>
                      <TableHead>Ciclo</TableHead>
                      <TableHead>Vínculo Open Finance</TableHead>
                      <TableHead className="text-right">Limite</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {localCreditCards.map((card) => {
                      const linked = localLinkMap.cardMap.get(card.id);
                      return (
                        <TableRow key={card.id}>
                          <TableCell className="font-medium text-foreground">{card.name}</TableCell>
                          <TableCell className="text-xs text-muted-foreground tabular-nums">
                            Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                          </TableCell>
                          <TableCell>
                            {linked ? (
                              <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">
                                {linked.institutionName} · {linked.externalName}
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] border-white/15 text-muted-foreground">
                                Manual
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(card.creditLimit)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </Card>
          </div>
        </TabsContent>

        {/* TAB 3: Imported Pluggy Transactions */}
        <TabsContent value="transactions" className="space-y-4">
          <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">Transações Importadas via Pluggy</h2>
                <p className="text-xs text-muted-foreground">
                  Exibindo {filteredTransactions.length} de {totalImportedTransactions} registros com origem{" "}
                  <code className="bg-black/40 px-1 py-0.5 rounded">pluggy:*</code>
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Buscar descrição, categoria, conta..."
                    className="pl-9 h-9 w-full sm:w-64 text-xs"
                  />
                </div>

                <div className="flex items-center gap-1 flex-wrap">
                  {(
                    [
                      { id: "all", label: "Todas" },
                      { id: "expense", label: "Despesas" },
                      { id: "income", label: "Receitas" },
                      { id: "credit_card_expense", label: "Cartão" },
                    ] as const
                  ).map((opt) => (
                    <Button
                      key={opt.id}
                      type="button"
                      size="sm"
                      variant={txTypeFilter === opt.id ? "default" : "outline"}
                      onClick={() => setTxTypeFilter(opt.id)}
                      className="h-8 rounded-xl text-xs"
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            {filteredTransactions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-xs text-muted-foreground">
                Nenhuma transação importada pelo Open Finance encontrada com os filtros atuais.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-white/10">
                    <TableHead>Data</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Conta / Cartão</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Competência</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTransactions.map((tx) => {
                    const typeMeta = getTransactionTypeMeta(tx.type);
                    const hasInstallments =
                      tx.installmentCurrent !== null && tx.installmentTotal !== null && tx.installmentTotal > 1;
                    return (
                      <TableRow key={tx.id}>
                        <TableCell className="text-xs tabular-nums whitespace-nowrap">
                          <div>{formatDateBr(tx.launchDate)}</div>
                          {tx.dueDate !== tx.launchDate && (
                            <div className="text-[10px] text-muted-foreground">Venc. {formatDateBr(tx.dueDate)}</div>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[260px]">
                          <div className="font-medium text-foreground truncate flex items-center gap-1.5">
                            <span className="truncate">{tx.description}</span>
                            {hasInstallments && (
                              <Badge variant="outline" className="text-[10px] shrink-0 border-white/15">
                                {tx.installmentCurrent}/{tx.installmentTotal}
                              </Badge>
                            )}
                          </div>
                          {tx.observations && (
                            <div className="text-[10px] text-muted-foreground truncate">{tx.observations}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge className={`text-[10px] ${typeMeta.className}`}>{typeMeta.label}</Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {tx.creditCardName || tx.accountName || "—"}
                        </TableCell>
                        <TableCell className="text-xs">{tx.categoryName}</TableCell>
                        <TableCell className="text-xs font-mono">
                          <div>{tx.competencyMonth}</div>
                          {tx.invoiceMonth && (
                            <div className="text-[10px] text-muted-foreground">Fatura {tx.invoiceMonth}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              tx.status === "paid"
                                ? "text-[10px] border-emerald-500/30 text-emerald-400"
                                : "text-[10px] border-amber-500/30 text-amber-400"
                            }
                          >
                            {tx.status === "paid" ? "Efetivada" : "Pendente"}
                          </Badge>
                        </TableCell>
                        <TableCell
                          className={`text-right font-semibold tabular-nums whitespace-nowrap ${
                            tx.type === "income" ? "text-emerald-400" : "text-foreground"
                          }`}
                        >
                          {tx.type === "income" ? "+ " : "- "}
                          {formatCurrency(tx.amount)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>

        {/* TAB 4: Live Pluggy Inspector */}
        <TabsContent value="inspector" className="space-y-5">
          <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">Inspetor Pluggy em Tempo Real (Somente Leitura)</h2>
                <p className="text-xs text-muted-foreground">
                  Consulta diretamente a API da Pluggy para listar contas, saldos, caixinhas, faturas, empréstimos,
                  investimentos e simular como as transações serão classificadas antes de gravar no banco.
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <div className="w-56 space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Instituição conectada</Label>
                  <Select
                    value={effectiveInspectorConnectionId}
                    onValueChange={setInspectorConnectionId}
                    disabled={connections.length === 0 || isInspecting}
                  >
                    <SelectTrigger className="w-full h-9 text-xs">
                      <SelectValue placeholder="Selecione um banco..." />
                    </SelectTrigger>
                    <SelectContent>
                      {connections.map((conn) => (
                        <SelectItem key={conn.id} value={conn.id}>
                          {conn.institutionName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="w-32 space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Período</Label>
                  <Select
                    value={String(inspectorDays)}
                    onValueChange={(v) => setInspectorDays(Number.parseInt(v, 10))}
                    disabled={isInspecting}
                  >
                    <SelectTrigger className="w-full h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="15">15 dias</SelectItem>
                      <SelectItem value="30">30 dias</SelectItem>
                      <SelectItem value="60">60 dias</SelectItem>
                      <SelectItem value="90">90 dias</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Button
                  type="button"
                  onClick={() => void runLiveInspection(effectiveInspectorConnectionId, inspectorDays)}
                  disabled={!isConfigured || !effectiveInspectorConnectionId || isInspecting}
                  className="bg-primary hover:bg-primary/90 text-white rounded-xl h-9"
                >
                  {isInspecting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Consultando Pluggy...
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4 mr-2" />
                      Consultar API Pluggy
                    </>
                  )}
                </Button>
              </div>
            </div>

            {connections.length === 0 && (
              <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-muted-foreground">
                Conecte uma instituição na aba <strong>Instituições</strong> para inspecionar seus dados ao vivo.
              </div>
            )}

            {inspectionError && (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{inspectionError}</span>
              </div>
            )}
          </Card>

          {inspectionData && (
            <div className="space-y-5">
              {/* Item & Health */}
              <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-semibold text-foreground">{inspectionData.item.connectorName}</h3>
                    <Badge className={getStatusBadgeConfig(inspectionData.item.status).className}>
                      {inspectionData.item.status}
                    </Badge>
                    <Badge variant="outline" className="font-mono text-[10px] border-white/15">
                      {inspectionData.item.executionStatus}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] border-white/15">
                      Saúde: {inspectionData.item.healthStatus}
                    </Badge>
                    {inspectionData.item.isOpenFinance && (
                      <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">
                        Open Finance
                      </Badge>
                    )}
                    {inspectionData.item.isSandbox && (
                      <Badge className="bg-primary/15 text-primary border-primary/30 text-[10px]">Sandbox</Badge>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    Consultado: {formatSyncTime(inspectionData.inspectedAt)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-2xl bg-black/30 border border-white/[0.06] p-3">
                    <span className="text-muted-foreground block">Item ID / Conector</span>
                    <span className="font-mono text-foreground break-all">
                      {inspectionData.item.id} (#{inspectionData.item.connectorId})
                    </span>
                  </div>
                  <div className="rounded-2xl bg-black/30 border border-white/[0.06] p-3">
                    <span className="text-muted-foreground block">Última atualização no banco</span>
                    <span className="text-foreground">{formatSyncTime(inspectionData.item.lastUpdatedAt)}</span>
                  </div>
                  <div className="rounded-2xl bg-black/30 border border-white/[0.06] p-3">
                    <span className="text-muted-foreground block">Expiração do Consentimento</span>
                    <span className="text-foreground">
                      {inspectionData.item.consentExpiresAt
                        ? formatDateBr(inspectionData.item.consentExpiresAt)
                        : "Não informado"}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-black/30 border border-white/[0.06] p-3">
                    <span className="text-muted-foreground block">Próximo Auto-Sync Pluggy</span>
                    <span className="text-foreground">
                      {inspectionData.item.nextAutoSyncAt
                        ? formatSyncTime(inspectionData.item.nextAutoSyncAt)
                        : "Não agendado"}
                    </span>
                  </div>
                </div>
              </Card>

              {/* Accounts & Reserved Balances */}
              <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-4">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-primary" />
                  Contas &amp; Caixinhas Retornadas pela API ({inspectionData.accounts.length})
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {inspectionData.accounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="rounded-2xl border border-white/[0.08] bg-black/30 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-semibold text-sm text-foreground">{acc.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {acc.type} · {acc.subtype} · Nº {acc.number}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-bold text-foreground tabular-nums">
                            {formatCurrency(acc.balance, acc.currencyCode)}
                          </div>
                          <div className="text-[10px] font-mono text-muted-foreground">{acc.id.slice(0, 12)}…</div>
                        </div>
                      </div>

                      {acc.type === "CREDIT" && (
                        <div className="grid grid-cols-2 gap-2 text-xs rounded-xl bg-white/[0.03] p-2.5">
                          <div>
                            <span className="text-muted-foreground block">Limite total</span>
                            <span className="font-semibold tabular-nums">
                              {formatCurrency(acc.creditLimit, acc.currencyCode)}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Disponível</span>
                            <span className="font-semibold tabular-nums">
                              {formatCurrency(acc.availableCreditLimit, acc.currencyCode)}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Fechamento</span>
                            <span>{formatDateBr(acc.balanceCloseDate)}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">Vencimento</span>
                            <span>{formatDateBr(acc.balanceDueDate)}</span>
                          </div>
                        </div>
                      )}

                      {acc.reservedBalances.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                            <PiggyBank className="w-3.5 h-3.5 text-emerald-400" />
                            Caixinhas / Saldo Reservado ({acc.reservedBalances.length})
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {acc.reservedBalances.map((rb, idx) => (
                              <Badge
                                key={`${acc.id}-rb-${idx}`}
                                variant="outline"
                                className="text-xs border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                              >
                                {rb.name}: {formatCurrency(rb.amount, rb.currencyCode)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>

              {/* Credit Card Bills */}
              {(inspectionData.bills.items.length > 0 || inspectionData.bills.errors.length > 0) && (
                <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-primary" />
                    Faturas Oficiais (`fetchCreditCardBills`)
                  </h3>
                  {inspectionData.bills.errors.length > 0 && (
                    <p className="text-xs text-amber-300">{inspectionData.bills.errors.join(" | ")}</p>
                  )}
                  {inspectionData.bills.items.length > 0 && (
                    <Table>
                      <TableHeader>
                        <TableRow className="border-white/10">
                          <TableHead>Cartão</TableHead>
                          <TableHead>Fechamento</TableHead>
                          <TableHead>Vencimento</TableHead>
                          <TableHead>Pagamentos</TableHead>
                          <TableHead className="text-right">Mínimo</TableHead>
                          <TableHead className="text-right">Total Fatura</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {inspectionData.bills.items.map((bill) => (
                          <TableRow key={bill.id}>
                            <TableCell className="font-medium text-xs">{bill.accountName}</TableCell>
                            <TableCell className="text-xs">{formatDateBr(bill.billClosingDate)}</TableCell>
                            <TableCell className="text-xs">{formatDateBr(bill.dueDate)}</TableCell>
                            <TableCell className="text-xs">{bill.paymentsCount} registro(s)</TableCell>
                            <TableCell className="text-right text-xs tabular-nums">
                              {formatCurrency(bill.minimumPaymentAmount)}
                            </TableCell>
                            <TableCell className="text-right font-semibold text-xs tabular-nums">
                              {formatCurrency(bill.totalAmount)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </Card>
              )}

              {/* Loans & Investments */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Banknote className="w-4 h-4 text-primary" />
                    Empréstimos (`fetchLoans`) · {inspectionData.loans.items.length}
                  </h3>
                  {!inspectionData.loans.available ? (
                    <p className="text-xs text-muted-foreground">{inspectionData.loans.error}</p>
                  ) : inspectionData.loans.items.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Nenhum contrato de empréstimo retornado.</p>
                  ) : (
                    <div className="space-y-2">
                      {inspectionData.loans.items.map((loan) => (
                        <div key={loan.id} className="rounded-xl bg-black/30 border border-white/[0.06] p-3 text-xs flex justify-between gap-2">
                          <div>
                            <div className="font-semibold text-foreground">{loan.productName}</div>
                            <div className="text-muted-foreground">
                              Parcelas: {loan.paidInstallments ?? 0}/{loan.totalInstallments ?? "?"}
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="font-semibold">{formatCurrency(loan.outstandingBalance)}</div>
                            <div className="text-muted-foreground">Contrato: {formatCurrency(loan.contractAmount)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                    Investimentos (`fetchInvestments`) · {inspectionData.investments.items.length}
                  </h3>
                  {!inspectionData.investments.available ? (
                    <p className="text-xs text-muted-foreground">{inspectionData.investments.error}</p>
                  ) : inspectionData.investments.items.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Nenhum investimento retornado.</p>
                  ) : (
                    <div className="space-y-2">
                      {inspectionData.investments.items.map((inv) => (
                        <div key={inv.id} className="rounded-xl bg-black/30 border border-white/[0.06] p-3 text-xs flex justify-between gap-2">
                          <div>
                            <div className="font-semibold text-foreground">{inv.name}</div>
                            <div className="text-muted-foreground">
                              {inv.type}
                              {inv.subtype ? ` · ${inv.subtype}` : ""}
                            </div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="font-semibold">{formatCurrency(inv.balance)}</div>
                            {inv.amountProfit !== null && (
                              <div className="text-emerald-400">Lucro: {formatCurrency(inv.amountProfit)}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              {/* Live Transaction Mapping Preview */}
              <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Prévia de Mapeamento de Transações (últimos {inspectionData.daysBack} dias)
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                      Novas p/ importar: {previewCounts.willImport}
                    </Badge>
                    <Badge variant="outline" className="border-white/15">
                      Já importadas: {previewCounts.alreadyImported}
                    </Badge>
                    <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30">
                      Ignoradas: {previewCounts.willSkip}
                    </Badge>
                  </div>
                </div>

                {inspectionData.transactionsPreview.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Nenhuma transação encontrada na janela de {inspectionData.daysBack} dias.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="border-white/10">
                        <TableHead>Data</TableHead>
                        <TableHead>Conta</TableHead>
                        <TableHead>Descrição Pluggy</TableHead>
                        <TableHead>Categoria Pluggy</TableHead>
                        <TableHead>Ação no Sync</TableHead>
                        <TableHead>Destino Mapeado</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inspectionData.transactionsPreview.map((tx) => (
                        <TableRow key={tx.externalId}>
                          <TableCell className="text-xs tabular-nums whitespace-nowrap">
                            {formatDateBr(tx.date)}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{tx.accountName}</TableCell>
                          <TableCell className="text-xs max-w-[240px]">
                            <div className="font-medium text-foreground truncate">{tx.description}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {tx.rawType} · {tx.status}
                              {tx.installments ? ` · Parcela ${tx.installments}` : ""}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {tx.pluggyCategory || "—"}
                          </TableCell>
                          <TableCell>
                            {tx.mappedAction === "will_import" && (
                              <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">
                                Nova → Importará
                              </Badge>
                            )}
                            {tx.mappedAction === "already_imported" && (
                              <Badge variant="outline" className="text-[10px] border-white/15 text-muted-foreground">
                                Já importada
                              </Badge>
                            )}
                            {tx.mappedAction === "will_skip" && (
                              <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 text-[10px]">
                                Ignorada
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {tx.mappedAction === "will_skip" ? (
                              <span className="text-amber-300">{getSkipReasonLabel(tx.skipReason)}</span>
                            ) : (
                              <div>
                                <span>{tx.mappedCategoryName}</span>
                                <span className="text-[10px] text-muted-foreground block font-mono">
                                  {tx.mappedType} · Comp {tx.mappedCompetencyMonth}
                                  {tx.mappedInvoiceMonth ? ` · Fat ${tx.mappedInvoiceMonth}` : ""}
                                </span>
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right text-xs font-semibold tabular-nums whitespace-nowrap">
                            {formatCurrency(tx.rawAmount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Pluggy Connect Widget */}
      <PluggyConnectModal
        open={widgetOpen}
        includeSandbox={sandboxEnabled}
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

      {/* Manual Item ID Dialog */}
      <Dialog open={manualDialogOpen} onOpenChange={setManualDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl border-white/[0.12] bg-card/95 backdrop-blur-2xl">
          <DialogHeader>
            <DialogTitle>Vincular Item ID do Pluggy</DialogTitle>
            <DialogDescription>
              Útil para conexões feitas no <strong>Meu Pluggy</strong> ou criadas via API/Sandbox. Cole o{" "}
              <code className="text-xs">itemId</code> abaixo para registrar contas e sincronizar transações.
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
