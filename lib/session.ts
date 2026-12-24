import { jwtVerify, SignJWT } from "jose";

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

function getKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set and contain at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

export function signSession(userId: string): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS)
    .sign(getKey());
}

/** Returns the user id, or null for a tampered or expired token. */
export async function verifySession(token: string): Promise<string | null> {
  const key = getKey();
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}
