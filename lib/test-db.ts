import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

/** Applies the migrations to a throwaway test database. */
export function migrateTestDatabase(url: string) {
  // Run the CLI through node: the shell shim in node_modules/.bin does not start on Windows
  const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  execFileSync(process.execPath, [cli, "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
