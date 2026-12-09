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

async function runMigration() {
  const migrationPath = path.join(process.cwd(), "drizzle", "0014_open_finance_pluggy.sql");
  const rawSql = fs.readFileSync(migrationPath, "utf8");
  const statements = rawSql
    .split("--> statement-breakpoint")
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0);

  await sql.begin(async (tx) => {
    for (const statement of statements) {
      await tx.unsafe(statement);
    }
  });

  const tables = await sql<{ tablename: string }[]>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename IN ('open_finance_connections', 'open_finance_account_links')
    ORDER BY tablename;
  `;

  console.log("Migration 0014_open_finance_pluggy applied successfully.");
  console.log("Verified tables:", tables.map((t) => t.tablename).join(", "));

  await sql.end();
}

runMigration().catch((err: unknown) => {
  console.error("Failed to run Open Finance migration:", err);
  process.exit(1);
});
