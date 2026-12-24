import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// A single client per process: SQLite is limited to one connection, and dev reloads must not create new ones.
export const db = globalForPrisma.prisma ?? createClient();

// A deployment has no writable disk, so it talks to a hosted SQLite (Turso) over the network
function createClient(): PrismaClient {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) return new PrismaClient();
  return new PrismaClient({ adapter: new PrismaLibSQL({ url, authToken: process.env.TURSO_AUTH_TOKEN }) });
}

globalForPrisma.prisma = db;

export const BUSY_MESSAGE = "Сервис занят, попробуйте ещё раз";

// SQLite write timeout, connection pool timeout, transaction API error
const BUSY_ERROR_CODES = ["P1008", "P2024", "P2028"];

/** True when the database was busy and the request can simply be repeated. */
export function isBusyError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return BUSY_ERROR_CODES.includes(error.code);
  // Through the Turso adapter a locked database comes as an untyped error
  return error instanceof Prisma.PrismaClientUnknownRequestError && error.message.includes("SQLITE_BUSY");
}
