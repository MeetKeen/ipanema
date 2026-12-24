import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { isBusyError } from "./db";

const clientVersion = Prisma.prismaVersion.client;

describe("isBusyError", () => {
  it("recognizes a local timeout and a locked hosted database", () => {
    const timeout = new Prisma.PrismaClientKnownRequestError("timeout", { code: "P2028", clientVersion });
    const locked = new Prisma.PrismaClientUnknownRequestError("SQLITE_BUSY: database is locked", { clientVersion });
    expect(isBusyError(timeout)).toBe(true);
    expect(isBusyError(locked)).toBe(true);
  });

  it("does not hide other failures", () => {
    const other = new Prisma.PrismaClientUnknownRequestError("SQLITE_CORRUPT", { clientVersion });
    expect(isBusyError(other)).toBe(false);
    expect(isBusyError(new Error("SQLITE_BUSY"))).toBe(false);
  });
});
