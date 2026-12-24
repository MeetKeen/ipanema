import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { SESSION_TTL_SECONDS, signSession, verifySession } from "./session";

const COOKIE_NAME = "session";

/** Allowed only in server actions and route handlers. */
export async function createSession(userId: string): Promise<void> {
  const token = await signSession(userId);
  const protocol = (await headers()).get("x-forwarded-proto");
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    // Not tied to NODE_ENV: a local production build is served over plain HTTP
    secure: protocol === "https",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

/** Allowed only in server actions and route handlers. */
export async function destroySession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}

export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  const userId = await verifySession(token);
  if (!userId) return null;
  return db.user.findUnique({ where: { id: userId }, include: { calendar: true } });
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
