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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency as formatBrlCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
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
  if (!currencyCode || currencyCode.toUpperCase() === "BRL") {
    return formatBrlCurrency(num);
  }
  return `${currencyCode.toUpperCase()} ${formatBrlCurrency(num, { hideSymbol: true })}`;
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
        className: "border-income-border bg-income-soft text-income",
        needsReconnect: false,
      };
    case "UPDATING":
      return {
        label: "Sincronizando",
        className: "border-info-border bg-info-soft text-info",
        needsReconnect: false,
      };
    case "LOGIN_ERROR":
      return {
        label: "Erro de autenticação",
        className: "border-expense-border bg-expense-soft text-expense",
        needsReconnect: true,
      };
    case "WAITING_USER_INPUT":
    case "WAITING_USER_ACTION":
      return {
        label: "Aguardando autorização",
        className: "border-warning-border bg-warning-soft text-warning",
        needsReconnect: true,
      };
    case "OUTDATED":
      return {
        label: "Desatualizado",
        className: "border-warning-border bg-warning-soft text-warning",
        needsReconnect: true,
      };
    case "DELETED":
      return {
        label: "Removido no Pluggy",
        className: "border-border bg-surface-elevated text-text-secondary",
        needsReconnect: true,
      };
    default:
      return {
        label: status,
        className: "border-glass-border bg-surface-interactive text-foreground",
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
        className: "border-income-border bg-income-soft text-income",
      };
    case "credit_card_expense":
      return {
        label: "Cartão",
        className: "border-primary/30 bg-primary/15 text-primary",
      };
    default:
      return {
        label: "Despesa",
        className: "border-expense-border bg-expense-soft text-expense",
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
        className="surface-base flex size-12 shrink-0 items-center justify-center rounded-2xl text-primary"
        style={accentHex ? { borderColor: `${accentHex}55`, color: accentHex } : undefined}
      >
        <Landmark className="size-6" />
      </div>
    );
  }

  return (
    <div
      className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-glass-border-elevated bg-surface-interactive p-1.5 shadow-xs"
      style={
        accentHex
          ? { borderColor: `${accentHex}45`, backgroundColor: `${accentHex}18` }
          : undefined
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageUrl}
        alt={name}
        className="size-full object-contain rounded-lg"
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
          ? "flex items-center gap-2 rounded-xl border border-income-border bg-income-soft px-3 py-1.5 text-xs text-income"
          : "flex items-center gap-2 rounded-xl border border-warning-border bg-warning-soft px-3 py-1.5 text-xs text-warning"
      }
    >
      {ok ? <CheckCircle2 className="size-3.5 shrink-0" /> : <XCircle className="size-3.5 shrink-0" />}
      <span className="font-mono font-semibold">{label}</span>
      {detail && <span className="opacity-85">· {detail}</span>}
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
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-page-title text-foreground">
              Open Finance · Revisão &amp; Importação
            </h1>
            <Badge variant="lavender">
              <PlugZap className="size-3.5" />
              Pluggy API
            </Badge>
            <Badge variant={sandboxEnabled ? "warning" : "success"}>
              {sandboxEnabled ? "Sandbox Ativo" : "Produção"}
            </Badge>
          </div>
          <p className="text-subtitle">
            Nada entra direto no seu saldo: busque os lançamentos da Pluggy, aponte para o seu cartão/conta, renomeie,
            categorize e aprove apenas o que quiser importar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="glass"
            onClick={() => setManualDialogOpen(true)}
            disabled={!isConfigured || !tablesReady || isBusy}
          >
            <KeyRound className="size-4" />
            Vincular Item ID
          </Button>

          <Button
            type="button"
            variant="default"
            onClick={handleOpenNewConnection}
            isLoading={isRegisteringItem}
            disabled={!isConfigured || !tablesReady || isBusy}
          >
            {!isRegisteringItem && <Plus className="size-4" />}
            Conectar Banco
          </Button>
        </div>
      </div>

      {/* Database Missing Tables Banner */}
      {!tablesReady && (
        <Card variant="glass" className="border-expense-border bg-expense-soft/45 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-expense-border bg-expense-soft text-expense">
                <Database className="size-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Estrutura do banco precisa ser criada/atualizada
                </h2>
                <p className="text-xs text-text-secondary">
                  Tabela(s) pendente(s) no PostgreSQL:{" "}
                  <code className="text-expense font-mono">{missingTables.join(", ")}</code>. Clique no botão ao lado
                  para criar agora a fila de revisão e vínculos com segurança (idempotente).
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="destructive"
              onClick={handleEnsureTables}
              isLoading={isEnsuringTables}
              disabled={isEnsuringTables}
              className="shrink-0"
            >
              {!isEnsuringTables && <Wrench className="size-4" />}
              {isEnsuringTables ? "Atualizando..." : "Atualizar Tabelas Agora"}
            </Button>
          </div>
        </Card>
      )}

      {/* Load error callout */}
      {loadError && (
        <Card
          variant="glass"
          className="border-warning-border bg-warning-soft/45 p-4 text-xs text-foreground flex flex-row items-start gap-2.5"
        >
          <AlertTriangle className="size-4 text-warning shrink-0 mt-0.5" />
          <span>{loadError}</span>
        </Card>
      )}

      {/* Top Rollback Banner */}
      {hasRollbackBanner && (
        <Card variant="glass" className="border-expense-border bg-expense-soft/30 p-4 sm:p-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-expense-border bg-expense-soft text-expense">
                <RotateCcw className="size-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-semibold text-foreground">
                  Reverter importação automática / Limpar conta, cartão e categoria criados
                </h2>
                <p className="text-xs text-text-secondary">
                  {totalImportedTransactions > 0 ? (
                    <>
                      Você possui{" "}
                      <strong className="text-foreground tabular-financial">{totalImportedTransactions}</strong>{" "}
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
              className="shrink-0"
            >
              <Trash2 className="size-4" />
              Reverter Importação / Limpar Cartão Criado
            </Button>
          </div>
        </Card>
      )}

      {/* Inline Unmapped Card / Account Mapper Strip */}
      {unmappedLinks.length > 0 && (
        <Card variant="glass" className="border-warning-border bg-warning-soft/25 p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-warning-border bg-warning-soft text-warning">
              <Link2 className="size-4" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-foreground">
                Aponte cada cartão/conta do Open Finance para o seu cartão/conta real ({unmappedLinks.length}{" "}
                pendente{unmappedLinks.length === 1 ? "" : "s"})
              </h2>
              <p className="text-xs text-text-secondary">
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
                  className="surface-base rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isCredit ? (
                        <CreditCard className="size-3.5 text-primary shrink-0" />
                      ) : (
                        <Wallet className="size-3.5 text-income shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-foreground truncate">{link.externalAccountName}</span>
                      <Badge variant="outline" className="h-5 px-2 text-xs">
                        {connection.institutionName}
                      </Badge>
                    </div>
                    <div className="text-xs text-text-secondary">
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
                      <SelectTrigger size="sm" className="w-full border-warning-border">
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
        <TabsList variant="glass" className="grid w-full grid-cols-2 sm:inline-flex sm:w-fit h-auto gap-1 p-1">
          <TabsTrigger value="review" className="sm:flex-none px-3 py-2 text-xs sm:text-sm gap-1.5 min-w-0">
            <CheckCircle2 className="size-4 shrink-0" />
            <span className="truncate">Fila de Aprovação</span>
            <Badge
              variant={stagedCounts.pending > 0 ? "lavender" : "secondary"}
              className="h-5 px-1.5 text-xs tabular-financial shrink-0"
            >
              {stagedCounts.pending}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="connections" className="sm:flex-none px-3 py-2 text-xs sm:text-sm gap-1.5 min-w-0">
            <Link2 className="size-4 shrink-0" />
            <span className="truncate tabular-financial">Conexões ({connections.length})</span>
          </TabsTrigger>
          <TabsTrigger value="imported" className="sm:flex-none px-3 py-2 text-xs sm:text-sm gap-1.5 min-w-0">
            <Receipt className="size-4 shrink-0" />
            <span className="truncate tabular-financial">Importadas ({totalImportedTransactions})</span>
          </TabsTrigger>
          <TabsTrigger value="diagnostics" className="sm:flex-none px-3 py-2 text-xs sm:text-sm gap-1.5 min-w-0">
            <Eye className="size-4 shrink-0" />
            <span className="truncate">Diagnóstico</span>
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
            <EmptyState
              surface="glass"
              size="lg"
              icon={<Link2 className="size-5 text-primary" />}
              title="Nenhuma instituição conectada"
              description="Conecte seu banco via Pluggy Connect ou Vincular Item ID. Cada conta ou cartão retornado poderá ser apontado diretamente para seus cartões e contas já existentes."
              action={
                <Button
                  type="button"
                  variant="default"
                  onClick={handleOpenNewConnection}
                  disabled={!isConfigured || !tablesReady || isBusy}
                >
                  <Plus className="size-4" />
                  Conectar Primeiro Banco
                </Button>
              }
              secondaryAction={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setManualDialogOpen(true)}
                  disabled={!isConfigured || !tablesReady || isBusy}
                >
                  <KeyRound className="size-4" />
                  Vincular Item ID
                </Button>
              }
            />
          ) : (
            connections.map((conn) => {
              const statusMeta = getStatusBadgeConfig(conn.status);
              const isSyncingThis = syncingConnectionId === conn.id;

              return (
                <Card key={conn.id} variant="glass" className="p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-4 min-w-0">
                      <InstitutionAvatar
                        imageUrl={conn.institutionImageUrl}
                        name={conn.institutionName}
                        primaryColor={conn.institutionPrimaryColor}
                      />
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg font-semibold text-foreground truncate">{conn.institutionName}</h3>
                          <Badge className={statusMeta.className}>{statusMeta.label}</Badge>
                          {conn.executionStatus && (
                            <Badge variant="outline" className="font-mono text-xs">
                              {conn.executionStatus}
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary">
                          <span>Sincronizado: {formatSyncTime(conn.lastSyncedAt)}</span>
                          {conn.consentExpiresAt && (
                            <span className="tabular-financial">
                              Consentimento até {formatDateBr(conn.consentExpiresAt)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => void copyText(conn.externalItemId, "Item ID")}
                            className="inline-flex items-center gap-1 font-mono text-xs hover:text-foreground cursor-pointer"
                          >
                            <span>Item: {conn.externalItemId.slice(0, 8)}…</span>
                            <Copy className="size-3" />
                          </button>
                        </div>
                        {conn.lastErrorMessage && (
                          <p className="text-xs text-expense pt-0.5">{conn.lastErrorMessage}</p>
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
                      >
                        <Eye className="size-4 text-primary" />
                        Inspecionar API
                      </Button>

                      {statusMeta.needsReconnect && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenReconnect(conn.externalItemId)}
                          disabled={isBusy}
                          className="border-warning-border text-warning hover:bg-warning-soft"
                        >
                          <PlugZap className="size-4" />
                          Reconectar
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleSyncConnection(conn)}
                        isLoading={isSyncingThis}
                        disabled={isBusy}
                      >
                        {!isSyncingThis && <RefreshCw className="size-4" />}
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
                        className="text-expense hover:text-expense hover:bg-expense-soft"
                      >
                        <Trash2 className="size-4" />
                        Desconectar
                      </Button>
                    </div>
                  </div>

                  {/* Account Links Mapping */}
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between text-xs font-medium text-text-secondary">
                      <span className="tabular-financial">
                        Mapeamento de Contas e Cartões ({conn.accountLinks.length})
                      </span>
                      <span className="hidden sm:inline text-text-muted">
                        Aponte cada cartão/conta da Pluggy para o seu registro local (nunca criamos duplicados)
                      </span>
                    </div>

                    {conn.accountLinks.length === 0 ? (
                      <div className="surface-base rounded-2xl border-dashed p-4 text-xs text-text-secondary text-center">
                        Nenhuma conta vinculada ainda. Clique em <strong>Buscar p/ Fila</strong> para carregar as
                        contas e cartões.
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
                              className={cn(
                                "surface-base rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4",
                                !isMapped && "border-warning-border bg-warning-soft/20",
                              )}
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated text-primary">
                                  {isCredit ? <CreditCard className="size-5" /> : <Wallet className="size-5" />}
                                </div>
                                <div className="min-w-0 space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-semibold text-sm text-foreground truncate">
                                      {link.externalAccountName}
                                    </span>
                                    <Badge variant="secondary" className="h-5 px-2 text-xs">
                                      {getSubtypeLabel(link.externalAccountType, link.externalAccountSubtype)}
                                    </Badge>
                                    {!isMapped && (
                                      <Badge variant="warning" className="h-5 px-2 text-xs">
                                        Sem vínculo local
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary">
                                    {link.externalAccountNumber && (
                                      <span className="tabular-financial">Nº {link.externalAccountNumber}</span>
                                    )}
                                    <span className="font-medium text-foreground tabular-financial">
                                      {isCredit ? "Fatura/Saldo no banco: " : "Saldo no banco: "}
                                      {formatCurrency(link.lastKnownBalance, link.currencyCode)}
                                    </span>
                                    <span className="font-mono text-xs text-text-muted">
                                      ID: {link.externalAccountId.slice(0, 10)}…
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-col sm:flex-row sm:items-center gap-4 shrink-0">
                                <div className="w-full sm:w-64 space-y-1">
                                  <Label className="text-xs text-text-secondary">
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
                                    <SelectTrigger size="sm" className="w-full">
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

                                <div className="flex flex-wrap items-center gap-4 pt-1 sm:pt-4">
                                  <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer select-none">
                                    <Switch
                                      size="sm"
                                      checked={link.syncEnabled}
                                      disabled={isUpdatingThisLink}
                                      onCheckedChange={(checked) => {
                                        void handleUpdateLink(link, { syncEnabled: checked });
                                      }}
                                    />
                                    <span>Buscar p/ fila</span>
                                  </label>

                                  {!isCredit && (
                                    <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer select-none">
                                      <Switch
                                        size="sm"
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
          <Card variant="glass" className="p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-section-title text-foreground tabular-financial">
                  Transações Já Importadas no Banco ({totalImportedTransactions})
                </h2>
                <p className="text-xs text-text-secondary">
                  Mostrando até 250 registros mais recentes gravados na tabela principal com origem{" "}
                  <code className="font-mono text-foreground">pluggy:</code>.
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
                  >
                    <RotateCcw className="size-3.5" />
                    Reverter / Limpar Tudo
                  </Button>
                )}

                <div className="relative w-full sm:w-64">
                  <Search className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    inputSize="sm"
                    placeholder="Filtrar descrição, categoria..."
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>

                <div className="w-full sm:w-44">
                  <Select value={txTypeFilter} onValueChange={(v) => setTxTypeFilter(v as ImportedTxTypeFilter)}>
                    <SelectTrigger size="sm" className="w-full">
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
              <EmptyState
                surface="transparent"
                size="sm"
                icon={<Receipt className="size-5 text-text-secondary" />}
                title={
                  totalImportedTransactions === 0
                    ? "Nenhuma transação Pluggy importada"
                    : "Nenhuma transação encontrada"
                }
                description={
                  totalImportedTransactions === 0
                    ? "Use a aba Fila de Aprovação para revisar e aprovar lançamentos."
                    : "Ajuste a busca ou o filtro de tipo para visualizar os registros."
                }
              />
            ) : (
              <div className="surface-base rounded-2xl overflow-hidden">
                <Table>
                  <TableHeader className="bg-surface-elevated/60">
                    <TableRow className="hover:bg-transparent">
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
                          <TableCell className="text-xs text-text-secondary tabular-financial whitespace-nowrap">
                            {formatDateBr(tx.launchDate)}
                          </TableCell>
                          <TableCell>
                            <Badge className={cn("h-5 px-2 text-xs", typeMeta.className)}>{typeMeta.label}</Badge>
                          </TableCell>
                          <TableCell className="max-w-[260px]">
                            <div className="font-medium text-foreground truncate">{tx.description}</div>
                            {tx.installmentCurrent && tx.installmentTotal && (
                              <span className="text-xs text-text-secondary tabular-financial">
                                Parcela {tx.installmentCurrent}/{tx.installmentTotal}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-text-secondary">
                            {tx.creditCardName || tx.accountName || "—"}
                          </TableCell>
                          <TableCell className="text-xs text-text-secondary">{tx.categoryName}</TableCell>
                          <TableCell className="text-xs font-mono text-text-secondary tabular-financial">
                            {tx.competencyMonth}
                            {tx.invoiceMonth ? ` · Fat ${tx.invoiceMonth}` : ""}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-semibold tabular-financial whitespace-nowrap",
                              tx.type === "income" ? "text-income" : "text-foreground",
                            )}
                          >
                            {tx.type === "income" ? "+ " : "- "}
                            {formatCurrency(tx.amount)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB 4: DIAGNOSTICS & LIVE PLUGGY INSPECTOR                    */}
        {/* ============================================================ */}
        <TabsContent value="diagnostics" className="space-y-5">
          {/* Diagnostics & Env */}
          <Card variant="glass" className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-primary/30 bg-primary/14 text-primary">
                  <ShieldCheck className="size-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-section-title text-foreground">Status da Integração Pluggy</span>
                    {isConfigured && tablesReady ? (
                      <Badge variant="success">
                        <CheckCircle2 className="size-3" />
                        Pronta para uso
                      </Badge>
                    ) : (
                      <Badge variant="warning">
                        <AlertTriangle className="size-3" />
                        Ação pendente
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-text-secondary">
                    Ambiente: <span className="font-mono text-foreground">{diagnostics.nodeEnv}</span> · Sandbox
                    padrão: <span className="font-mono text-foreground">{String(diagnostics.includeSandbox)}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="surface-base flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-text-secondary cursor-pointer select-none">
                  <Switch size="sm" checked={sandboxEnabled} onCheckedChange={setSandboxEnabled} />
                  <span>Incluir Sandbox no teste/widget</span>
                </label>

                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={handleTestPluggyApi}
                  isLoading={isTestingApi}
                  disabled={!isConfigured || isTestingApi}
                >
                  {!isTestingApi && <Activity className="size-4 text-primary" />}
                  Testar API Pluggy
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <EnvPill
                ok={diagnostics.hasClientId}
                label="PLUGGY_CLIENT_ID"
                detail={diagnostics.hasClientId ? "OK" : "Faltando"}
              />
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

            <div className="surface-base rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <span className="text-xs font-medium text-text-secondary block">
                  Endpoint do Webhook Pluggy (copie para o painel Pluggy Dashboard)
                </span>
                <code className="text-xs font-mono text-foreground break-all">{webhookEndpointUrl}</code>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void copyText(webhookEndpointUrl, "URL do Webhook")}
                className="shrink-0"
              >
                <Copy className="size-3.5" />
                Copiar URL
              </Button>
            </div>

            {!isConfigured && (
              <div className="rounded-2xl border border-warning-border bg-warning-soft/35 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-warning">
                  <Terminal className="size-4" />
                  <span>Credenciais Pluggy ausentes no servidor</span>
                </div>
                <pre className="surface-base text-xs rounded-xl p-3 overflow-x-auto font-mono text-aurora-mint">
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
                    ? "rounded-2xl border border-income-border bg-income-soft/35 p-4 space-y-3"
                    : "rounded-2xl border border-expense-border bg-expense-soft/35 p-4 space-y-2"
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {apiTestResult.success ? (
                      <CheckCircle2 className="size-4 text-income" />
                    ) : (
                      <XCircle className="size-4 text-expense" />
                    )}
                    <span className="text-sm font-semibold text-foreground">
                      {apiTestResult.success ? "Conexão com Pluggy validada!" : "Falha no teste Pluggy"}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-text-secondary tabular-financial">
                    {apiTestResult.latencyMs}ms
                  </span>
                </div>
                {apiTestResult.success ? (
                  <div className="space-y-2">
                    <p className="text-xs text-text-secondary tabular-financial">
                      Connect Token OK · {apiTestResult.totalConnectors} conectores (
                      {apiTestResult.openFinanceConnectors} Open Finance · {apiTestResult.sandboxConnectors} Sandbox).
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {apiTestResult.sampleConnectors.map((c) => (
                        <Badge key={c.id} variant="outline" className="text-xs">
                          #{c.id} {c.name}
                          {c.isSandbox ? " · Sandbox" : c.isOpenFinance ? " · OF" : ""}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-expense">{apiTestResult.error}</p>
                )}
              </div>
            )}
          </Card>

          {/* Live Pluggy Inspector */}
          <Card variant="glass" className="p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-section-title text-foreground">
                  Inspetor Pluggy em Tempo Real (Somente Leitura)
                </h2>
                <p className="text-xs text-text-secondary">
                  Consulta diretamente a API da Pluggy para listar contas, saldos, caixinhas, faturas, empréstimos,
                  investimentos e simular a classificação das transações.
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <div className="w-full sm:w-56 space-y-1">
                  <Label className="text-xs text-text-secondary">Instituição conectada</Label>
                  <Select
                    value={effectiveInspectorConnectionId}
                    onValueChange={setInspectorConnectionId}
                    disabled={connections.length === 0 || isInspecting}
                  >
                    <SelectTrigger size="sm" className="w-full">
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
                  <Label className="text-xs text-text-secondary">Período</Label>
                  <Select
                    value={String(inspectorDays)}
                    onValueChange={(v) => setInspectorDays(Number.parseInt(v, 10))}
                    disabled={isInspecting}
                  >
                    <SelectTrigger size="sm" className="w-full">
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
                  size="sm"
                  variant="default"
                  onClick={() => void runLiveInspection(effectiveInspectorConnectionId, inspectorDays)}
                  isLoading={isInspecting}
                  disabled={!isConfigured || !effectiveInspectorConnectionId || isInspecting}
                >
                  {!isInspecting && <Eye className="size-4" />}
                  {isInspecting ? "Consultando Pluggy..." : "Consultar API Pluggy"}
                </Button>
              </div>
            </div>

            {connections.length === 0 && (
              <div className="surface-base rounded-2xl border-dashed p-6 text-center text-xs text-text-secondary">
                Conecte uma instituição na aba <strong>Conexões &amp; Mapeamento</strong> para inspecionar dados ao
                vivo.
              </div>
            )}

            {inspectionError && (
              <div className="rounded-2xl border border-expense-border bg-expense-soft p-4 text-xs text-expense flex items-start gap-2">
                <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                <span>{inspectionError}</span>
              </div>
            )}
          </Card>

          {inspectionData && (
            <div className="space-y-5">
              {/* Item Health */}
              <Card variant="glass" className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-semibold text-foreground">{inspectionData.item.connectorName}</h3>
                    <Badge className={getStatusBadgeConfig(inspectionData.item.status).className}>
                      {inspectionData.item.status}
                    </Badge>
                    <Badge variant="outline" className="font-mono text-xs">
                      {inspectionData.item.executionStatus}
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      Saúde: {inspectionData.item.healthStatus}
                    </Badge>
                  </div>
                  <span className="text-xs text-text-secondary">
                    Consultado: {formatSyncTime(inspectionData.inspectedAt)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="surface-base rounded-2xl p-3 space-y-0.5">
                    <span className="text-text-secondary block">Item ID / Conector</span>
                    <span className="font-mono text-foreground break-all">
                      {inspectionData.item.id} (#{inspectionData.item.connectorId})
                    </span>
                  </div>
                  <div className="surface-base rounded-2xl p-3 space-y-0.5">
                    <span className="text-text-secondary block">Última atualização no banco</span>
                    <span className="text-foreground">{formatSyncTime(inspectionData.item.lastUpdatedAt)}</span>
                  </div>
                  <div className="surface-base rounded-2xl p-3 space-y-0.5">
                    <span className="text-text-secondary block">Expiração do Consentimento</span>
                    <span className="text-foreground tabular-financial">
                      {inspectionData.item.consentExpiresAt
                        ? formatDateBr(inspectionData.item.consentExpiresAt)
                        : "Não informado"}
                    </span>
                  </div>
                  <div className="surface-base rounded-2xl p-3 space-y-0.5">
                    <span className="text-text-secondary block">Próximo Auto-Sync Pluggy</span>
                    <span className="text-foreground">
                      {inspectionData.item.nextAutoSyncAt
                        ? formatSyncTime(inspectionData.item.nextAutoSyncAt)
                        : "Não agendado"}
                    </span>
                  </div>
                </div>
              </Card>

              {/* Accounts & Reserved Balances */}
              <Card variant="glass" className="p-5 space-y-4">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Landmark className="size-4 text-primary" />
                  Contas &amp; Caixinhas Retornadas pela API ({inspectionData.accounts.length})
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {inspectionData.accounts.map((acc) => (
                    <div key={acc.id} className="surface-base rounded-2xl p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-foreground truncate">{acc.name}</div>
                          <div className="text-xs text-text-secondary">
                            {acc.type} · {acc.subtype} · Nº {acc.number}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-foreground tabular-financial">
                            {formatCurrency(acc.balance, acc.currencyCode)}
                          </div>
                          <div className="text-xs font-mono text-text-muted">{acc.id.slice(0, 12)}…</div>
                        </div>
                      </div>

                      {acc.type === "CREDIT" && (
                        <div className="grid grid-cols-2 gap-2 text-xs rounded-xl border border-border/60 bg-background/45 p-2.5">
                          <div>
                            <span className="text-text-secondary block">Limite total</span>
                            <span className="font-semibold text-foreground tabular-financial">
                              {formatCurrency(acc.creditLimit, acc.currencyCode)}
                            </span>
                          </div>
                          <div>
                            <span className="text-text-secondary block">Disponível</span>
                            <span className="font-semibold text-foreground tabular-financial">
                              {formatCurrency(acc.availableCreditLimit, acc.currencyCode)}
                            </span>
                          </div>
                          <div>
                            <span className="text-text-secondary block">Fechamento</span>
                            <span className="tabular-financial">{formatDateBr(acc.balanceCloseDate)}</span>
                          </div>
                          <div>
                            <span className="text-text-secondary block">Vencimento</span>
                            <span className="tabular-financial">{formatDateBr(acc.balanceDueDate)}</span>
                          </div>
                        </div>
                      )}

                      {acc.reservedBalances.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                            <PiggyBank className="size-3.5 text-income" />
                            Caixinhas / Saldo Reservado ({acc.reservedBalances.length})
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {acc.reservedBalances.map((rb, idx) => (
                              <Badge key={`${acc.id}-rb-${idx}`} variant="success" className="tabular-financial">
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
                <Card variant="glass" className="p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <CreditCard className="size-4 text-primary" />
                    Faturas Oficiais (fetchCreditCardBills)
                  </h3>
                  {inspectionData.bills.errors.length > 0 && (
                    <p className="text-xs text-warning">{inspectionData.bills.errors.join(" | ")}</p>
                  )}
                  {inspectionData.bills.items.length > 0 && (
                    <div className="surface-base rounded-2xl overflow-hidden">
                      <Table>
                        <TableHeader className="bg-surface-elevated/60">
                          <TableRow className="hover:bg-transparent">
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
                              <TableCell className="text-xs tabular-financial">
                                {formatDateBr(bill.billClosingDate)}
                              </TableCell>
                              <TableCell className="text-xs tabular-financial">
                                {formatDateBr(bill.dueDate)}
                              </TableCell>
                              <TableCell className="text-xs tabular-financial">
                                {bill.paymentsCount} registro(s)
                              </TableCell>
                              <TableCell className="text-right text-xs tabular-financial">
                                {formatCurrency(bill.minimumPaymentAmount)}
                              </TableCell>
                              <TableCell className="text-right font-semibold text-xs tabular-financial">
                                {formatCurrency(bill.totalAmount)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </Card>
              )}

              {/* Loans & Investments */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card variant="glass" className="p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Banknote className="size-4 text-primary" />
                    Empréstimos · {inspectionData.loans.items.length}
                  </h3>
                  {!inspectionData.loans.available ? (
                    <p className="text-xs text-text-secondary">{inspectionData.loans.error}</p>
                  ) : inspectionData.loans.items.length === 0 ? (
                    <p className="text-xs text-text-secondary">Nenhum contrato de empréstimo retornado.</p>
                  ) : (
                    <div className="space-y-2">
                      {inspectionData.loans.items.map((loan) => (
                        <div
                          key={loan.id}
                          className="surface-base rounded-xl p-3 text-xs flex justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-foreground">{loan.productName}</div>
                            <div className="text-text-secondary tabular-financial">
                              Parcelas: {loan.paidInstallments ?? 0}/{loan.totalInstallments ?? "?"}
                            </div>
                          </div>
                          <div className="text-right tabular-financial">
                            <div className="font-semibold text-foreground">
                              {formatCurrency(loan.outstandingBalance)}
                            </div>
                            <div className="text-text-secondary">
                              Contrato: {formatCurrency(loan.contractAmount)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card variant="glass" className="p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <TrendingUp className="size-4 text-income" />
                    Investimentos · {inspectionData.investments.items.length}
                  </h3>
                  {!inspectionData.investments.available ? (
                    <p className="text-xs text-text-secondary">{inspectionData.investments.error}</p>
                  ) : inspectionData.investments.items.length === 0 ? (
                    <p className="text-xs text-text-secondary">Nenhum investimento retornado.</p>
                  ) : (
                    <div className="space-y-2">
                      {inspectionData.investments.items.map((inv) => (
                        <div
                          key={inv.id}
                          className="surface-base rounded-xl p-3 text-xs flex justify-between gap-2"
                        >
                          <div>
                            <div className="font-semibold text-foreground">{inv.name}</div>
                            <div className="text-text-secondary">
                              {inv.type}
                              {inv.subtype ? ` · ${inv.subtype}` : ""}
                            </div>
                          </div>
                          <div className="text-right tabular-financial">
                            <div className="font-semibold text-foreground">{formatCurrency(inv.balance)}</div>
                            {inv.amountProfit !== null && (
                              <div className="text-income">Lucro: {formatCurrency(inv.amountProfit)}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              {/* Live Transactions Classification Preview */}
              <Card variant="glass" className="p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Prévia ao Vivo da API (últimos {inspectionData.daysBack} dias)
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="success" className="tabular-financial">
                      Novas p/ fila: {previewCounts.willImport}
                    </Badge>
                    <Badge variant="outline" className="tabular-financial">
                      Já importadas: {previewCounts.alreadyImported}
                    </Badge>
                    <Badge variant="warning" className="tabular-financial">
                      Ignoradas: {previewCounts.willSkip}
                    </Badge>
                  </div>
                </div>

                {inspectionData.transactionsPreview.length === 0 ? (
                  <p className="text-xs text-text-secondary">
                    Nenhuma transação encontrada na janela de {inspectionData.daysBack} dias.
                  </p>
                ) : (
                  <div className="surface-base rounded-2xl overflow-hidden">
                    <Table>
                      <TableHeader className="bg-surface-elevated/60">
                        <TableRow className="hover:bg-transparent">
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
                            <TableCell className="text-xs tabular-financial whitespace-nowrap">
                              {formatDateBr(tx.date)}
                            </TableCell>
                            <TableCell className="text-xs text-text-secondary">{tx.accountName}</TableCell>
                            <TableCell className="text-xs max-w-[240px]">
                              <div className="font-medium text-foreground truncate">{tx.description}</div>
                              <div className="text-xs text-text-muted">
                                {tx.rawType} · {tx.status}
                                {tx.installments ? ` · Parcela ${tx.installments}` : ""}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-text-secondary">{tx.pluggyCategory || "—"}</TableCell>
                            <TableCell>
                              {tx.mappedAction === "will_import" && (
                                <Badge variant="success" className="h-5 px-2 text-xs">
                                  Nova → Fila de revisão
                                </Badge>
                              )}
                              {tx.mappedAction === "already_imported" && (
                                <Badge variant="outline" className="h-5 px-2 text-xs text-text-secondary">
                                  Já importada
                                </Badge>
                              )}
                              {tx.mappedAction === "will_skip" && (
                                <Badge variant="warning" className="h-5 px-2 text-xs">
                                  Ignorada
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-xs">
                              {tx.mappedAction === "will_skip" ? (
                                <span className="text-warning">{getSkipReasonLabel(tx.skipReason)}</span>
                              ) : (
                                <div>
                                  <span>{tx.mappedCategoryName}</span>
                                  <span className="text-xs text-text-secondary block font-mono tabular-financial">
                                    {tx.mappedType} · Comp {tx.mappedCompetencyMonth}
                                    {tx.mappedInvoiceMonth ? ` · Fat ${tx.mappedInvoiceMonth}` : ""}
                                  </span>
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-right text-xs font-semibold tabular-financial whitespace-nowrap">
                              {formatCurrency(tx.rawAmount)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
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
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Vincular Item ID do Pluggy</DialogTitle>
            <DialogDescription>
              Útil para conexões feitas no <strong>Meu Pluggy</strong> ou criadas via API/Sandbox. Cole o{" "}
              <code className="text-xs font-mono">itemId</code> abaixo para carregar os lançamentos para revisão.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleManualConnect} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pluggy-item-id" className="text-field-label">
                Item ID
              </Label>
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
                variant="outline"
                onClick={() => setManualDialogOpen(false)}
                disabled={isConnectingManual}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                isLoading={isConnectingManual}
                disabled={isConnectingManual || !manualItemId.trim()}
              >
                {isConnectingManual ? "Vinculando..." : "Vincular e Buscar p/ Fila"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Safe Rollback Modal */}
      <Dialog open={rollbackDialogOpen} onOpenChange={setRollbackDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-expense">
              <RotateCcw className="size-5" />
              Reverter Importação Pluggy &amp; Limpar Itens Criados
            </DialogTitle>
            <DialogDescription>
              Escolha exatamente o que deseja remover. Contas, cartões e categorias que possuam lançamentos manuais ou
              fixos ficam protegidos e nunca são apagados.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
            <label className="surface-base flex items-start gap-3 rounded-2xl p-3.5 cursor-pointer">
              <Checkbox
                checked={rollbackDeleteTxs}
                onCheckedChange={(checked) => setRollbackDeleteTxs(checked === true)}
                disabled={totalImportedTransactions === 0 || isRollingBack}
                className="mt-0.5"
              />
              <div className="space-y-0.5 text-xs">
                <div className="font-semibold text-foreground tabular-financial">
                  Excluir lançamentos importados automaticamente ({totalImportedTransactions})
                </div>
                <div className="text-text-secondary">
                  Apaga transações rastreadas da Pluggy (<code className="font-mono">pluggy:</code> / assinatura Open
                  Finance) sem distorcer o saldo de contas mantidas. Lançamentos manuais nunca são removidos.
                </div>
              </div>
            </label>

            {autoCreatedOpenFinanceCategoriesCount > 0 && (
              <label className="surface-base flex items-start gap-3 rounded-2xl p-3.5 cursor-pointer">
                <Checkbox
                  checked={rollbackDeleteCategories}
                  onCheckedChange={(checked) => setRollbackDeleteCategories(checked === true)}
                  disabled={isRollingBack}
                  className="mt-0.5"
                />
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-foreground tabular-financial">
                    Excluir categoria(s) &ldquo;Open Finance&rdquo; criadas automaticamente (
                    {autoCreatedOpenFinanceCategoriesCount})
                  </div>
                  <div className="text-text-secondary">
                    Remove a categoria automática criada na importação antiga caso fique vazia (sem lançamentos manuais,
                    fixos ou orçamentos).
                  </div>
                </div>
              </label>
            )}

            {rollbackCandidates.length > 0 && (
              <div className="space-y-2">
                <Label className="text-field-label">Cartões e Contas detectados</Label>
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
                      className={cn(
                        "surface-base flex items-start gap-3 rounded-2xl p-3 text-xs",
                        candidate.canSafelyDelete
                          ? "cursor-pointer"
                          : "border-warning-border bg-warning-soft/20 opacity-85 cursor-not-allowed",
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(c) => toggleCandidate(c === true)}
                        disabled={!candidate.canSafelyDelete || isRollingBack}
                        className="mt-0.5"
                      />
                      <div className="flex-1 space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="h-5 px-2 text-xs">
                            {isCard ? "Cartão" : "Conta"}
                          </Badge>
                          <span className="font-semibold text-foreground truncate">{candidate.name}</span>
                          {!candidate.canSafelyDelete && (
                            <Badge variant="warning" className="h-5 px-2 text-xs">
                              Protegido (tem lançamentos manuais/fixos)
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-text-secondary tabular-financial">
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
              variant="outline"
              onClick={() => setRollbackDialogOpen(false)}
              disabled={isRollingBack}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmRollback()}
              isLoading={isRollingBack}
              disabled={isRollingBack}
            >
              {isRollingBack ? "Revertendo..." : "Confirmar Reversão"}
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
              <Unlink className="size-5 text-expense" />
              Desconectar {disconnectTarget?.institutionName}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              A sincronização desta instituição será encerrada. Suas transações já importadas e seus cartões/contas
              locais permanecerão preservados.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <label className="surface-base flex items-center justify-between gap-3 rounded-2xl p-3.5 text-sm cursor-pointer">
            <div className="space-y-0.5">
              <span className="font-medium text-foreground block">Remover também da Pluggy</span>
              <span className="text-xs text-text-secondary block">
                Revoga o item diretamente na API da Pluggy além de desvincular localmente
              </span>
            </div>
            <Switch checked={deleteRemoteItem} onCheckedChange={setDeleteRemoteItem} disabled={isDisconnecting} />
          </label>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDisconnecting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDisconnect();
              }}
              disabled={isDisconnecting}
            >
              {isDisconnecting ? "Desconectando..." : "Desconectar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
