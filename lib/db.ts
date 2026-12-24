import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// A single client per process: SQLite is limited to one connection, and dev reloads must not create new ones.
export const db = globalForPrisma.prisma ?? new PrismaClient();

globalForPrisma.prisma = db;

export const BUSY_MESSAGE = "Сервис занят, попробуйте ещё раз";

// SQLite write timeout, connection pool timeout, transaction API error
const BUSY_ERROR_CODES = ["P1008", "P2024", "P2028"];

/** True when the database was busy and the request can simply be repeated. */
export function isBusyError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && BUSY_ERROR_CODES.includes(error.code);
}
