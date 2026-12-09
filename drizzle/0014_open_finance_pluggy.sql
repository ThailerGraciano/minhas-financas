CREATE TABLE IF NOT EXISTS "open_finance_connections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider" varchar(50) DEFAULT 'pluggy' NOT NULL,
  "external_item_id" varchar(255) NOT NULL,
  "connector_id" integer,
  "institution_name" varchar(255) NOT NULL,
  "institution_image_url" varchar(500),
  "institution_primary_color" varchar(32),
  "status" varchar(64) DEFAULT 'UPDATED' NOT NULL,
  "execution_status" varchar(64),
  "last_error_message" varchar(500),
  "consent_expires_at" timestamp,
  "last_synced_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "open_finance_conn_user_item_idx" ON "open_finance_connections" ("user_id", "external_item_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "open_finance_conn_external_item_idx" ON "open_finance_connections" ("external_item_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "open_finance_account_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "connection_id" uuid NOT NULL REFERENCES "open_finance_connections"("id") ON DELETE CASCADE,
  "external_account_id" varchar(255) NOT NULL,
  "external_account_name" varchar(255) NOT NULL,
  "external_account_type" varchar(50) NOT NULL,
  "external_account_subtype" varchar(64),
  "external_account_number" varchar(120),
  "currency_code" varchar(10) DEFAULT 'BRL' NOT NULL,
  "last_known_balance" numeric(12, 2),
  "local_account_id" integer REFERENCES "accounts"("id") ON DELETE SET NULL,
  "local_credit_card_id" integer REFERENCES "credit_cards"("id") ON DELETE SET NULL,
  "sync_enabled" boolean DEFAULT true NOT NULL,
  "sync_balance" boolean DEFAULT true NOT NULL,
  "last_synced_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "open_finance_links_user_ext_acc_idx" ON "open_finance_account_links" ("user_id", "external_account_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "open_finance_links_conn_idx" ON "open_finance_account_links" ("connection_id");
