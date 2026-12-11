"use client";

import {
  connectPluggyItem,
  disconnectOpenFinanceConnection,
  ensureOpenFinanceTables,
  inspectPluggyItemLive,
  rollbackPluggyImportedData,
  syncAllOpenFinanceConnections,
  syncOpenFinanceConnection,
  testPluggyApiConnection,
  updateAccountLinkMapping,
  type LivePluggyInspectionData,
  type OpenFinanceAccountLinkView,
  type OpenFinanceConnectionView,
  type OpenFinanceOverviewData,
  type PluggyApiTestResult,
  type RollbackCandidateView,
} from "@/app/actions/open-finance";
import { OpenFinanceReviewQueue } from "@/components/open-finance/open-finance-review-queue";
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
  PlugZap,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Terminal,
  Trash2,
  TrendingUp,
  Unlink,
  Wallet,
  Wrench,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { toast } from "sonner";

type HubTab = "review" | "connections" | "imported" | "diagnostics";
type ImportedTxTypeFilter = "all" | "income" | "expense" | "credit_card_expense";

const emptySubscribe = () => () => {};

function useClientOrigin(): string {
  return useSyncExternalStore(
    emptySubscribe,
    () => (typeof window !== "undefined" ? window.location.origin : ""),
    () => "",
  );
}

function formatCurrency(value: string | number | null | undefined, currencyCode: string = "BRL"): string {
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
    loadError,
    diagnostics,
    tablesReady,
    missingTables,
    isConfigured,
    connections,
    localAccounts,
    localCreditCards,
    userCategories,
    userSubcategories,
    stagedTransactions,
    stagedCounts,
    rollbackCandidates,
    autoCreatedOpenFinanceCategoriesCount,
    importedTransactions,
    totalImportedTransactions,
  } = initialData;

  const [activeTab, setActiveTab] = useState<HubTab>("review");
  const [sandboxEnabled, setSandboxEnabled] = useState<boolean>(diagnostics.includeSandbox);

  // Connect / Manual Item ID state
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [updateItemId, setUpdateItemId] = useState<string | null>(null);
  const [isRegisteringItem, setIsRegisteringItem] = useState(false);
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [manualItemId, setManualItemId] = useState("");
  const [isConnectingManual, setIsConnectingManual] = useState(false);

  // Sync & DB setup state
  const [isEnsuringTables, setIsEnsuringTables] = useState(false);
  const [syncingConnectionId, setSyncingConnectionId] = useState<string | null>(null);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [updatingLinkId, setUpdatingLinkId] = useState<string | null>(null);

  // Rollback modal state
  const [rollbackDialogOpen, setRollbackDialogOpen] = useState(false);
  const [rollbackDeleteTxs, setRollbackDeleteTxs] = useState<boolean>(true);
  const [rollbackDeleteCategories, setRollbackDeleteCategories] = useState<boolean>(true);
  const [rollbackSelectedCardIds, setRollbackSelectedCardIds] = useState<number[]>([]);
  const [rollbackSelectedAccountIds, setRollbackSelectedAccountIds] = useState<number[]>([]);
  const [isRollingBack, setIsRollingBack] = useState(false);

  // Imported transactions filters
  const [txSearch, setTxSearch] = useState("");
  const [txTypeFilter, setTxTypeFilter] = useState<ImportedTxTypeFilter>("all");

  // API diagnostic & live inspector state
  const [isTestingApi, setIsTestingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<PluggyApiTestResult | null>(null);
  const [inspectorConnectionId, setInspectorConnectionId] = useState<string>(connections[0]?.id ?? "");
  const [inspectorDays, setInspectorDays] = useState<number>(30);
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectionError, setInspectionError] = useState<string | null>(null);
  const [inspectionData, setInspectionData] = useState<LivePluggyInspectionData | null>(null);

  // Disconnect dialog state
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

  const unmappedLinks = useMemo(() => {
    const list: Array<{ connection: OpenFinanceConnectionView; link: OpenFinanceAccountLinkView }> = [];
    for (const conn of connections) {
      for (const link of conn.accountLinks) {
        if (link.localAccountId === null && link.localCreditCardId === null) {
          list.push({ connection: conn, link });
        }
      }
    }
    return list;
  }, [connections]);

  const hasRollbackBanner =
    totalImportedTransactions > 0 || rollbackCandidates.length > 0 || autoCreatedOpenFinanceCategoriesCount > 0;

  const deletableRollbackCandidatesCount = useMemo(
    () => rollbackCandidates.filter((c) => c.canSafelyDelete).length,
    [rollbackCandidates],
  );

  const filteredImported = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return importedTransactions.filter((tx) => {
      if (txTypeFilter !== "all" && tx.type !== txTypeFilter) return false;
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

  const isBusy =
    isEnsuringTables ||
    isRegisteringItem ||
    isConnectingManual ||
    isSyncingAll ||
    syncingConnectionId !== null ||
    isRollingBack ||
    isDisconnecting;

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copiado!`);
    } catch {
      toast.error("Não foi possível copiar para a área de transferência.");
    }
  };

  const openRollbackDialog = () => {
    setRollbackDeleteTxs(totalImportedTransactions > 0);
    setRollbackDeleteCategories(autoCreatedOpenFinanceCategoriesCount > 0);
    setRollbackSelectedCardIds(
      rollbackCandidates
        .filter((c) => c.kind === "credit_card" && c.canSafelyDelete)
        .map((c) => c.id),
    );
    setRollbackSelectedAccountIds(
      rollbackCandidates
        .filter((c) => c.kind === "account" && c.canSafelyDelete)
        .map((c) => c.id),
    );
    setRollbackDialogOpen(true);
  };

  const handleConfirmRollback = async () => {
    if (
      !rollbackDeleteTxs &&
      !rollbackDeleteCategories &&
      rollbackSelectedCardIds.length === 0 &&
      rollbackSelectedAccountIds.length === 0
    ) {
      toast.error("Selecione ao menos um item para reverter/limpar.");
      return;
    }

    setIsRollingBack(true);
    try {
      const res = await rollbackPluggyImportedData({
        deletePluggyTransactions: rollbackDeleteTxs,
        deleteAccountIds: rollbackSelectedAccountIds,
        deleteCreditCardIds: rollbackSelectedCardIds,
        deleteEmptyOpenFinanceCategories: rollbackDeleteCategories,
      });

      if (!res.success) {
        toast.error(res.error);
        return;
      }

      const parts: string[] = [];
      if (res.deletedTransactionsCount > 0) {
        parts.push(`${res.deletedTransactionsCount} lançamentos Pluggy removidos`);
      }
      if (res.deletedCardsCount > 0) {
        parts.push(`${res.deletedCardsCount} cartão(ões) removidos`);
      }
      if (res.deletedAccountsCount > 0) {
        parts.push(`${res.deletedAccountsCount} conta(s) removidas`);
      }
      if (res.deletedCategoriesCount > 0) {
        parts.push(`${res.deletedCategoriesCount} categoria(s) Open Finance removidas`);
      }

      toast.success(
        parts.length > 0 ? `Rollback concluído: ${parts.join(" · ")}.` : "Limpeza concluída sem alterações.",
      );

      if (res.skippedProtectedNames.length > 0) {
        toast.warning(
          `Mantidos por segurança (possuem lançamentos manuais ou fixos): ${res.skippedProtectedNames.join(", ")}.`,
        );
      }

      setRollbackDialogOpen(false);
      router.refresh();
    } finally {
      setIsRollingBack(false);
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
      toast.success("Tabelas do Open Finance criadas/atualizadas com sucesso!");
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
      toast.error("Atualize as tabelas do Open Finance no banco antes de conectar uma instituição.");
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
      const toastId = toast.loading("Registrando conexão e carregando lançamentos para revisão...");
      const result = await connectPluggyItem({ itemId, syncImmediately: true });
      toast.dismiss(toastId);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      const stagedCount = result.syncSummary?.stagedNewCount ?? 0;
      toast.success(
        `${result.institutionName} conectado! ${stagedCount} ${
          stagedCount === 1 ? "lançamento na fila de aprovação" : "lançamentos na fila de aprovação"
        }. Aponte seus cartões/contas abaixo antes de aprovar.`,
      );
      setActiveTab("review");
      router.refresh();
    } finally {
      setIsRegisteringItem(false);
    }
  };

  const handleManualConnect = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = manualItemId.trim();
    if (!trimmed) {
      toast.error("Informe o Item ID do Pluggy.");
      return;
    }

    setIsConnectingManual(true);
    try {
      const result = await connectPluggyItem({ itemId: trimmed, syncImmediately: true });
      if (!result.success) {
        toast.error(result.error);
        return;
      }

      const stagedCount = result.syncSummary?.stagedNewCount ?? 0;
      toast.success(
        `${result.institutionName} vinculado! ${stagedCount} lançamentos enviados para a fila de aprovação.`,
      );
      setManualItemId("");
      setManualDialogOpen(false);
      setActiveTab("review");
      router.refresh();
    } finally {
      setIsConnectingManual(false);
    }
  };

  const handleSyncConnection = async (connection: OpenFinanceConnectionView, daysBack?: number) => {
    setSyncingConnectionId(connection.id);
    try {
      const result = await syncOpenFinanceConnection(connection.id, daysBack);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        `${connection.institutionName}: ${result.summary.stagedNewCount} novos para revisão (${result.summary.skippedExistingCount} já existentes).`,
      );
      router.refresh();
    } finally {
      setSyncingConnectionId(null);
    }
  };

  const handleFetchForReview = async (daysBack: number) => {
    if (connections.length === 0) {
      toast.error("Conecte uma instituição bancária primeiro.");
      return;
    }
    setIsSyncingAll(true);
    try {
      const result = await syncAllOpenFinanceConnections(daysBack);
      if (!result.success) {
        toast.error(result.error);
        return;
      }

      if (result.errors.length > 0) {
        toast.warning(
          `Buscado de ${result.syncedConnections}/${result.totalConnections} bancos (${result.totalStagedNew} novos p/ revisão). ${result.errors.length} com erro.`,
        );
      } else {
        toast.success(
          `Busca concluída (${daysBack} dias): ${result.totalStagedNew} novos na fila · ${result.totalSkippedExisting} já conhecidos.`,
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

      toast.success("Vínculo atualizado e faturas pendentes recalculadas!");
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
      toast.success(
        `Inspeção ao vivo concluída (${res.data.accounts.length} contas, ${res.data.transactionsPreview.length} transações analisadas).`,
      );
    } finally {
      setIsInspecting(false);
    }
  };

  const handleInspectFromConnectionCard = (connId: string) => {
    setInspectorConnectionId(connId);
    setActiveTab("diagnostics");
    void runLiveInspection(connId, inspectorDays);
  };

  return (
    <div className="w-full max-w-6xl mx-auto pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Open Finance · Revisão &amp; Importação
            </h1>
            <Badge className="bg-primary/15 text-primary border border-primary/30 text-xs">
              <PlugZap className="w-3.5 h-3.5 mr-1" />
              Pluggy API
            </Badge>
            <Badge
              className={
                sandboxEnabled
                  ? "bg-amber-500/15 text-amber-400 border border-amber-500/30 text-xs"
                  : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs"
              }
            >
              {sandboxEnabled ? "Sandbox Ativo" : "Produção"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Nada entra direto no seu saldo: busque os lançamentos da Pluggy, aponte para o seu cartão/conta, renomeie,
            categorize e aprove apenas o que quiser importar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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

      {/* Database Missing Tables Banner */}
      {!tablesReady && (
        <Card className="bg-red-500/[0.08] backdrop-blur-xl border border-red-500/35 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
                <Database className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Estrutura do banco precisa ser criada/atualizada
                </h2>
                <p className="text-xs text-muted-foreground">
                  Tabela(s) pendente(s) no PostgreSQL:{" "}
                  <code className="text-red-300 font-mono">{missingTables.join(", ")}</code>. Clique no botão ao lado para
                  criar agora a fila de revisão e vínculos com segurança (idempotente).
                </p>
              </div>
            </div>
            <Button
              type="button"
              onClick={handleEnsureTables}
              disabled={isEnsuringTables}
              className="shrink-0 rounded-xl bg-red-500 hover:bg-red-600 text-white font-semibold cursor-pointer"
            >
              {isEnsuringTables ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Atualizando...
                </>
              ) : (
                <>
                  <Wrench className="w-4 h-4 mr-2" />
                  Atualizar Tabelas Agora
                </>
              )}
            </Button>
          </div>
        </Card>
      )}

      {/* Load error callout */}
      {loadError && (
        <Card className="bg-amber-500/[0.08] border border-amber-500/30 rounded-2xl p-4 text-xs text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{loadError}</span>
        </Card>
      )}

      {/* Top Rollback Banner (for reverting previous automatic import + auto-created card/account) */}
      {hasRollbackBanner && (
        <Card className="bg-rose-500/[0.07] backdrop-blur-xl border border-rose-500/30 rounded-3xl p-4 sm:p-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-semibold text-foreground">
                  Reverter importação automática / Limpar conta, cartão e categoria criados
                </h2>
                <p className="text-xs text-muted-foreground">
                  {totalImportedTransactions > 0 ? (
                    <>
                      Você possui <strong className="text-foreground">{totalImportedTransactions}</strong>{" "}
                      {totalImportedTransactions === 1 ? "lançamento importado" : "lançamentos importados"} via Pluggy no
                      seu extrato
                      {deletableRollbackCandidatesCount > 0
                        ? ` e ${deletableRollbackCandidatesCount} ${
                            deletableRollbackCandidatesCount === 1
                              ? "conta/cartão sem lançamentos manuais elegível"
                              : "contas/cartões sem lançamentos manuais elegíveis"
                          } para exclusão`
                        : ""}
                      {autoCreatedOpenFinanceCategoriesCount > 0
                        ? ` (+ ${autoCreatedOpenFinanceCategoriesCount} categoria(s) Open Finance)`
                        : ""}
                      .
                    </>
                  ) : (
                    <>
                      Existem{" "}
                      {rollbackCandidates.length > 0
                        ? `${rollbackCandidates.length} cartão(ões)/conta(s) vinculados`
                        : `${autoCreatedOpenFinanceCategoriesCount} categoria(s) Open Finance`}{" "}
                      que você pode limpar com segurança.
                    </>
                  )}{" "}
                  Cartões/contas que possuem lançamentos manuais ou fixos permanecem protegidos.
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={openRollbackDialog}
              disabled={isBusy}
              variant="destructive"
              className="shrink-0 rounded-xl font-semibold cursor-pointer"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Reverter Importação / Limpar Cartão Criado
            </Button>
          </div>
        </Card>
      )}

      {/* Inline Unmapped Card / Account Mapper Strip */}
      {unmappedLinks.length > 0 && (
        <Card className="bg-amber-500/[0.07] backdrop-blur-xl border border-amber-500/30 rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Link2 className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-foreground">
                Aponte cada cartão/conta do Open Finance para o seu cartão/conta real ({unmappedLinks.length}{" "}
                pendente{unmappedLinks.length === 1 ? "" : "s"})
              </h2>
              <p className="text-xs text-muted-foreground">
                Contas e cartões não são mais criados automaticamente. Selecione abaixo qual cartão ou conta sua
                representa cada item do banco — os lançamentos na fila serão atualizados automaticamente.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {unmappedLinks.map(({ connection, link }) => {
              const isCredit = link.externalAccountType === "CREDIT";
              const isUpdatingThis = updatingLinkId === link.id;
              return (
                <div
                  key={link.id}
                  className="rounded-2xl border border-white/10 bg-black/35 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isCredit ? (
                        <CreditCard className="w-3.5 h-3.5 text-primary shrink-0" />
                      ) : (
                        <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-foreground truncate">{link.externalAccountName}</span>
                      <Badge variant="outline" className="text-[10px] border-white/15">
                        {connection.institutionName}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {getSubtypeLabel(link.externalAccountType, link.externalAccountSubtype)}
                      {link.externalAccountNumber ? ` · Nº ${link.externalAccountNumber}` : ""}
                    </div>
                  </div>

                  <div className="w-full sm:w-56 shrink-0">
                    <Select
                      value="none"
                      disabled={isUpdatingThis}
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
                      <SelectTrigger className="w-full h-9 text-xs border-amber-500/40 bg-black/50">
                        <SelectValue
                          placeholder={isCredit ? "Apontar p/ meu cartão..." : "Apontar p/ minha conta..."}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          {isCredit ? "Selecione um cartão..." : "Selecione uma conta..."}
                        </SelectItem>
                        {isCredit
                          ? localCreditCards.map((card) => (
                              <SelectItem key={card.id} value={String(card.id)}>
                                {card.name} (Venc dia {card.dueDay})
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
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Main 4 Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as HubTab)} className="space-y-5">
        <TabsList className="h-auto w-full lg:w-fit flex flex-wrap justify-start gap-1 p-1">
          <TabsTrigger value="review" className="px-3.5 py-2 text-xs sm:text-sm gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Fila de Aprovação
            <Badge
              className={
                stagedCounts.pending > 0
                  ? "bg-primary/20 text-primary border-primary/30 text-[10px] px-1.5 py-0"
                  : "bg-white/10 text-muted-foreground border-white/10 text-[10px] px-1.5 py-0"
              }
            >
              {stagedCounts.pending}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="connections" className="px-3.5 py-2 text-xs sm:text-sm gap-2">
            <Link2 className="w-4 h-4" />
            Conexões &amp; Mapeamento ({connections.length})
          </TabsTrigger>
          <TabsTrigger value="imported" className="px-3.5 py-2 text-xs sm:text-sm gap-2">
            <Receipt className="w-4 h-4" />
            Já Importadas ({totalImportedTransactions})
          </TabsTrigger>
          <TabsTrigger value="diagnostics" className="px-3.5 py-2 text-xs sm:text-sm gap-2">
            <Eye className="w-4 h-4" />
            Diagnóstico &amp; Inspetor
          </TabsTrigger>
        </TabsList>

        {/* ============================================================ */}
        {/* TAB 1: APPROVAL REVIEW QUEUE                                  */}
        {/* ============================================================ */}
        <TabsContent value="review" className="space-y-4">
          <OpenFinanceReviewQueue
            stagedTransactions={stagedTransactions}
            stagedCounts={stagedCounts}
            userCategories={userCategories}
            userSubcategories={userSubcategories}
            connections={connections.map((c) => ({ id: c.id, institutionName: c.institutionName }))}
            isConfigured={isConfigured}
            tablesReady={tablesReady}
            hasSyncableLinks={connections.length > 0}
            defaultFetchDays={30}
            gridMode="hub"
            externalBusy={isBusy}
            onSync={handleFetchForReview}
            onAfterMutation={() => router.refresh()}
            onNavigateToMapping={() => setActiveTab("connections")}
            onConnectBank={handleOpenNewConnection}
            onManualConnect={() => setManualDialogOpen(true)}
          />
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB 2: CONNECTIONS & CARD/ACCOUNT MAPPING                     */}
        {/* ============================================================ */}
        <TabsContent value="connections" className="space-y-5">
          {connections.length === 0 ? (
            <Card className="bg-card/60 backdrop-blur-xl border border-dashed border-white/15 rounded-3xl p-8 sm:p-12 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 border border-primary/30 text-primary">
                <Link2 className="h-7 w-7" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h2 className="text-lg font-semibold text-foreground">Nenhuma instituição conectada</h2>
                <p className="text-sm text-muted-foreground">
                  Conecte seu banco via Pluggy Connect ou Vincular Item ID. Cada conta ou cartão retornado poderá ser
                  apontado diretamente para seus cartões e contas já existentes.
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
                          {conn.consentExpiresAt && <span>Consentimento até {formatDateBr(conn.consentExpiresAt)}</span>}
                          <button
                            type="button"
                            onClick={() => void copyText(conn.externalItemId, "Item ID")}
                            className="inline-flex items-center gap-1 font-mono text-[11px] hover:text-foreground cursor-pointer"
                          >
                            <span>Item: {conn.externalItemId.slice(0, 8)}…</span>
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                        {conn.lastErrorMessage && (
                          <p className="text-xs text-red-400 pt-0.5">{conn.lastErrorMessage}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleInspectFromConnectionCard(conn.id)}
                        disabled={!isConfigured || isInspecting}
                        className="rounded-xl border-white/15 hover:bg-white/10"
                      >
                        <Eye className="w-4 h-4 mr-1.5 text-primary" />
                        Inspecionar API
                      </Button>

                      {statusMeta.needsReconnect && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenReconnect(conn.externalItemId)}
                          disabled={isBusy}
                          className="rounded-xl border-amber-500/40 text-amber-300 hover:bg-amber-500/10"
                        >
                          <PlugZap className="w-4 h-4 mr-1.5" />
                          Reconectar
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleSyncConnection(conn)}
                        disabled={isBusy}
                        className="rounded-xl border-white/15 hover:bg-white/10"
                      >
                        {isSyncingThis ? (
                          <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-4 h-4 mr-1.5" />
                        )}
                        Buscar p/ Fila
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDisconnectTarget(conn);
                          setDeleteRemoteItem(false);
                        }}
                        disabled={isBusy}
                        className="rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="w-4 h-4 mr-1.5" />
                        Desconectar
                      </Button>
                    </div>
                  </div>

                  {/* Account Links Mapping */}
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                      <span>Mapeamento de Contas e Cartões ({conn.accountLinks.length})</span>
                      <span className="hidden sm:inline">
                        Aponte cada cartão/conta da Pluggy para o seu registro local (nunca criamos duplicados)
                      </span>
                    </div>

                    {conn.accountLinks.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-white/10 p-4 text-xs text-muted-foreground text-center">
                        Nenhuma conta vinculada ainda. Clique em <strong>Buscar p/ Fila</strong> para carregar as contas e
                        cartões.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3">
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
                          const isMapped = currentSelectedValue !== "none";

                          return (
                            <div
                              key={link.id}
                              className={`rounded-2xl border p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 ${
                                isMapped
                                  ? "border-white/[0.08] bg-black/30"
                                  : "border-amber-500/35 bg-amber-500/[0.04]"
                              }`}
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
                                    {!isMapped && (
                                      <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30 text-[10px]">
                                        Sem vínculo local
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                    {link.externalAccountNumber && <span>Nº {link.externalAccountNumber}</span>}
                                    <span className="font-medium text-foreground/90 tabular-nums">
                                      {isCredit ? "Fatura/Saldo no banco: " : "Saldo no banco: "}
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
                                    {isCredit ? "Representa qual cartão meu?" : "Representa qual conta minha?"}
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
                                      <SelectItem value="none">Sem vínculo (não aprovar ainda)</SelectItem>
                                      {isCredit
                                        ? localCreditCards.map((card) => (
                                            <SelectItem key={card.id} value={String(card.id)}>
                                              {card.name} (Fecha {card.closingDay} / Vence {card.dueDay})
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
                                    <span>Buscar p/ fila</span>
                                  </label>

                                  {!isCredit && (
                                    <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                                      <Switch
                                        checked={link.syncBalance}
                                        disabled={isUpdatingThisLink}
                                        onCheckedChange={(checked) => {
                                          void handleUpdateLink(link, { syncBalance: checked });
                                        }}
                                      />
                                      <span>Espelhar saldo</span>
                                    </label>
                                  )}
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

        {/* ============================================================ */}
        {/* TAB 3: ALREADY IMPORTED TRANSACTIONS                          */}
        {/* ============================================================ */}
        <TabsContent value="imported" className="space-y-4">
          <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Transações Já Importadas no Banco ({totalImportedTransactions})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Mostrando até 250 registros mais recentes gravados na tabela principal com origem{" "}
                  <code className="font-mono">pluggy:</code>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasRollbackBanner && (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={openRollbackDialog}
                    disabled={isBusy}
                    className="rounded-xl h-9 text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                    Reverter / Limpar Tudo
                  </Button>
                )}

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    placeholder="Filtrar descrição, categoria..."
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>

                <div className="w-full sm:w-44">
                  <Select value={txTypeFilter} onValueChange={(v) => setTxTypeFilter(v as ImportedTxTypeFilter)}>
                    <SelectTrigger className="w-full h-9 text-xs">
                      <SelectValue placeholder="Tipo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os tipos</SelectItem>
                      <SelectItem value="expense">Despesas (Conta)</SelectItem>
                      <SelectItem value="credit_card_expense">Cartão de Crédito</SelectItem>
                      <SelectItem value="income">Receitas</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {filteredImported.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-muted-foreground">
                {totalImportedTransactions === 0
                  ? "Nenhuma transação Pluggy no extrato oficial. Use a aba Fila de Aprovação para revisar e aprovar lançamentos."
                  : "Nenhuma transação encontrada com os filtros atuais."}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-white/10 hover:bg-transparent">
                    <TableHead>Data</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Conta / Cartão</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Competência / Fatura</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredImported.map((tx) => {
                    const typeMeta = getTransactionTypeMeta(tx.type);
                    return (
                      <TableRow key={tx.id}>
                        <TableCell className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                          {formatDateBr(tx.launchDate)}
                        </TableCell>
                        <TableCell>
                          <Badge className={`text-[10px] ${typeMeta.className}`}>{typeMeta.label}</Badge>
                        </TableCell>
                        <TableCell className="max-w-[260px]">
                          <div className="font-medium text-foreground truncate">{tx.description}</div>
                          {tx.installmentCurrent && tx.installmentTotal && (
                            <span className="text-[11px] text-muted-foreground">
                              Parcela {tx.installmentCurrent}/{tx.installmentTotal}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {tx.creditCardName || tx.accountName || "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{tx.categoryName}</TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {tx.competencyMonth}
                          {tx.invoiceMonth ? ` · Fat ${tx.invoiceMonth}` : ""}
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

        {/* ============================================================ */}
        {/* TAB 4: DIAGNOSTICS & LIVE PLUGGY INSPECTOR                    */}
        {/* ============================================================ */}
        <TabsContent value="diagnostics" className="space-y-5">
          {/* Diagnostics & Env */}
          <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Ambiente: <span className="font-mono text-foreground">{diagnostics.nodeEnv}</span> · Sandbox padrão:{" "}
                    <span className="font-mono text-foreground">{String(diagnostics.includeSandbox)}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-muted-foreground cursor-pointer">
                  <Switch checked={sandboxEnabled} onCheckedChange={setSandboxEnabled} />
                  <span>Incluir Sandbox no teste/widget</span>
                </label>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTestPluggyApi}
                  disabled={!isConfigured || isTestingApi}
                  className="rounded-xl border-white/15 bg-white/[0.04] hover:bg-white/[0.08]"
                >
                  {isTestingApi ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Activity className="w-4 h-4 mr-2 text-primary" />
                  )}
                  Testar API Pluggy
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <EnvPill ok={diagnostics.hasClientId} label="PLUGGY_CLIENT_ID" detail={diagnostics.hasClientId ? "OK" : "Faltando"} />
              <EnvPill
                ok={diagnostics.hasClientSecret}
                label="PLUGGY_CLIENT_SECRET"
                detail={diagnostics.hasClientSecret ? "OK" : "Faltando"}
              />
              <EnvPill
                ok={!diagnostics.includeSandbox}
                label="PLUGGY_INCLUDE_SANDBOX"
                detail={diagnostics.includeSandbox ? "true" : "false (prod)"}
              />
              <EnvPill
                ok={diagnostics.hasWebhookSecret}
                label="PLUGGY_WEBHOOK_SECRET"
                detail={diagnostics.hasWebhookSecret ? `${diagnostics.webhookSecretCount} ativo(s)` : "Opcional"}
              />
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <span className="text-[11px] font-medium text-muted-foreground block">
                  Endpoint do Webhook Pluggy (copie para o painel Pluggy Dashboard)
                </span>
                <code className="text-xs font-mono text-foreground break-all">{webhookEndpointUrl}</code>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void copyText(webhookEndpointUrl, "URL do Webhook")}
                className="shrink-0 rounded-xl border-white/15 h-8 text-xs"
              >
                <Copy className="w-3.5 h-3.5 mr-1.5" />
                Copiar URL
              </Button>
            </div>

            {!isConfigured && (
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Terminal className="w-4 h-4" />
                  <span>Credenciais Pluggy ausentes no servidor</span>
                </div>
                <pre className="text-xs bg-black/60 border border-white/10 rounded-xl p-3 overflow-x-auto text-emerald-300">
{`PLUGGY_CLIENT_ID=seu_client_id
PLUGGY_CLIENT_SECRET=seu_client_secret
PLUGGY_INCLUDE_SANDBOX=false
PLUGGY_WEBHOOK_SECRET=whsec_...
PLUGGY_WEBHOOK_URL=https://seu-dominio.com/api/webhooks/pluggy`}
                </pre>
              </div>
            )}

            {apiTestResult && (
              <div
                className={
                  apiTestResult.success
                    ? "rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.05] p-4 space-y-3"
                    : "rounded-2xl border border-red-500/30 bg-red-500/[0.06] p-4 space-y-2"
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {apiTestResult.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-400" />
                    )}
                    <span className="text-sm font-semibold text-foreground">
                      {apiTestResult.success ? "Conexão com Pluggy validada!" : "Falha no teste Pluggy"}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground">{apiTestResult.latencyMs}ms</span>
                </div>
                {apiTestResult.success ? (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Connect Token OK · {apiTestResult.totalConnectors} conectores ({apiTestResult.openFinanceConnectors}{" "}
                      Open Finance · {apiTestResult.sandboxConnectors} Sandbox).
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {apiTestResult.sampleConnectors.map((c) => (
                        <Badge key={c.id} variant="outline" className="text-[11px] border-white/15">
                          #{c.id} {c.name}
                          {c.isSandbox ? " · Sandbox" : c.isOpenFinance ? " · OF" : ""}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-red-300">{apiTestResult.error}</p>
                )}
              </div>
            )}
          </Card>

          {/* Live Pluggy Inspector */}
          <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">Inspetor Pluggy em Tempo Real (Somente Leitura)</h2>
                <p className="text-xs text-muted-foreground">
                  Consulta diretamente a API da Pluggy para listar contas, saldos, caixinhas, faturas, empréstimos,
                  investimentos e simular a classificação das transações.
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
                  className="bg-primary hover:bg-primary/90 text-white rounded-xl h-9 cursor-pointer"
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
                Conecte uma instituição na aba <strong>Conexões &amp; Mapeamento</strong> para inspecionar dados ao
                vivo.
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
              {/* Item Health */}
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
                    <div key={acc.id} className="rounded-2xl border border-white/[0.08] bg-black/30 p-4 space-y-3">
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
                    Faturas Oficiais (fetchCreditCardBills)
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
                    Empréstimos · {inspectionData.loans.items.length}
                  </h3>
                  {!inspectionData.loans.available ? (
                    <p className="text-xs text-muted-foreground">{inspectionData.loans.error}</p>
                  ) : inspectionData.loans.items.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Nenhum contrato de empréstimo retornado.</p>
                  ) : (
                    <div className="space-y-2">
                      {inspectionData.loans.items.map((loan) => (
                        <div
                          key={loan.id}
                          className="rounded-xl bg-black/30 border border-white/[0.06] p-3 text-xs flex justify-between gap-2"
                        >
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
                    Investimentos · {inspectionData.investments.items.length}
                  </h3>
                  {!inspectionData.investments.available ? (
                    <p className="text-xs text-muted-foreground">{inspectionData.investments.error}</p>
                  ) : inspectionData.investments.items.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Nenhum investimento retornado.</p>
                  ) : (
                    <div className="space-y-2">
                      {inspectionData.investments.items.map((inv) => (
                        <div
                          key={inv.id}
                          className="rounded-xl bg-black/30 border border-white/[0.06] p-3 text-xs flex justify-between gap-2"
                        >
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

              {/* Live Transactions Classification Preview */}
              <Card className="bg-card/70 backdrop-blur-xl border border-white/[0.08] rounded-3xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Prévia ao Vivo da API (últimos {inspectionData.daysBack} dias)
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                      Novas p/ fila: {previewCounts.willImport}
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
                          <TableCell className="text-xs text-muted-foreground">{tx.pluggyCategory || "—"}</TableCell>
                          <TableCell>
                            {tx.mappedAction === "will_import" && (
                              <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">
                                Nova → Fila de revisão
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
              <code className="text-xs">itemId</code> abaixo para carregar os lançamentos para revisão.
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
                    Vinculando...
                  </>
                ) : (
                  "Vincular e Buscar p/ Fila"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Safe Rollback Modal */}
      <Dialog open={rollbackDialogOpen} onOpenChange={setRollbackDialogOpen}>
        <DialogContent className="sm:max-w-lg rounded-3xl border-white/[0.12] bg-card/95 backdrop-blur-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-400">
              <RotateCcw className="w-5 h-5" />
              Reverter Importação Pluggy &amp; Limpar Itens Criados
            </DialogTitle>
            <DialogDescription>
              Escolha exatamente o que deseja remover. Contas, cartões e categorias que possuam lançamentos manuais ou
              fixos ficam protegidos e nunca são apagados.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
            <label className="flex items-start gap-3 rounded-2xl border border-white/10 bg-black/30 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={rollbackDeleteTxs}
                onChange={(e) => setRollbackDeleteTxs(e.target.checked)}
                disabled={totalImportedTransactions === 0 || isRollingBack}
                className="mt-1 h-4 w-4 rounded border-white/30 bg-black/50 accent-rose-500 cursor-pointer shrink-0"
              />
              <div className="space-y-0.5 text-xs">
                <div className="font-semibold text-foreground">
                  Excluir lançamentos importados automaticamente ({totalImportedTransactions})
                </div>
                <div className="text-muted-foreground">
                  Apaga transações rastreadas da Pluggy (<code className="font-mono">pluggy:</code> / assinatura Open
                  Finance) sem distorcer o saldo de contas mantidas. Lançamentos manuais nunca são removidos.
                </div>
              </div>
            </label>

            {autoCreatedOpenFinanceCategoriesCount > 0 && (
              <label className="flex items-start gap-3 rounded-2xl border border-white/10 bg-black/30 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rollbackDeleteCategories}
                  onChange={(e) => setRollbackDeleteCategories(e.target.checked)}
                  disabled={isRollingBack}
                  className="mt-1 h-4 w-4 rounded border-white/30 bg-black/50 accent-rose-500 cursor-pointer shrink-0"
                />
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-foreground">
                    Excluir categoria(s) &ldquo;Open Finance&rdquo; criadas automaticamente (
                    {autoCreatedOpenFinanceCategoriesCount})
                  </div>
                  <div className="text-muted-foreground">
                    Remove a categoria automática criada na importação antiga caso fique vazia (sem lançamentos manuais,
                    fixos ou orçamentos).
                  </div>
                </div>
              </label>
            )}

            {rollbackCandidates.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Cartões e Contas detectados</Label>
                {rollbackCandidates.map((candidate: RollbackCandidateView) => {
                  const isCard = candidate.kind === "credit_card";
                  const selectedIds = isCard ? rollbackSelectedCardIds : rollbackSelectedAccountIds;
                  const checked = candidate.canSafelyDelete && selectedIds.includes(candidate.id);

                  const toggleCandidate = (nextChecked: boolean) => {
                    if (!candidate.canSafelyDelete) return;
                    if (isCard) {
                      setRollbackSelectedCardIds((prev) =>
                        nextChecked ? [...prev, candidate.id] : prev.filter((id) => id !== candidate.id),
                      );
                    } else {
                      setRollbackSelectedAccountIds((prev) =>
                        nextChecked ? [...prev, candidate.id] : prev.filter((id) => id !== candidate.id),
                      );
                    }
                  };

                  return (
                    <label
                      key={`${candidate.kind}-${candidate.id}`}
                      className={`flex items-start gap-3 rounded-2xl border p-3 text-xs ${
                        candidate.canSafelyDelete
                          ? "border-white/10 bg-black/30 cursor-pointer"
                          : "border-amber-500/25 bg-amber-500/[0.04] opacity-85 cursor-not-allowed"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => toggleCandidate(e.target.checked)}
                        disabled={!candidate.canSafelyDelete || isRollingBack}
                        className="mt-0.5 h-4 w-4 rounded border-white/30 bg-black/50 accent-rose-500 shrink-0"
                      />
                      <div className="flex-1 space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="text-[10px] border-white/15">
                            {isCard ? "Cartão" : "Conta"}
                          </Badge>
                          <span className="font-semibold text-foreground truncate">{candidate.name}</span>
                          {!candidate.canSafelyDelete && (
                            <Badge className="bg-amber-500/15 text-amber-300 border-amber-500/30 text-[10px]">
                              Protegido (tem lançamentos manuais/fixos)
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Pluggy: {candidate.pluggyTxCount} · Manuais: {candidate.manualTxCount} · Fixas:{" "}
                          {candidate.fixedTxCount}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setRollbackDialogOpen(false)}
              disabled={isRollingBack}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmRollback()}
              disabled={isRollingBack}
              className="font-semibold"
            >
              {isRollingBack ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Revertendo...
                </>
              ) : (
                "Confirmar Reversão"
              )}
            </Button>
          </DialogFooter>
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
              A sincronização desta instituição será encerrada. Suas transações já importadas e seus cartões/contas
              locais permanecerão preservados.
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
