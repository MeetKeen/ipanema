import { crmEventSchema } from "@/lib/crm-event";
import { db, isBusyError } from "@/lib/db";

// Local imitation of the external system, intentionally without authentication
const MAX_BODY_BYTES = 8 * 1024;

export async function POST(request: Request) {
  const body = await readLimited(request, MAX_BODY_BYTES);
  if (body === null) return Response.json({ error: "Body is too large" }, { status: 413 });

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = crmEventSchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "Invalid event" }, { status: 400 });

  try {
    await db.mockCrmEvent.create({ data: { payload: parsed.data } });
  } catch (error) {
    if (isBusyError(error)) return Response.json({ error: "Busy" }, { status: 503 });
    throw error;
  }
  return Response.json({ ok: true }, { status: 201 });
}

/** Reads the body as text, returns null as soon as it exceeds the limit. */
async function readLimited(request: Request, limit: number): Promise<string | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Counted while reading: Content-Length can be absent
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
