"use client";

import {
  analyzeInvoiceReconciliation,
  applyInvoiceReconciliation,
  MatchedReconciliationItem,
  ToAddReconciliationItem,
  ToRemoveReconciliationItem,
} from "@/app/actions/invoice-reconciliation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DatePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingState } from "@/components/ui/loading-spinner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Link2Off,
  Plus,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

export interface ReconciliationCategoryOption {
  id: number;
  name: string;
  type?: string;
  subcategories?: {
    id: number;
    name: string;
    categoryId: number;
  }[];
}

interface EditableAddRow extends ToAddReconciliationItem {
  selected: boolean;
}

interface EditableRemoveRow extends ToRemoveReconciliationItem {
  selected: boolean;
}

interface InvoiceReconciliationViewProps {
  creditCardId: number;
  competencyMonth: string;
  currentTotal: number;
  isInvoicePaid: boolean;
  categories: ReconciliationCategoryOption[];
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

function normalizeIsoDate(raw: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const parsed = new Date(`${raw}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return raw;
    }
  }
  return "";
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Erro ao ler o arquivo PDF."));
    reader.readAsDataURL(file);
  });
}

export function InvoiceReconciliationView({
  creditCardId,
  competencyMonth,
  currentTotal,
  isInvoicePaid,
  categories,
}: InvoiceReconciliationViewProps) {
  const router = useRouter();
  const [step, setStep] = useState<"upload" | "analyzing" | "review">("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [bankTotal, setBankTotal] = useState<number>(0);
  const [appTotal, setAppTotal] = useState<number>(currentTotal);
  const [addRows, setAddRows] = useState<EditableAddRow[]>([]);
  const [removeRows, setRemoveRows] = useState<EditableRemoveRow[]>([]);
  const [matchedRows, setMatchedRows] = useState<MatchedReconciliationItem[]>([]);
  const [defaultStatus, setDefaultStatus] = useState<"pending" | "paid">(isInvoicePaid ? "paid" : "pending");

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const expenseCategories = useMemo(
    () => categories.filter((c) => !c.type || c.type === "expense"),
    [categories],
  );

  const handleFileSelect = (file: File | undefined) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === "application/pdf" || lowerName.endsWith(".pdf");
    const isCsv =
      file.type === "text/csv" || lowerName.endsWith(".csv") || file.type === "application/vnd.ms-excel";

    if (!isPdf && !isCsv) {
      const msg = "Formato inválido. Selecione um arquivo .CSV ou .PDF.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      const msg = "O arquivo excede o limite máximo de 10 MB.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    setErrorMessage(null);
    setSelectedFile(file);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      const msg = "Selecione um arquivo CSV ou PDF da fatura.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    setErrorMessage(null);
    setStep("analyzing");
    try {
      const isPdf =
        selectedFile.type === "application/pdf" || selectedFile.name.toLowerCase().endsWith(".pdf");

      const filePayload = isPdf
        ? { fileType: "pdf" as const, base64: await readFileAsBase64(selectedFile) }
        : { fileType: "csv" as const, text: await selectedFile.text() };

      const response = await analyzeInvoiceReconciliation({
        creditCardId,
        competencyMonth,
        file: filePayload,
      });

      if (!response.success) {
        setErrorMessage(response.error);
        toast.error(response.error);
        setStep("upload");
        return;
      }

      setBankTotal(response.data.invoiceTotal);
      setAppTotal(response.data.appTotal);
      setAddRows(response.data.toAdd.map((item) => ({ ...item, selected: true })));
      setRemoveRows(response.data.toRemove.map((item) => ({ ...item, selected: true })));
      setMatchedRows(response.data.matched);
      setStep("review");
    } catch (error) {
      console.error(error);
      const msg =
        error instanceof Error && error.message
          ? `Erro ao processar o arquivo: ${error.message}`
          : "Erro inesperado ao processar o arquivo.";
      setErrorMessage(msg);
      toast.error(msg);
      setStep("upload");
    }
  };

  const selectedAddTotal = useMemo(
    () => addRows.filter((r) => r.selected).reduce((acc, r) => acc + Number(r.amount || 0), 0),
    [addRows],
  );

  const selectedRemoveTotal = useMemo(
    () => removeRows.filter((r) => r.selected).reduce((acc, r) => acc + Number(r.appAmount || 0), 0),
    [removeRows],
  );

  const projectedAppTotal = useMemo(
    () => appTotal + selectedAddTotal - selectedRemoveTotal,
    [appTotal, selectedAddTotal, selectedRemoveTotal],
  );

  const remainingDiff = useMemo(() => bankTotal - projectedAppTotal, [bankTotal, projectedAppTotal]);
  const isBalanced = Math.abs(remainingDiff) < 0.01;

  const selectedAddCount = useMemo(() => addRows.filter((r) => r.selected).length, [addRows]);
  const selectedRemoveCount = useMemo(() => removeRows.filter((r) => r.selected).length, [removeRows]);

  const handleUpdateAddRow = <K extends keyof EditableAddRow>(
    tempId: string,
    field: K,
    value: EditableAddRow[K],
  ) => {
    setAddRows((prev) =>
      prev.map((row) => {
        if (row.tempId !== tempId) return row;
        const updated = { ...row, [field]: value };
        if (field === "suggestedCategoryId") {
          updated.suggestedSubcategoryId = null;
        }
        return updated;
      }),
    );
  };

  const handleAddManualRow = () => {
    const firstCat = expenseCategories[0];
    setAddRows((prev) => [
      ...prev,
      {
        tempId: `manual-${Date.now()}`,
        description: "Novo lançamento",
        amount: Math.abs(remainingDiff) >= 0.01 ? Number(Math.abs(remainingDiff).toFixed(2)) : 0,
        date: `${competencyMonth}-01`,
        suggestedCategoryId: firstCat?.id ?? null,
        suggestedSubcategoryId: firstCat?.subcategories?.[0]?.id ?? null,
        installmentCurrent: null,
        installmentTotal: null,
        reason: "Adicionado manualmente na conciliação",
        selected: true,
      },
    ]);
  };

  const handleDeleteAddRow = (tempId: string) => {
    setAddRows((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  const handleUnlinkMatched = (item: MatchedReconciliationItem) => {
    setMatchedRows((prev) => prev.filter((m) => m.appTransactionId !== item.appTransactionId));
    setAddRows((prev) => [
      {
        tempId: `unlinked-${item.appTransactionId}-${Date.now()}`,
        description: item.bankDescription,
        amount: item.bankAmount,
        date: item.bankDate,
        suggestedCategoryId: expenseCategories[0]?.id ?? null,
        suggestedSubcategoryId: null,
        installmentCurrent: null,
        installmentTotal: null,
        reason: "Desvinculado manualmente pelo usuário",
        selected: true,
      },
      ...prev,
    ]);
    setRemoveRows((prev) => [
      {
        appTransactionId: item.appTransactionId,
        appDescription: item.appDescription,
        appAmount: item.appAmount,
        appDate: item.appDate,
        categoryName: null,
        installmentInfo: null,
        reason: "Desvinculado manualmente pelo usuário",
        selected: true,
      },
      ...prev,
    ]);
  };

  const handleApply = async () => {
    const selectedAdditions = addRows.filter((r) => r.selected);
    const selectedRemovals = removeRows.filter((r) => r.selected);

    if (selectedAdditions.length === 0 && selectedRemovals.length === 0) {
      toast.error("Selecione ao menos uma adição ou remoção para aplicar.");
      return;
    }

    for (const item of selectedAdditions) {
      if (!item.description.trim()) {
        toast.error("Preencha a descrição de todos os itens selecionados para adição.");
        return;
      }
      if (Math.abs(item.amount) < 0.01) {
        toast.error(`Informe um valor válido para "${item.description}".`);
        return;
      }
    }

    setIsApplying(true);
    const res = await applyInvoiceReconciliation({
      creditCardId,
      competencyMonth,
      defaultStatus,
      additions: selectedAdditions.map((a) => ({
        description: a.description.trim(),
        amount: Number(a.amount),
        date: a.date,
        categoryId: a.suggestedCategoryId,
        subcategoryId: a.suggestedSubcategoryId,
        installmentCurrent: a.installmentCurrent,
        installmentTotal: a.installmentTotal,
      })),
      removalIds: selectedRemovals.map((r) => r.appTransactionId),
    });
    setIsApplying(false);

    if (!res.success) {
      toast.error(res.error);
      return;
    }

    toast.success(
      `Conciliação aplicada: ${res.addedCount} adicionada(s) e ${res.removedCount} removida(s).`,
    );
    router.push(`/credit-cards/${creditCardId}?month=${competencyMonth}`);
    router.refresh();
  };

  if (step === "upload") {
    return (
      <Card variant="glass">
        <CardHeader>
          <CardTitle className="text-section-title flex items-center gap-2">
            <Sparkles className="size-5 text-primary" />
            Importar Fatura (CSV ou PDF)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div
            role="button"
            tabIndex={0}
            aria-label="Área para envio de fatura em CSV ou PDF"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFileSelect(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={cn(
              "rounded-2xl border-2 border-dashed p-10 sm:p-14 text-center cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-200 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35",
              isDragging
                ? "border-primary bg-primary/10 shadow-[var(--shadow-aurora-glow)]"
                : "surface-base border-border hover:border-primary/50 hover:bg-surface-elevated/45",
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.pdf,application/pdf,text/csv"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
            />
            <UploadCloud className="size-12 mx-auto mb-3 text-primary" />
            <p className="font-medium text-base text-foreground">
              Arraste sua fatura aqui ou clique para selecionar
            </p>
            <p className="text-subtitle mt-1">
              Suporta arquivos <strong className="text-foreground">.PDF</strong> ou{" "}
              <strong className="text-foreground">.CSV</strong> de qualquer banco (máx. 10 MB)
            </p>

            {selectedFile && (
              <div className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/15 border border-primary/30 text-sm">
                {selectedFile.name.toLowerCase().endsWith(".pdf") ? (
                  <FileText className="size-4 text-primary shrink-0" />
                ) : (
                  <FileSpreadsheet className="size-4 text-income shrink-0" />
                )}
                <span className="font-medium text-foreground truncate max-w-[320px]">{selectedFile.name}</span>
                <span className="text-xs text-text-secondary tabular-financial">
                  ({(selectedFile.size / 1024).toFixed(0)} KB)
                </span>
              </div>
            )}
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-expense-border bg-expense-soft px-4 py-3 text-sm text-expense"
            >
              <AlertTriangle className="size-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <p className="text-xs text-text-secondary tabular-financial">
              Total atual cadastrado nesta fatura no app:{" "}
              <strong className="text-foreground">{formatCurrency(currentTotal)}</strong>
            </p>
            <Button onClick={handleAnalyze} disabled={!selectedFile} size="lg" className="w-full sm:w-auto gap-2">
              <FileUp className="size-4" />
              Analisar Fatura com IA
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (step === "analyzing") {
    return (
      <Card variant="glass">
        <CardContent className="py-16">
          <LoadingState
            variant="spinner"
            size={36}
            label="Analisando fatura com IA..."
            description="Extraindo lançamentos e cruzando por valor e descrição com as despesas do app."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Resumo Matemático em Tempo Real */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card variant="glass" className="py-0">
          <CardContent className="p-4 space-y-1.5">
            <Label htmlFor="reconcile-bank-total" className="text-field-label">
              Total na Fatura (Banco)
            </Label>
            <CurrencyInput
              id="reconcile-bank-total"
              name="bankTotal"
              value={bankTotal}
              onValueChange={setBankTotal}
              className="text-base font-bold"
            />
          </CardContent>
        </Card>

        <Card variant="glass" className="py-0">
          <CardContent className="p-4 space-y-1.5">
            <p className="text-field-label">Total Atual no App</p>
            <p className="text-metric-sm text-foreground tabular-financial pt-1">{formatCurrency(appTotal)}</p>
          </CardContent>
        </Card>

        <Card variant="glass" className="py-0">
          <CardContent className="p-4 space-y-1.5">
            <p className="text-field-label">Total Pós-Conciliação</p>
            <p className="text-metric-sm text-foreground tabular-financial pt-0.5">
              {formatCurrency(projectedAppTotal)}
            </p>
            <p className="text-xs text-text-secondary tabular-financial">
              <span className="text-income">+{formatCurrency(selectedAddTotal)}</span> /{" "}
              <span className="text-expense">-{formatCurrency(selectedRemoveTotal)}</span>
            </p>
          </CardContent>
        </Card>

        <Card
          variant="glass"
          className={cn(
            "py-0",
            isBalanced ? "border-income-border bg-income-soft" : "border-warning-border bg-warning-soft",
          )}
        >
          <CardContent className="p-4 space-y-2">
            <p className="text-field-label">Diferença Restante</p>
            <div>
              {isBalanced ? (
                <Badge variant="success" className="tabular-financial h-auto py-1 px-2.5 text-sm gap-1.5">
                  <CheckCircle2 className="size-4" />
                  R$ 0,00 — Batendo!
                </Badge>
              ) : (
                <Badge variant="warning" className="tabular-financial h-auto py-1 px-2.5 text-sm gap-1.5">
                  <AlertTriangle className="size-4" />
                  {remainingDiff > 0 ? `+${formatCurrency(remainingDiff)}` : formatCurrency(remainingDiff)}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Abas do Grid */}
      <Tabs defaultValue="adjustments" className="space-y-4">
        <TabsList variant="glass" className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="adjustments" className="tabular-financial">
            Sugestões de Ajuste ({addRows.length + removeRows.length})
          </TabsTrigger>
          <TabsTrigger value="matched" className="tabular-financial">
            Conciliados pela IA ({matchedRows.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="adjustments" className="space-y-6">
          {/* Faltam no App (Adições) */}
          <Card variant="glass">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3 flex-wrap">
              <CardTitle className="text-section-title text-income tabular-financial">
                Faltam no App — Sugestões de Adição ({addRows.length})
              </CardTitle>
              <Button type="button" variant="outline" size="sm" onClick={handleAddManualRow} className="gap-1.5">
                <Plus className="size-4" />
                Adicionar linha
              </Button>
            </CardHeader>
            <CardContent>
              {addRows.length === 0 ? (
                <EmptyState
                  title="Nenhuma despesa faltando no app."
                  surface="transparent"
                  size="sm"
                />
              ) : (
                <div className="surface-base rounded-2xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-surface-elevated/55">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-10"></TableHead>
                        <TableHead className="min-w-[240px]">Descrição</TableHead>
                        <TableHead className="w-[155px]">Data</TableHead>
                        <TableHead className="w-[150px]">Valor (R$)</TableHead>
                        <TableHead className="min-w-[180px]">Categoria</TableHead>
                        <TableHead className="min-w-[170px]">Subcategoria</TableHead>
                        <TableHead className="w-12"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {addRows.map((row) => {
                        const selectedCat = expenseCategories.find((c) => c.id === row.suggestedCategoryId);
                        const subs = selectedCat?.subcategories ?? [];
                        return (
                          <TableRow key={row.tempId} className={cn(!row.selected && "opacity-55")}>
                            <TableCell>
                              <Checkbox
                                checked={row.selected}
                                onCheckedChange={(checked) => handleUpdateAddRow(row.tempId, "selected", checked === true)}
                                aria-label={`Selecionar ${row.description}`}
                              />
                            </TableCell>
                            <TableCell className="space-y-1 whitespace-normal">
                              <Input
                                value={row.description}
                                inputSize="sm"
                                onChange={(e) => handleUpdateAddRow(row.tempId, "description", e.target.value)}
                              />
                              <p className="text-xs text-text-secondary line-clamp-2" title={row.reason}>
                                {row.reason}
                              </p>
                            </TableCell>
                            <TableCell>
                              <DatePicker
                                value={normalizeIsoDate(row.date)}
                                onChange={(val) => handleUpdateAddRow(row.tempId, "date", val)}
                                className="h-8 rounded-lg px-2.5 text-xs w-[142px]"
                              />
                            </TableCell>
                            <TableCell>
                              <CurrencyInput
                                name={`amount-${row.tempId}`}
                                value={row.amount}
                                inputSize="sm"
                                onValueChange={(val) => handleUpdateAddRow(row.tempId, "amount", val)}
                              />
                            </TableCell>
                            <TableCell>
                              <Select
                                value={row.suggestedCategoryId ? String(row.suggestedCategoryId) : "none"}
                                onValueChange={(val) =>
                                  handleUpdateAddRow(
                                    row.tempId,
                                    "suggestedCategoryId",
                                    val === "none" ? null : Number(val),
                                  )
                                }
                              >
                                <SelectTrigger size="sm" className="w-full">
                                  <SelectValue placeholder="Categoria" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">Outros (Padrão)</SelectItem>
                                  {expenseCategories.map((cat) => (
                                    <SelectItem key={cat.id} value={String(cat.id)}>
                                      {cat.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell>
                              <Select
                                value={row.suggestedSubcategoryId ? String(row.suggestedSubcategoryId) : "none"}
                                onValueChange={(val) =>
                                  handleUpdateAddRow(
                                    row.tempId,
                                    "suggestedSubcategoryId",
                                    val === "none" ? null : Number(val),
                                  )
                                }
                                disabled={subs.length === 0}
                              >
                                <SelectTrigger size="sm" className="w-full">
                                  <SelectValue placeholder="Subcategoria" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">Geral</SelectItem>
                                  {subs.map((sub) => (
                                    <SelectItem key={sub.id} value={String(sub.id)}>
                                      {sub.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell>
                              <IconButton
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-label={`Remover linha ${row.description}`}
                                tooltip="Remover linha"
                                className="text-text-secondary hover:text-expense hover:bg-expense-soft"
                                onClick={() => handleDeleteAddRow(row.tempId)}
                              >
                                <Trash2 className="size-4" />
                              </IconButton>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Sobrando no App (Remoções) */}
          <Card variant="glass">
            <CardHeader className="pb-3">
              <CardTitle className="text-section-title text-expense tabular-financial">
                Sobrando no App — Sugestões de Remoção ({removeRows.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {removeRows.length === 0 ? (
                <EmptyState
                  title="Nenhuma despesa extra identificada no app."
                  surface="transparent"
                  size="sm"
                />
              ) : (
                <div className="surface-base rounded-2xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-surface-elevated/55">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-10"></TableHead>
                        <TableHead className="min-w-[220px]">Descrição no App</TableHead>
                        <TableHead className="w-[120px]">Data</TableHead>
                        <TableHead className="w-[130px]">Valor</TableHead>
                        <TableHead className="min-w-[240px]">Motivo (IA)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {removeRows.map((row) => (
                        <TableRow key={row.appTransactionId} className={cn(!row.selected && "opacity-55")}>
                          <TableCell>
                            <Checkbox
                              checked={row.selected}
                              onCheckedChange={(checked) =>
                                setRemoveRows((prev) =>
                                  prev.map((r) =>
                                    r.appTransactionId === row.appTransactionId
                                      ? { ...r, selected: checked === true }
                                      : r,
                                  ),
                                )
                              }
                              aria-label={`Selecionar remoção de ${row.appDescription}`}
                            />
                          </TableCell>
                          <TableCell className="text-sm font-medium whitespace-normal">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-foreground">{row.appDescription}</span>
                              {row.installmentInfo && (
                                <Badge variant="secondary" className="tabular-financial">
                                  Parc. {row.installmentInfo}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="tabular-financial text-sm text-text-secondary">{row.appDate}</TableCell>
                          <TableCell className="tabular-financial text-sm font-semibold text-expense">
                            {formatCurrency(row.appAmount)}
                          </TableCell>
                          <TableCell className="text-sm text-text-secondary whitespace-normal">{row.reason}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="matched">
          <Card variant="glass">
            <CardContent className="pt-6">
              {matchedRows.length === 0 ? (
                <EmptyState
                  title="Nenhum lançamento conciliado automaticamente."
                  surface="transparent"
                  size="sm"
                />
              ) : (
                <div className="surface-base rounded-2xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-surface-elevated/55">
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Lançamento no Banco</TableHead>
                        <TableHead>Lançamento no App</TableHead>
                        <TableHead>Valor</TableHead>
                        <TableHead>Confiança e Motivo</TableHead>
                        <TableHead className="w-[130px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {matchedRows.map((item) => (
                        <TableRow key={item.appTransactionId}>
                          <TableCell className="text-sm whitespace-normal">
                            <div className="font-medium text-foreground">{item.bankDescription}</div>
                            <div className="text-xs text-text-secondary tabular-financial">{item.bankDate}</div>
                          </TableCell>
                          <TableCell className="text-sm whitespace-normal">
                            <div className="font-medium text-foreground">{item.appDescription}</div>
                            <div className="text-xs text-text-secondary tabular-financial">{item.appDate}</div>
                          </TableCell>
                          <TableCell className="tabular-financial text-sm font-semibold text-foreground">
                            {formatCurrency(item.bankAmount)}
                            {Math.abs(item.bankAmount - item.appAmount) >= 0.01 && (
                              <div className="text-xs text-warning tabular-financial">
                                App: {formatCurrency(item.appAmount)}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-sm space-y-1 whitespace-normal">
                            <Badge
                              variant={
                                item.confidence === "high"
                                  ? "success"
                                  : item.confidence === "medium"
                                    ? "warning"
                                    : "expense"
                              }
                            >
                              {item.confidence === "high"
                                ? "Alta"
                                : item.confidence === "medium"
                                  ? "Média"
                                  : "Baixa"}
                            </Badge>
                            <p className="text-xs text-text-secondary">{item.reason}</p>
                          </TableCell>
                          <TableCell>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="gap-1.5 text-text-secondary hover:text-warning hover:bg-warning-soft"
                              onClick={() => handleUnlinkMatched(item)}
                            >
                              <Link2Off className="size-4" />
                              Desvincular
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Barra de Ação */}
      <Card variant="glass" className="py-0">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm">
            <Label htmlFor="reconcile-default-status" className="text-field-label whitespace-nowrap">
              Status das novas despesas:
            </Label>
            <Select
              value={defaultStatus}
              onValueChange={(val) => setDefaultStatus(val === "paid" ? "paid" : "pending")}
            >
              <SelectTrigger id="reconcile-default-status" size="sm" className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Pendente</SelectItem>
                <SelectItem value="paid">Paga</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <Button type="button" variant="outline" onClick={() => setStep("upload")} disabled={isApplying}>
              Trocar Arquivo
            </Button>
            <Button
              type="button"
              onClick={handleApply}
              isLoading={isApplying}
              disabled={isApplying || (selectedAddCount === 0 && selectedRemoveCount === 0)}
              className="gap-2 tabular-financial"
            >
              {isApplying
                ? "Aplicando..."
                : `Aplicar Conciliação (${selectedAddCount} + / ${selectedRemoveCount} -)`}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
