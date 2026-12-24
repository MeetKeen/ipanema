import type { PrismaClient } from "@prisma/client";

const TIMEOUT_MS = 5000;
const MAX_ERROR_LENGTH = 500;

/**
 * Sends the stored event to the external system and records the outcome. A single
 * attempt: a delivery that is already sent is skipped. Never throws, so it cannot
 * affect the booking. No transaction is held during the HTTP call.
 */
export async function deliverWebhook(
  db: PrismaClient,
  deliveryId: string,
  url: string | undefined = process.env.WEBHOOK_URL,
  timeoutMs: number = TIMEOUT_MS,
): Promise<void> {
  try {
    const delivery = await db.webhookDelivery.findUnique({ where: { id: deliveryId } });
    if (!delivery || delivery.status === "sent") return;

    const error = await post(url, delivery.payload, timeoutMs);
    await db.webhookDelivery.update({
      where: { id: deliveryId },
      data: error
        ? { status: "failed", lastError: error.slice(0, MAX_ERROR_LENGTH) }
        : { status: "sent", lastError: null },
    });
  } catch (error) {
    // The database is unavailable or busy: the delivery keeps its previous status
    console.error(`Webhook delivery ${deliveryId} was not recorded`, error);
  }
}

/** Returns the error description, or null when the receiver accepted the event. */
async function post(url: string | undefined, payload: unknown, timeoutMs: number): Promise<string | null> {
  if (!url) return "WEBHOOK_URL is not set";
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      // A followed redirect could turn the POST into a GET and report a false success
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    // The body is not needed, and an unread one keeps the connection busy
    await response.body?.cancel().catch(() => {});
    return response.ok ? null : `HTTP ${response.status}`;
  } catch (error) {
    if (!(error instanceof Error)) return String(error);
    // fetch hides the actual network error in `cause`
    return error.cause instanceof Error ? `${error.message}: ${error.cause.message}` : error.message;
  }
}
