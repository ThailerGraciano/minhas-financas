import { format, isValid, parseISO } from "date-fns";
import { z } from "zod";
import { MuseHttpError } from "./http";

export const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_REGEX = /^\d{4}-\d{2}$/;

export const MARKET_ITEM_CATEGORIES = [
  "Açougue",
  "Hortifruti",
  "Limpeza",
  "Higiene",
  "Mercearia",
  "Bebidas",
  "Padaria",
  "Frios",
  "Outros",
] as const;

export const TRANSACTION_TYPES = ["income", "expense", "transfer", "credit_card_expense"] as const;
export const TRANSACTION_STATUSES = ["pending", "paid"] as const;
export const TRANSACTION_FILTER_STATUSES = ["pending", "paid", "ignored"] as const;
export const DATE_MODES = ["due_date", "launch_date"] as const;
export const CATEGORY_FILTER_TYPES = ["income", "expense", "transfer"] as const;
export const DELETE_MODES = ["single", "future"] as const;

export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_REGEX.test(value)) return false;
  const parsed = parseISO(value);
  return isValid(parsed) && format(parsed, "yyyy-MM-dd") === value;
}

function isValidMonth(value: string): boolean {
  if (!MONTH_REGEX.test(value)) return false;
  const monthNumber = Number(value.slice(5, 7));
  return monthNumber >= 1 && monthNumber <= 12;
}

export function parseReceiptDate(raw: string): { timestamp: Date; dateOnly: string } {
  const trimmed = raw.trim();

  if (DATE_ONLY_REGEX.test(trimmed)) {
    if (!isValidDateOnly(trimmed)) {
      throw new MuseHttpError(422, "Data do cupom inválida.");
    }
    return {
      // Noon UTC avoids shifting to the previous calendar day when rendered in America/Sao_Paulo (UTC-3)
      timestamp: new Date(`${trimmed}T12:00:00.000Z`),
      dateOnly: trimmed,
    };
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new MuseHttpError(422, "Data do cupom inválida. Use YYYY-MM-DD ou ISO 8601.");
  }

  const dateOnly = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(parsed);

  return { timestamp: parsed, dateOnly };
}

export const dateOnlySchema = z
  .string()
  .trim()
  .refine(isValidDateOnly, { message: "Data inválida. Use o formato YYYY-MM-DD." });

export const monthSchema = z
  .string()
  .trim()
  .refine(isValidMonth, { message: "Mês inválido. Use o formato YYYY-MM." });

const numericValueSchema = z.union([z.number(), z.string()]).transform((value, ctx) => {
  const parsed = typeof value === "number" ? value : value.trim().length === 0 ? Number.NaN : Number(value.trim());
  if (!Number.isFinite(parsed)) {
    ctx.addIssue({
      code: "custom",
      message: "Informe um número válido.",
    });
    return z.NEVER;
  }
  return parsed;
});

export const positiveNumberSchema = numericValueSchema.refine((value) => value > 0, {
  message: "O valor deve ser maior que zero.",
});

export const nonNegativeNumberSchema = numericValueSchema.refine((value) => value >= 0, {
  message: "O valor deve ser maior ou igual a zero.",
});

const positiveIntQuerySchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Informe um número inteiro positivo.")
  .transform((value) => Number(value))
  .refine((value) => Number.isSafeInteger(value) && value > 0, "Informe um número inteiro positivo.");

const nonNegativeIntQuerySchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Informe um número inteiro maior ou igual a zero.")
  .transform((value) => Number(value))
  .refine((value) => Number.isSafeInteger(value) && value >= 0, "Informe um número inteiro maior ou igual a zero.");

function boundedPositiveIntQuerySchema(max: number) {
  return positiveIntQuerySchema.refine((value) => value <= max, {
    message: `Informe um número inteiro entre 1 e ${max}.`,
  });
}

export const categoriesQuerySchema = z.object({
  type: z.enum(CATEGORY_FILTER_TYPES).optional(),
});

export const creditCardsQuerySchema = z.object({
  month: monthSchema.optional(),
});

export const summaryQuerySchema = z.object({
  month: monthSchema.optional(),
  dateMode: z.enum(DATE_MODES).optional().default("due_date"),
});

export const listTransactionsQuerySchema = z.object({
  month: monthSchema.optional(),
  dateMode: z.enum(DATE_MODES).optional().default("due_date"),
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  type: z.enum(TRANSACTION_TYPES).optional(),
  status: z.enum(TRANSACTION_FILTER_STATUSES).optional(),
  accountId: positiveIntQuerySchema.optional(),
  creditCardId: positiveIntQuerySchema.optional(),
  categoryId: positiveIntQuerySchema.optional(),
  query: z.string().trim().min(1).max(255).optional(),
  limit: boundedPositiveIntQuerySchema(100).optional().default(50),
  offset: nonNegativeIntQuerySchema.optional().default(0),
});

export const createTransactionBodySchema = z
  .object({
    type: z.enum(TRANSACTION_TYPES),
    description: z.string().trim().min(1, "Descrição é obrigatória.").max(255),
    amount: positiveNumberSchema,
    accountId: z.number().int().positive().nullable().optional(),
    destinationAccountId: z.number().int().positive().nullable().optional(),
    creditCardId: z.number().int().positive().nullable().optional(),
    categoryId: z.number().int().positive().nullable().optional(),
    subcategoryId: z.number().int().positive().nullable().optional(),
    launchDate: dateOnlySchema.optional(),
    dueDate: dateOnlySchema.optional(),
    invoiceMonth: monthSchema.nullable().optional(),
    status: z.enum(TRANSACTION_STATUSES).optional(),
    observations: z.string().trim().max(500).nullable().optional(),
    installmentTotal: z.number().int().min(1).max(120).optional(),
    currentInstallment: z.number().int().min(1).optional().default(1),
    isTotalAmount: z.boolean().optional().default(false),
    idempotencyKey: z.string().trim().min(1).max(200).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.installmentTotal && data.currentInstallment > data.installmentTotal) {
      ctx.addIssue({
        code: "custom",
        message: "A parcela atual não pode ser maior que o total de parcelas.",
        path: ["currentInstallment"],
      });
    }

    if (data.type === "credit_card_expense") {
      if (!data.creditCardId) {
        ctx.addIssue({
          code: "custom",
          message: "creditCardId é obrigatório para despesas no cartão de crédito.",
          path: ["creditCardId"],
        });
      }
      if (!data.categoryId) {
        ctx.addIssue({
          code: "custom",
          message: "categoryId é obrigatório para despesas no cartão de crédito.",
          path: ["categoryId"],
        });
      }
      if (data.destinationAccountId) {
        ctx.addIssue({
          code: "custom",
          message: "destinationAccountId não é permitido para despesas no cartão de crédito.",
          path: ["destinationAccountId"],
        });
      }
      return;
    }

    if (data.type === "expense" || data.type === "income") {
      if (!data.accountId) {
        ctx.addIssue({
          code: "custom",
          message: "accountId é obrigatório para receitas e despesas em conta.",
          path: ["accountId"],
        });
      }
      if (!data.categoryId) {
        ctx.addIssue({
          code: "custom",
          message: "categoryId é obrigatório para receitas e despesas em conta.",
          path: ["categoryId"],
        });
      }
      if (data.creditCardId) {
        ctx.addIssue({
          code: "custom",
          message: "creditCardId não é permitido para receitas ou despesas em conta.",
          path: ["creditCardId"],
        });
      }
      if (data.destinationAccountId) {
        ctx.addIssue({
          code: "custom",
          message: "destinationAccountId só é permitido para transferências.",
          path: ["destinationAccountId"],
        });
      }
      return;
    }

    if (data.type === "transfer") {
      if (!data.accountId) {
        ctx.addIssue({
          code: "custom",
          message: "accountId (conta de origem) é obrigatório para transferências.",
          path: ["accountId"],
        });
      }
      if (!data.destinationAccountId) {
        ctx.addIssue({
          code: "custom",
          message: "destinationAccountId (conta de destino) é obrigatório para transferências.",
          path: ["destinationAccountId"],
        });
      }
      if (data.accountId && data.destinationAccountId && data.accountId === data.destinationAccountId) {
        ctx.addIssue({
          code: "custom",
          message: "A conta de destino deve ser diferente da conta de origem.",
          path: ["destinationAccountId"],
        });
      }
      if (data.creditCardId) {
        ctx.addIssue({
          code: "custom",
          message: "creditCardId não é permitido para transferências.",
          path: ["creditCardId"],
        });
      }
    }
  });

export const updateTransactionBodySchema = z
  .object({
    description: z.string().trim().min(1).max(255).optional(),
    amount: positiveNumberSchema.optional(),
    status: z.enum(TRANSACTION_STATUSES).optional(),
    dueDate: dateOnlySchema.optional(),
    launchDate: dateOnlySchema.optional(),
    invoiceMonth: monthSchema.nullable().optional(),
    categoryId: z.number().int().positive().optional(),
    subcategoryId: z.number().int().positive().nullable().optional(),
    accountId: z.number().int().positive().nullable().optional(),
    destinationAccountId: z.number().int().positive().nullable().optional(),
    creditCardId: z.number().int().positive().nullable().optional(),
    observations: z.string().trim().max(500).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualizar.",
  });

export const deleteTransactionQuerySchema = z.object({
  mode: z.enum(DELETE_MODES).optional().default("single"),
});

export const marketReceiptItemSchema = z.object({
  description: z.string().trim().min(1).max(255),
  quantity: positiveNumberSchema,
  unit_measure: z.string().trim().min(1).max(10),
  category: z.enum(MARKET_ITEM_CATEGORIES),
  unit_price: nonNegativeNumberSchema,
  original_price: nonNegativeNumberSchema,
  discount_amount: nonNegativeNumberSchema.optional().default(0),
  net_price: nonNegativeNumberSchema,
});

export const marketReceiptDataSchema = z
  .object({
    storeName: z.string().trim().min(1).max(255),
    date: z.string().trim().min(1),
    items: z.array(marketReceiptItemSchema).min(1, "O cupom deve conter ao menos 1 item."),
  })
  .superRefine((data, ctx) => {
    try {
      parseReceiptDate(data.date);
    } catch (err) {
      ctx.addIssue({
        code: "custom",
        message: err instanceof Error ? err.message : "Data do cupom inválida.",
        path: ["date"],
      });
    }
  });

export const marketInlineTransactionSchema = z
  .object({
    type: z.enum(["expense", "credit_card_expense"]),
    description: z.string().trim().min(1).max(255).optional(),
    amount: positiveNumberSchema.optional(),
    accountId: z.number().int().positive().nullable().optional(),
    creditCardId: z.number().int().positive().nullable().optional(),
    categoryId: z.number().int().positive(),
    subcategoryId: z.number().int().positive().nullable().optional(),
    launchDate: dateOnlySchema.optional(),
    dueDate: dateOnlySchema.optional(),
    invoiceMonth: monthSchema.nullable().optional(),
    status: z.enum(TRANSACTION_STATUSES).optional(),
    observations: z.string().trim().max(500).nullable().optional(),
    installmentTotal: z.number().int().min(1).max(120).optional(),
    isTotalAmount: z.boolean().optional().default(true),
    idempotencyKey: z.string().trim().min(1).max(200).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "expense") {
      if (!data.accountId) {
        ctx.addIssue({
          code: "custom",
          message: "accountId é obrigatório para despesas em conta.",
          path: ["accountId"],
        });
      }
      if (data.creditCardId) {
        ctx.addIssue({
          code: "custom",
          message: "creditCardId não é permitido para despesas em conta.",
          path: ["creditCardId"],
        });
      }
      return;
    }

    if (!data.creditCardId) {
      ctx.addIssue({
        code: "custom",
        message: "creditCardId é obrigatório para despesas no cartão de crédito.",
        path: ["creditCardId"],
      });
    }
    if (data.accountId) {
      ctx.addIssue({
        code: "custom",
        message: "accountId não é permitido para despesas no cartão de crédito.",
        path: ["accountId"],
      });
    }
  });

export const createMarketReceiptBodySchema = z
  .object({
    receipt: marketReceiptDataSchema,
    transactionId: z.number().int().positive().optional(),
    transactionIds: z.array(z.number().int().positive()).min(1).optional(),
    transaction: marketInlineTransactionSchema.optional(),
    allowUnlinked: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    const hasExisting = Boolean(data.transactionId || (data.transactionIds && data.transactionIds.length > 0));

    if (hasExisting && data.transaction) {
      ctx.addIssue({
        code: "custom",
        message: "Envie apenas 'transactionIds'/'transactionId' OU 'transaction', nunca ambos.",
        path: ["transaction"],
      });
      return;
    }

    if (!hasExisting && !data.transaction && !data.allowUnlinked) {
      ctx.addIssue({
        code: "custom",
        message:
          "Informe 'transactionIds'/'transactionId' para vincular a uma transação existente ou 'transaction' para cadastrar uma nova despesa (ou 'allowUnlinked: true' para salvar sem vínculo).",
        path: ["transaction"],
      });
    }
  });

export const listMarketReceiptsQuerySchema = z.object({
  month: monthSchema.optional(),
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  storeName: z.string().trim().min(1).max(255).optional(),
  includeItems: z.enum(["true", "false"]).optional().default("false"),
  limit: boundedPositiveIntQuerySchema(100).optional().default(30),
});

export type CategoriesQuery = z.infer<typeof categoriesQuerySchema>;
export type CreditCardsQuery = z.infer<typeof creditCardsQuerySchema>;
export type SummaryQuery = z.infer<typeof summaryQuerySchema>;
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
export type CreateTransactionBody = z.infer<typeof createTransactionBodySchema>;
export type UpdateTransactionBody = z.infer<typeof updateTransactionBodySchema>;
export type DeleteTransactionQuery = z.infer<typeof deleteTransactionQuerySchema>;
export type MarketReceiptItemInput = z.infer<typeof marketReceiptItemSchema>;
export type MarketReceiptDataInput = z.infer<typeof marketReceiptDataSchema>;
export type MarketInlineTransactionInput = z.infer<typeof marketInlineTransactionSchema>;
export type CreateMarketReceiptBody = z.infer<typeof createMarketReceiptBodySchema>;
export type ListMarketReceiptsQuery = z.infer<typeof listMarketReceiptsQuerySchema>;
