// Prepares a fresh clone: creates .env and the database. Safe to run again.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);

const env = readFileSync(new URL(".env.example", root), "utf8").replace(
  /^SESSION_SECRET=.*$/m,
  `SESSION_SECRET="${randomBytes(32).toString("hex")}"`,
);
try {
  // "wx" fails when the file exists, so an existing .env is never overwritten
  writeFileSync(new URL(".env", root), env, { flag: "wx", mode: 0o600 });
  console.log("Created .env with a random SESSION_SECRET");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log(".env already exists, left unchanged");
}

// The CLI entry is run with the current Node: the shims in node_modules/.bin differ between platforms
const prisma = createRequire(import.meta.url).resolve("prisma/build/index.js");
for (const args of [["generate"], ["migrate", "deploy"]]) {
  const { status } = spawnSync(process.execPath, [prisma, ...args], {
    cwd: fileURLToPath(root),
    stdio: "inherit",
  });
  if (status !== 0) process.exit(status ?? 1);
}
