import * as dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

dotenv.config({ path: ".env.local" });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not configured in .env.local");
  process.exit(1);
}

const sql = postgres(databaseUrl, { max: 1 });

const MIGRATION_FILES = ["0014_open_finance_pluggy.sql", "0015_open_finance_staging.sql"] as const;

async function runMigration() {
  await sql.begin(async (tx) => {
    for (const filename of MIGRATION_FILES) {
      const migrationPath = path.join(process.cwd(), "drizzle", filename);
      const rawSql = fs.readFileSync(migrationPath, "utf8");
      const statements = rawSql
        .split("--> statement-breakpoint")
        .map((stmt) => stmt.trim())
        .filter((stmt) => stmt.length > 0);

      for (const statement of statements) {
        await tx.unsafe(statement);
      }
    }
  });

  const tables = await sql<{ tablename: string }[]>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename IN (
        'open_finance_connections',
        'open_finance_account_links',
        'open_finance_staged_transactions'
      )
    ORDER BY tablename;
  `;

  console.log("Open Finance migrations (0014 + 0015) applied successfully.");
  console.log("Verified tables:", tables.map((t) => t.tablename).join(", "));

  await sql.end();
}

runMigration().catch((err: unknown) => {
  console.error("Failed to run Open Finance migrations:", err);
  process.exit(1);
});
