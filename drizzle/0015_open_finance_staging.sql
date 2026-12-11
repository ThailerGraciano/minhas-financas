CREATE TABLE IF NOT EXISTS "open_finance_staged_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "connection_id" uuid NOT NULL REFERENCES "open_finance_connections"("id") ON DELETE CASCADE,
  "account_link_id" uuid NOT NULL REFERENCES "open_finance_account_links"("id") ON DELETE CASCADE,
  "external_transaction_id" varchar(255) NOT NULL,
  "import_hash" varchar(255) NOT NULL,
  "raw_description" varchar(255) NOT NULL,
  "edited_description" varchar(255) NOT NULL,
  "type" varchar(50) NOT NULL,
  "amount" numeric(12, 2) NOT NULL,
  "launch_date" date NOT NULL,
  "due_date" date NOT NULL,
  "competency_month" varchar(7) NOT NULL,
  "invoice_month" varchar(7),
  "tx_status" varchar(32) DEFAULT 'paid' NOT NULL,
  "pluggy_category" varchar(255),
  "suggested_category_id" integer REFERENCES "categories"("id") ON DELETE SET NULL,
  "suggested_subcategory_id" integer REFERENCES "subcategories"("id") ON DELETE SET NULL,
  "installment_current" integer,
  "installment_total" integer,
  "review_status" varchar(32) DEFAULT 'pending' NOT NULL,
  "approved_transaction_id" integer REFERENCES "transactions"("id") ON DELETE SET NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "open_finance_staged_user_ext_tx_idx" ON "open_finance_staged_transactions" ("user_id", "external_transaction_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "open_finance_staged_user_status_idx" ON "open_finance_staged_transactions" ("user_id", "review_status", "launch_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "open_finance_staged_link_idx" ON "open_finance_staged_transactions" ("account_link_id");
