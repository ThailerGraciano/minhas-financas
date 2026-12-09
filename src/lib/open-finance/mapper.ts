import { calculateCreditCardDueDate, getCompetencyMonth } from "@/lib/competency-utils";
import crypto from "node:crypto";
import { format, isValid, parseISO } from "date-fns";

export interface UserCategoryOption {
  id: number;
  name: string;
  type: string;
}

export interface PluggyCreditCardMetadataInput {
  installmentNumber?: number | null;
  totalInstallments?: number | null;
}

export interface PluggyTransactionInput {
  id: string;
  date: Date | string;
  description?: string | null;
  descriptionRaw?: string | null;
  type?: string | null;
  amount: number;
  category?: string | null;
  status?: string | null;
  creditCardMetadata?: PluggyCreditCardMetadataInput | null;
}

export interface PluggyCreditDataInput {
  creditLimit?: number | null;
  balanceCloseDate?: Date | string | null;
  balanceDueDate?: Date | string | null;
}

export interface MappedPluggyTransaction {
  userId: string;
  type: "income" | "expense" | "credit_card_expense";
  accountId: number | null;
  creditCardId: number | null;
  categoryId: number;
  subcategoryId: null;
  amount: string;
  description: string;
  dueDate: string;
  launchDate: string;
  competencyMonth: string;
  status: "paid" | "pending";
  isFixed: false;
  installmentCurrent: number | null;
  installmentTotal: number | null;
  observations: string;
  paidAt: Date | null;
  importHash: string;
  invoiceMonth: string | null;
}

export type ClassifyPluggyTransactionResult =
  | {
      action: "skip";
      reason: "zero_amount" | "invalid_date" | "credit_card_credit_entry";
    }
  | {
      action: "import";
      transaction: MappedPluggyTransaction;
    };

export interface ClassifyPluggyTransactionParams {
  tx: PluggyTransactionInput;
  userId: string;
  externalAccountType: "BANK" | "CREDIT";
  localAccountId: number | null;
  localCreditCardId: number | null;
  cardClosingDay: number;
  cardDueDay: number;
  globalClosingDay: number;
  userCategories: UserCategoryOption[];
  fallbackExpenseCategoryId: number;
  fallbackIncomeCategoryId: number;
}

export function buildPluggyImportHash(userId: string, externalTransactionId: string): string {
  const digest = crypto.createHash("sha256").update(`${userId}:${externalTransactionId}`).digest("hex").slice(0, 64);
  return `pluggy:${digest}`;
}

export function mapPluggyAccountTypeToLocal(subtype?: string | null): "checking" | "savings" {
  if (subtype === "SAVINGS_ACCOUNT") {
    return "savings";
  }
  return "checking";
}

export function normalizeDateOnly(value: Date | string): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;

    const datePrefixMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (datePrefixMatch) {
      const candidate = datePrefixMatch[1];
      const parsed = parseISO(candidate);
      if (isValid(parsed) && format(parsed, "yyyy-MM-dd") === candidate) {
        return candidate;
      }
      return null;
    }

    const parsedFallback = new Date(trimmed);
    if (Number.isNaN(parsedFallback.getTime())) {
      return null;
    }
    return parsedFallback.toISOString().slice(0, 10);
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return null;
    }
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  return null;
}

function extractDayOfMonth(value: Date | string | null | undefined, fallbackDay: number): number {
  if (!value) return fallbackDay;
  const dateOnly = normalizeDateOnly(value);
  if (!dateOnly) return fallbackDay;
  const day = Number.parseInt(dateOnly.slice(8, 10), 10);
  if (Number.isInteger(day) && day >= 1 && day <= 31) {
    return day;
  }
  return fallbackDay;
}

export function extractCreditCardSettings(creditData?: PluggyCreditDataInput | null): {
  creditLimit: string;
  closingDay: number;
  dueDay: number;
} {
  const rawLimit = creditData?.creditLimit;
  const safeLimit =
    typeof rawLimit === "number" && Number.isFinite(rawLimit) && rawLimit >= 0 ? rawLimit.toFixed(2) : "0.00";

  return {
    creditLimit: safeLimit,
    closingDay: extractDayOfMonth(creditData?.balanceCloseDate, 25),
    dueDay: extractDayOfMonth(creditData?.balanceDueDate, 10),
  };
}

function normalizeLabel(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const BILINGUAL_CATEGORY_KEYWORDS: ReadonlyArray<{
  pluggyKeywords: readonly string[];
  localKeywords: readonly string[];
}> = [
  {
    pluggyKeywords: ["supermarket", "groceries", "supermercado", "mercado"],
    localKeywords: ["mercado", "supermercado", "alimentacao"],
  },
  {
    pluggyKeywords: ["food", "restaurant", "dining", "eating out", "delivery", "alimentacao", "restaurante"],
    localKeywords: ["alimentacao", "restaurante", "ifood", "delivery", "lanches", "mercado"],
  },
  {
    pluggyKeywords: ["transport", "transportation", "uber", "taxi", "fuel", "gas", "parking", "transporte"],
    localKeywords: ["transporte", "uber", "combustivel", "carro", "mobilidade"],
  },
  {
    pluggyKeywords: ["health", "healthcare", "pharmacy", "medical", "saude", "farmacia"],
    localKeywords: ["saude", "farmacia", "medico", "plano de saude"],
  },
  {
    pluggyKeywords: ["salary", "payroll", "wage", "income", "salario", "remuneracao"],
    localKeywords: ["salario", "remuneracao", "renda", "proventos", "freela"],
  },
  {
    pluggyKeywords: ["subscription", "streaming", "digital services", "assinatura", "assinaturas"],
    localKeywords: ["assinaturas", "assinatura", "streaming", "servicos"],
  },
  {
    pluggyKeywords: ["housing", "rent", "mortgage", "home", "moradia", "aluguel", "condominio"],
    localKeywords: ["moradia", "aluguel", "casa", "habitacao", "condominio"],
  },
  {
    pluggyKeywords: ["leisure", "entertainment", "travel", "lazer", "entretenimento", "viagem"],
    localKeywords: ["lazer", "entretenimento", "viagem", "diversao"],
  },
  {
    pluggyKeywords: ["education", "tuition", "books", "educacao", "ensino", "cursos"],
    localKeywords: ["educacao", "cursos", "faculdade", "escola", "livros"],
  },
  {
    pluggyKeywords: ["utilities", "electricity", "water", "internet", "phone", "telecom", "contas", "energia", "agua"],
    localKeywords: ["contas", "utilidades", "internet", "energia", "agua", "telefone", "moradia"],
  },
  {
    pluggyKeywords: ["shopping", "clothing", "electronics", "retail", "compras", "vestuario"],
    localKeywords: ["compras", "vestuario", "roupas", "shopping", "eletronicos"],
  },
];

export function matchCategoryFromPluggy(
  pluggyCategory: string | null | undefined,
  txType: "income" | "expense" | "credit_card_expense",
  userCategories: UserCategoryOption[],
): number | null {
  if (!pluggyCategory || !pluggyCategory.trim()) {
    return null;
  }

  const targetCategoryType = txType === "income" ? "income" : "expense";
  const scopedCategories = userCategories.filter((cat) => cat.type === targetCategoryType);
  if (scopedCategories.length === 0) {
    return null;
  }

  const normalizedPluggy = normalizeLabel(pluggyCategory);

  // 1. Exact or substring direct match
  const exactMatch = scopedCategories.find((cat) => normalizeLabel(cat.name) === normalizedPluggy);
  if (exactMatch) {
    return exactMatch.id;
  }

  const partialMatch = scopedCategories.find((cat) => {
    const normalizedLocal = normalizeLabel(cat.name);
    return normalizedPluggy.includes(normalizedLocal) || normalizedLocal.includes(normalizedPluggy);
  });
  if (partialMatch) {
    return partialMatch.id;
  }

  // 2. Bilingual keyword map match
  for (const group of BILINGUAL_CATEGORY_KEYWORDS) {
    const pluggyMatches = group.pluggyKeywords.some((kw) => normalizedPluggy.includes(kw));
    if (!pluggyMatches) continue;

    for (const localKw of group.localKeywords) {
      const catMatch = scopedCategories.find((cat) => normalizeLabel(cat.name).includes(localKw));
      if (catMatch) {
        return catMatch.id;
      }
    }
  }

  return null;
}

export function classifyPluggyTransaction(params: ClassifyPluggyTransactionParams): ClassifyPluggyTransactionResult {
  const {
    tx,
    userId,
    externalAccountType,
    localAccountId,
    localCreditCardId,
    cardClosingDay,
    cardDueDay,
    globalClosingDay,
    userCategories,
    fallbackExpenseCategoryId,
    fallbackIncomeCategoryId,
  } = params;

  const amountAbs = Math.abs(Number(tx.amount));
  if (!Number.isFinite(amountAbs) || amountAbs <= 0) {
    return { action: "skip", reason: "zero_amount" };
  }

  const launchDate = normalizeDateOnly(tx.date);
  if (!launchDate) {
    return { action: "skip", reason: "invalid_date" };
  }

  if (externalAccountType === "CREDIT" && tx.type === "CREDIT") {
    return { action: "skip", reason: "credit_card_credit_entry" };
  }

  const launchDateObj = parseISO(launchDate);

  let mappedType: "income" | "expense" | "credit_card_expense";
  let dueDate: string;
  let invoiceMonth: string | null;
  let competencyMonth: string;
  let accountId: number | null;
  let creditCardId: number | null;
  let installmentCurrent: number | null = null;
  let installmentTotal: number | null = null;

  if (externalAccountType === "CREDIT") {
    const dueDateObj = calculateCreditCardDueDate(launchDateObj, cardClosingDay, cardDueDay);
    mappedType = "credit_card_expense";
    dueDate = format(dueDateObj, "yyyy-MM-dd");
    invoiceMonth = format(dueDateObj, "yyyy-MM");
    competencyMonth = getCompetencyMonth(dueDateObj, globalClosingDay);
    accountId = null;
    creditCardId = localCreditCardId;

    const rawCurrent = tx.creditCardMetadata?.installmentNumber;
    const rawTotal = tx.creditCardMetadata?.totalInstallments;
    if (typeof rawCurrent === "number" && Number.isInteger(rawCurrent) && rawCurrent > 0) {
      installmentCurrent = rawCurrent;
    }
    if (typeof rawTotal === "number" && Number.isInteger(rawTotal) && rawTotal > 0) {
      installmentTotal = rawTotal;
    }
  } else {
    const isIncome = tx.type ? tx.type === "CREDIT" : Number(tx.amount) > 0;
    mappedType = isIncome ? "income" : "expense";
    dueDate = launchDate;
    invoiceMonth = null;
    competencyMonth = getCompetencyMonth(parseISO(dueDate), globalClosingDay);
    accountId = localAccountId;
    creditCardId = null;
  }

  const status: "paid" | "pending" = tx.status === "PENDING" ? "pending" : "paid";
  const paidAt = status === "paid" ? new Date(`${launchDate}T12:00:00.000Z`) : null;

  const fallbackCategoryId = mappedType === "income" ? fallbackIncomeCategoryId : fallbackExpenseCategoryId;
  const matchedCategoryId = matchCategoryFromPluggy(tx.category, mappedType, userCategories);
  const categoryId = matchedCategoryId ?? fallbackCategoryId;

  const rawDescription = (tx.description || tx.descriptionRaw || "").replace(/\s+/g, " ").trim();
  const description = (rawDescription || "Transação Open Finance").slice(0, 255);

  const obsParts = ["Importado via Open Finance (Pluggy)"];
  if (tx.category && tx.category.trim()) {
    obsParts.push(`Categoria Pluggy: ${tx.category.trim()}`);
  }
  const observations = obsParts.join(" • ").slice(0, 500);

  return {
    action: "import",
    transaction: {
      userId,
      type: mappedType,
      accountId,
      creditCardId,
      categoryId,
      subcategoryId: null,
      amount: amountAbs.toFixed(2),
      description,
      dueDate,
      launchDate,
      competencyMonth,
      status,
      isFixed: false,
      installmentCurrent,
      installmentTotal,
      observations,
      paidAt,
      importHash: buildPluggyImportHash(userId, tx.id),
      invoiceMonth,
    },
  };
}
