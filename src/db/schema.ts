import { relations, sql } from "drizzle-orm";
import {
  AnyPgColumn,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  serial,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).unique().notNull(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const settings = pgTable("settings", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  closingDay: integer("closing_day").default(1).notNull(),
  baseKeepAmount: numeric("base_keep_amount", { precision: 12, scale: 2 }).default("0").notNull(),
});

export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(), // checking, savings, wallet, stash, food, meal
  currentBalance: numeric("current_balance", { precision: 12, scale: 2 }).default("0").notNull(),
  targetAmount: numeric("target_amount", { precision: 12, scale: 2 }),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  type: varchar("type", { length: 50 }).notNull().default("expense"), // income, expense
  icon: varchar("icon", { length: 50 }).notNull().default("Tag"),
  isPredictable: boolean("is_predictable").default(false).notNull(),
  defaultConsumptionNature: varchar("default_consumption_nature", { length: 32 }),
});

export const subcategories = pgTable("subcategories", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  categoryId: integer("category_id")
    .references(() => categories.id)
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  isPredictable: boolean("is_predictable").default(false).notNull(),
  defaultConsumptionNature: varchar("default_consumption_nature", { length: 32 }),
});

export const creditCards = pgTable("credit_cards", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  creditLimit: numeric("credit_limit", { precision: 12, scale: 2 }).notNull(),
  closingDay: integer("closing_day").notNull(),
  dueDay: integer("due_day").notNull(),
});

export const fixedTransactions = pgTable("fixed_transactions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  type: varchar("type", { length: 50 }).notNull(), // income, expense, credit_card_expense
  accountId: integer("account_id").references(() => accounts.id),
  creditCardId: integer("credit_card_id").references(() => creditCards.id),
  categoryId: integer("category_id")
    .references(() => categories.id)
    .notNull(),
  subcategoryId: integer("subcategory_id").references(() => subcategories.id),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  description: varchar("description", { length: 255 }).notNull(),
  startDate: date("start_date").notNull(),
  endMonth: varchar("end_month", { length: 7 }), // YYYY-MM inclusive last competency month
  active: boolean("active").default(true).notNull(),
  destinationAccountId: integer("destination_account_id").references(() => accounts.id),
});

export const fixedTransactionOverrides = pgTable(
  "fixed_transaction_overrides",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    fixedTransactionId: uuid("fixed_transaction_id")
      .references(() => fixedTransactions.id, { onDelete: "cascade" })
      .notNull(),
    competencyMonth: varchar("competency_month", { length: 7 }).notNull(), // YYYY-MM
    amount: numeric("amount", { precision: 12, scale: 2 }),
    description: varchar("description", { length: 255 }),
    dueDate: date("due_date"),
    launchDate: date("launch_date"),
    categoryId: integer("category_id").references(() => categories.id),
    subcategoryId: integer("subcategory_id").references(() => subcategories.id),
    accountId: integer("account_id").references(() => accounts.id),
    creditCardId: integer("credit_card_id").references(() => creditCards.id),
    destinationAccountId: integer("destination_account_id").references(() => accounts.id),
    isIgnored: boolean("is_ignored").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("fixed_tx_overrides_fixed_id_comp_idx").on(table.fixedTransactionId, table.competencyMonth),
  ],
);

export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    type: varchar("type", { length: 50 }).notNull(), // income, expense, transfer, credit_card_expense
    accountId: integer("account_id").references(() => accounts.id),
    creditCardId: integer("credit_card_id").references(() => creditCards.id),
    categoryId: integer("category_id")
      .references(() => categories.id)
      .notNull(),
    subcategoryId: integer("subcategory_id").references(() => subcategories.id),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    description: varchar("description", { length: 255 }).notNull(),
    dueDate: date("due_date").notNull(),
    launchDate: date("launch_date").notNull(),
    competencyMonth: varchar("competency_month", { length: 7 }).notNull(), // YYYY-MM
    status: varchar("status", { length: 50 }).notNull(), // pending, paid, ignored
    isFixed: boolean("is_fixed").default(false).notNull(), // deprecated
    fixedTransactionId: uuid("fixed_transaction_id").references(() => fixedTransactions.id),
    installmentCurrent: integer("installment_current"),
    installmentTotal: integer("installment_total"),
    parentTransactionId: integer("parent_transaction_id").references((): AnyPgColumn => transactions.id),
    installmentParentId: integer("installment_parent_id").references((): AnyPgColumn => transactions.id),
    observations: varchar("observations", { length: 500 }),
    paidAt: timestamp("paid_at"),
    importHash: varchar("import_hash", { length: 255 }).unique(),
    invoiceMonth: varchar("invoice_month", { length: 7 }),
    loanId: uuid("loan_id").references(() => loans.id, { onDelete: "cascade" }),
    consumptionNature: varchar("consumption_nature", { length: 32 }),
    consumptionNatureSource: varchar("consumption_nature_source", { length: 32 }),
    consumptionClassifiedAt: timestamp("consumption_classified_at"),
  },
  (table) => [
    index("idx_transactions_user_launch_type")
      .on(table.userId, table.launchDate, table.type)
      .where(sql`${table.status} <> 'ignored'`),
    index("idx_transactions_user_installment_parent")
      .on(table.userId, table.installmentParentId)
      .where(sql`${table.installmentParentId} IS NOT NULL`),
    index("idx_transactions_user_manual_nature")
      .on(table.userId, table.consumptionNatureSource)
      .where(sql`${table.consumptionNatureSource} = 'manual'`),
  ],
);

export const importLogs = pgTable("import_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  filename: varchar("filename", { length: 255 }).notNull(),
  totalRows: integer("total_rows").notNull(),
  successRows: integer("success_rows").notNull(),
  errorRows: integer("error_rows").notNull(),
  errorsDetail: jsonb("errors_detail"),
  skippedRows: integer("skipped_rows").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const marketReceipts = pgTable("market_receipts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  storeName: varchar("store_name", { length: 255 }).notNull(),
  date: timestamp("date").notNull(),
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
});

export const marketItems = pgTable("market_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  receiptId: uuid("receipt_id")
    .references(() => marketReceipts.id)
    .notNull(),
  description: varchar("description", { length: 255 }).notNull(),
  quantity: numeric("quantity", { precision: 10, scale: 3 }).notNull(),
  unitMeasure: varchar("unit_measure", { length: 10 }).notNull(), // KG, UN, L
  category: varchar("category", { length: 255 }),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).default("0").notNull(),
  originalPrice: numeric("original_price", { precision: 12, scale: 2 }).notNull(),
  discountAmount: numeric("discount_amount", { precision: 12, scale: 2 }).default("0").notNull(),
  netPrice: numeric("net_price", { precision: 12, scale: 2 }).notNull(),
});

export const marketReceiptTransactions = pgTable(
  "market_receipt_transactions",
  {
    receiptId: uuid("receipt_id")
      .references(() => marketReceipts.id)
      .notNull(),
    transactionId: integer("transaction_id")
      .references(() => transactions.id)
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.receiptId, table.transactionId] })],
);

export const allocationRules = pgTable("allocation_rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  percentage: numeric("percentage", { precision: 5, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const batchLogs = pgTable("batch_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  batchId: uuid("batch_id").notNull(),
  transactionId: integer("transaction_id"),
  actionType: varchar("action_type", { length: 20 }).notNull(), // 'update' | 'delete'
  beforeData: jsonb("before_data").notNull(),
  afterData: jsonb("after_data"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const loans = pgTable("loans", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(), // bank, personal
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
  interestRate: numeric("interest_rate", { precision: 5, scale: 2 }).default("0").notNull(),
  installments: integer("installments").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  settings: many(settings),
  allocationRules: many(allocationRules),
  accounts: many(accounts),
  categories: many(categories),
  subcategories: many(subcategories),
  creditCards: many(creditCards),
  fixedTransactions: many(fixedTransactions),
  transactions: many(transactions),
  marketReceipts: many(marketReceipts),
  batchLogs: many(batchLogs),
  loans: many(loans),
  openFinanceConnections: many(openFinanceConnections),
  openFinanceAccountLinks: many(openFinanceAccountLinks),
  openFinanceStagedTransactions: many(openFinanceStagedTransactions),
}));

export const settingsRelations = relations(settings, ({ one }) => ({
  user: one(users, {
    fields: [settings.userId],
    references: [users.id],
  }),
}));

export const allocationRulesRelations = relations(allocationRules, ({ one }) => ({
  user: one(users, {
    fields: [allocationRules.userId],
    references: [users.id],
  }),
}));

export const batchLogsRelations = relations(batchLogs, ({ one }) => ({
  user: one(users, {
    fields: [batchLogs.userId],
    references: [users.id],
  }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, {
    fields: [accounts.userId],
    references: [users.id],
  }),
}));

export const creditCardsRelations = relations(creditCards, ({ one }) => ({
  user: one(users, {
    fields: [creditCards.userId],
    references: [users.id],
  }),
}));

export const loansRelations = relations(loans, ({ one, many }) => ({
  user: one(users, {
    fields: [loans.userId],
    references: [users.id],
  }),
  transactions: many(transactions),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  user: one(users, {
    fields: [transactions.userId],
    references: [users.id],
  }),
  account: one(accounts, {
    fields: [transactions.accountId],
    references: [accounts.id],
  }),
  creditCard: one(creditCards, {
    fields: [transactions.creditCardId],
    references: [creditCards.id],
  }),
  category: one(categories, {
    fields: [transactions.categoryId],
    references: [categories.id],
  }),
  subcategory: one(subcategories, {
    fields: [transactions.subcategoryId],
    references: [subcategories.id],
  }),
  parentTransaction: one(transactions, {
    fields: [transactions.parentTransactionId],
    references: [transactions.id],
  }),
  installmentParent: one(transactions, {
    fields: [transactions.installmentParentId],
    references: [transactions.id],
  }),
  fixedTransaction: one(fixedTransactions, {
    fields: [transactions.fixedTransactionId],
    references: [fixedTransactions.id],
  }),
  loan: one(loans, {
    fields: [transactions.loanId],
    references: [loans.id],
  }),
}));

export const fixedTransactionsRelations = relations(fixedTransactions, ({ one, many }) => ({
  user: one(users, {
    fields: [fixedTransactions.userId],
    references: [users.id],
  }),
  account: one(accounts, {
    fields: [fixedTransactions.accountId],
    references: [accounts.id],
  }),
  creditCard: one(creditCards, {
    fields: [fixedTransactions.creditCardId],
    references: [creditCards.id],
  }),
  category: one(categories, {
    fields: [fixedTransactions.categoryId],
    references: [categories.id],
  }),
  subcategory: one(subcategories, {
    fields: [fixedTransactions.subcategoryId],
    references: [subcategories.id],
  }),
  destinationAccount: one(accounts, {
    fields: [fixedTransactions.destinationAccountId],
    references: [accounts.id],
  }),
  transactions: many(transactions),
  overrides: many(fixedTransactionOverrides),
}));

export const fixedTransactionOverridesRelations = relations(fixedTransactionOverrides, ({ one }) => ({
  user: one(users, {
    fields: [fixedTransactionOverrides.userId],
    references: [users.id],
  }),
  fixedTransaction: one(fixedTransactions, {
    fields: [fixedTransactionOverrides.fixedTransactionId],
    references: [fixedTransactions.id],
  }),
  account: one(accounts, {
    fields: [fixedTransactionOverrides.accountId],
    references: [accounts.id],
  }),
  creditCard: one(creditCards, {
    fields: [fixedTransactionOverrides.creditCardId],
    references: [creditCards.id],
  }),
  category: one(categories, {
    fields: [fixedTransactionOverrides.categoryId],
    references: [categories.id],
  }),
  subcategory: one(subcategories, {
    fields: [fixedTransactionOverrides.subcategoryId],
    references: [subcategories.id],
  }),
  destinationAccount: one(accounts, {
    fields: [fixedTransactionOverrides.destinationAccountId],
    references: [accounts.id],
  }),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  user: one(users, {
    fields: [categories.userId],
    references: [users.id],
  }),
  subcategories: many(subcategories),
}));

export const subcategoriesRelations = relations(subcategories, ({ one }) => ({
  user: one(users, {
    fields: [subcategories.userId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [subcategories.categoryId],
    references: [categories.id],
  }),
}));

export const marketReceiptsRelations = relations(marketReceipts, ({ one, many }) => ({
  user: one(users, {
    fields: [marketReceipts.userId],
    references: [users.id],
  }),
  items: many(marketItems),
  receiptTransactions: many(marketReceiptTransactions),
}));

export const marketItemsRelations = relations(marketItems, ({ one }) => ({
  receipt: one(marketReceipts, {
    fields: [marketItems.receiptId],
    references: [marketReceipts.id],
  }),
}));

export const marketReceiptTransactionsRelations = relations(marketReceiptTransactions, ({ one }) => ({
  receipt: one(marketReceipts, {
    fields: [marketReceiptTransactions.receiptId],
    references: [marketReceipts.id],
  }),
  transaction: one(transactions, {
    fields: [marketReceiptTransactions.transactionId],
    references: [transactions.id],
  }),
}));

export const budgets = pgTable(
  "budgets",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    categoryId: integer("category_id")
      .references(() => categories.id)
      .notNull(),
    subcategoryId: integer("subcategory_id").references(() => subcategories.id),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    pillar: varchar("pillar", { length: 50 }).notNull(), // needs, lifestyle, goals
    incomeSourceId: varchar("income_source_id", { length: 100 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("idx_budgets_user_cat_parent")
      .on(table.userId, table.categoryId)
      .where(sql`${table.subcategoryId} IS NULL`),
    uniqueIndex("idx_budgets_user_cat_sub")
      .on(table.userId, table.categoryId, table.subcategoryId)
      .where(sql`${table.subcategoryId} IS NOT NULL`),
  ],
);

export const budgetMonthConfigs = pgTable(
  "budget_month_configs",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    selectedIncomeIds: jsonb("selected_income_ids").$type<string[]>().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("idx_budget_month_configs_user").on(table.userId)],
);

export const budgetsRelations = relations(budgets, ({ one }) => ({
  user: one(users, {
    fields: [budgets.userId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [budgets.categoryId],
    references: [categories.id],
  }),
  subcategory: one(subcategories, {
    fields: [budgets.subcategoryId],
    references: [subcategories.id],
  }),
}));

export const budgetMonthConfigsRelations = relations(budgetMonthConfigs, ({ one }) => ({
  user: one(users, {
    fields: [budgetMonthConfigs.userId],
    references: [users.id],
  }),
}));

export const openFinanceConnections = pgTable(
  "open_finance_connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    provider: varchar("provider", { length: 50 }).default("pluggy").notNull(),
    externalItemId: varchar("external_item_id", { length: 255 }).notNull(),
    connectorId: integer("connector_id"),
    institutionName: varchar("institution_name", { length: 255 }).notNull(),
    institutionImageUrl: varchar("institution_image_url", { length: 500 }),
    institutionPrimaryColor: varchar("institution_primary_color", { length: 32 }),
    status: varchar("status", { length: 64 }).default("UPDATED").notNull(),
    executionStatus: varchar("execution_status", { length: 64 }),
    lastErrorMessage: varchar("last_error_message", { length: 500 }),
    consentExpiresAt: timestamp("consent_expires_at"),
    lastSyncedAt: timestamp("last_synced_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("open_finance_conn_user_item_idx").on(table.userId, table.externalItemId),
    index("open_finance_conn_external_item_idx").on(table.externalItemId),
  ],
);

export const openFinanceAccountLinks = pgTable(
  "open_finance_account_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    connectionId: uuid("connection_id")
      .references(() => openFinanceConnections.id, { onDelete: "cascade" })
      .notNull(),
    externalAccountId: varchar("external_account_id", { length: 255 }).notNull(),
    externalAccountName: varchar("external_account_name", { length: 255 }).notNull(),
    externalAccountType: varchar("external_account_type", { length: 50 }).notNull(), // BANK | CREDIT
    externalAccountSubtype: varchar("external_account_subtype", { length: 64 }),
    externalAccountNumber: varchar("external_account_number", { length: 120 }),
    currencyCode: varchar("currency_code", { length: 10 }).default("BRL").notNull(),
    lastKnownBalance: numeric("last_known_balance", { precision: 12, scale: 2 }),
    localAccountId: integer("local_account_id").references(() => accounts.id, { onDelete: "set null" }),
    localCreditCardId: integer("local_credit_card_id").references(() => creditCards.id, { onDelete: "set null" }),
    syncEnabled: boolean("sync_enabled").default(true).notNull(),
    syncBalance: boolean("sync_balance").default(true).notNull(),
    lastSyncedAt: timestamp("last_synced_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("open_finance_links_user_ext_acc_idx").on(table.userId, table.externalAccountId),
    index("open_finance_links_conn_idx").on(table.connectionId),
  ],
);

export const openFinanceStagedTransactions = pgTable(
  "open_finance_staged_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    connectionId: uuid("connection_id")
      .references(() => openFinanceConnections.id, { onDelete: "cascade" })
      .notNull(),
    accountLinkId: uuid("account_link_id")
      .references(() => openFinanceAccountLinks.id, { onDelete: "cascade" })
      .notNull(),
    externalTransactionId: varchar("external_transaction_id", { length: 255 }).notNull(),
    importHash: varchar("import_hash", { length: 255 }).notNull(),
    rawDescription: varchar("raw_description", { length: 255 }).notNull(),
    editedDescription: varchar("edited_description", { length: 255 }).notNull(),
    type: varchar("type", { length: 50 }).notNull(), // income | expense | credit_card_expense
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    launchDate: date("launch_date").notNull(),
    dueDate: date("due_date").notNull(),
    competencyMonth: varchar("competency_month", { length: 7 }).notNull(),
    invoiceMonth: varchar("invoice_month", { length: 7 }),
    txStatus: varchar("tx_status", { length: 32 }).default("paid").notNull(), // paid | pending
    pluggyCategory: varchar("pluggy_category", { length: 255 }),
    suggestedCategoryId: integer("suggested_category_id").references(() => categories.id, { onDelete: "set null" }),
    suggestedSubcategoryId: integer("suggested_subcategory_id").references(() => subcategories.id, { onDelete: "set null" }),
    installmentCurrent: integer("installment_current"),
    installmentTotal: integer("installment_total"),
    reviewStatus: varchar("review_status", { length: 32 }).default("pending").notNull(), // pending | approved | ignored
    approvedTransactionId: integer("approved_transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("open_finance_staged_user_ext_tx_idx").on(table.userId, table.externalTransactionId),
    index("open_finance_staged_user_status_idx").on(table.userId, table.reviewStatus, table.launchDate),
    index("open_finance_staged_link_idx").on(table.accountLinkId),
  ],
);

export const openFinanceConnectionsRelations = relations(openFinanceConnections, ({ one, many }) => ({
  user: one(users, {
    fields: [openFinanceConnections.userId],
    references: [users.id],
  }),
  accountLinks: many(openFinanceAccountLinks),
  stagedTransactions: many(openFinanceStagedTransactions),
}));

export const openFinanceAccountLinksRelations = relations(openFinanceAccountLinks, ({ one, many }) => ({
  user: one(users, {
    fields: [openFinanceAccountLinks.userId],
    references: [users.id],
  }),
  connection: one(openFinanceConnections, {
    fields: [openFinanceAccountLinks.connectionId],
    references: [openFinanceConnections.id],
  }),
  localAccount: one(accounts, {
    fields: [openFinanceAccountLinks.localAccountId],
    references: [accounts.id],
  }),
  localCreditCard: one(creditCards, {
    fields: [openFinanceAccountLinks.localCreditCardId],
    references: [creditCards.id],
  }),
  stagedTransactions: many(openFinanceStagedTransactions),
}));

export const openFinanceStagedTransactionsRelations = relations(openFinanceStagedTransactions, ({ one }) => ({
  user: one(users, {
    fields: [openFinanceStagedTransactions.userId],
    references: [users.id],
  }),
  connection: one(openFinanceConnections, {
    fields: [openFinanceStagedTransactions.connectionId],
    references: [openFinanceConnections.id],
  }),
  accountLink: one(openFinanceAccountLinks, {
    fields: [openFinanceStagedTransactions.accountLinkId],
    references: [openFinanceAccountLinks.id],
  }),
  suggestedCategory: one(categories, {
    fields: [openFinanceStagedTransactions.suggestedCategoryId],
    references: [categories.id],
  }),
  suggestedSubcategory: one(subcategories, {
    fields: [openFinanceStagedTransactions.suggestedSubcategoryId],
    references: [subcategories.id],
  }),
  approvedTransaction: one(transactions, {
    fields: [openFinanceStagedTransactions.approvedTransactionId],
    references: [transactions.id],
  }),
}));


