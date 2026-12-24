import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyCode } from "./code";
import { SESSION_TTL_SECONDS, signSession, verifySession } from "./session";

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "a".repeat(32));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("session token", () => {
  it("round-trips the user id", async () => {
    expect(await verifySession(await signSession("user-1"))).toBe("user-1");
  });

  it("rejects a token signed with another secret", async () => {
    const token = await signSession("user-1");
    vi.stubEnv("SESSION_SECRET", "b".repeat(32));
    expect(await verifySession(token)).toBeNull();
  });

  it("rejects an expired token", async () => {
    vi.useFakeTimers();
    const token = await signSession("user-1");
    vi.advanceTimersByTime((SESSION_TTL_SECONDS + 1) * 1000);
    expect(await verifySession(token)).toBeNull();
  });
});

describe("verifyCode", () => {
  it("accepts only the test code", async () => {
    await expect(verifyCode("+79001234567", "0000")).resolves.toBe(true);
    await expect(verifyCode("+79001234567", "1234")).resolves.toBe(false);
  });
});
