// Applies prisma/migrations to the Turso database: `prisma migrate` cannot connect to it
import { readdirSync, readFileSync } from "node:fs";
import { createClient } from "@libsql/client";

const url = process.env.TURSO_DATABASE_URL;
if (!url) {
  console.error("TURSO_DATABASE_URL is not set");
  process.exit(1);
}

const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
await client.execute("CREATE TABLE IF NOT EXISTS _applied_migrations (name TEXT PRIMARY KEY)");
const applied = new Set((await client.execute("SELECT name FROM _applied_migrations")).rows.map((row) => row.name));

const root = new URL("../prisma/migrations/", import.meta.url);
const pending = readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !applied.has(entry.name))
  .map((entry) => entry.name)
  .sort();

for (const name of pending) {
  const sql = readFileSync(new URL(`${name}/migration.sql`, root), "utf8");
  // One script per migration, so a failure leaves no half-applied schema
  await client.executeMultiple(
    `BEGIN;\n${sql}\nINSERT INTO _applied_migrations (name) VALUES ('${name}');\nCOMMIT;`,
  );
  console.log(`Applied ${name}`);
}
client.close();
