import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createBooking } from "./booking";
import { crmEventSchema } from "./crm-event";
import { migrateTestDatabase } from "./test-db";
import { deliverWebhook } from "./webhook";

// A throwaway database: the development one must never be touched
const directory = mkdtempSync(join(tmpdir(), "webhook-test-"));
const url = `file:${join(directory, "test.db")}`;
const db = new PrismaClient({ datasourceUrl: `${url}?connection_limit=1` });

let deliveryId: string;
let server: Server | undefined;

async function listen(handler: RequestListener) {
  server = createServer(handler);
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
}

async function close() {
  if (!server) return;
  server.closeAllConnections();
  await new Promise((resolve) => server!.close(resolve));
  server = undefined;
}

const delivery = () => db.webhookDelivery.findUniqueOrThrow({ where: { id: deliveryId } });

beforeAll(async () => {
  migrateTestDatabase(url);
  await db.calendar.create({
    data: {
      slug: "test",
      format: "group",
      capacity: 2,
      timezone: "Europe/Moscow",
      owner: { create: { phone: "+79990000000", firstName: "Anna", lastName: "Owner" } },
      workingDays: { create: [{ weekday: 2, startHour: 9, endHour: 18 }] },
    },
  });
  // Monday; the slot is on Tuesday, 10:00 in Moscow
  const result = await createBooking(
    db,
    {
      slug: "test",
      startsAt: new Date("2027-01-05T07:00:00Z"),
      client: { phone: "+79000000001", firstName: "Ivan", lastName: "Client" },
    },
    new Date("2027-01-04T07:00:00Z"),
  );
  if (result.status !== "booked") throw new Error(result.status);
  deliveryId = result.deliveryId;
}, 60_000);

beforeEach(async () => {
  await db.webhookDelivery.update({ where: { id: deliveryId }, data: { status: "pending", lastError: null } });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await close();
});

afterAll(async () => {
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});

describe("deliverWebhook", () => {
  it("posts the stored payload as JSON and marks the delivery sent", async () => {
    const requests: { method?: string; type?: string; body: string }[] = [];
    const target = await listen((request, response) => {
      let body = "";
      request.on("data", (chunk) => (body += chunk));
      request.on("end", () => {
        requests.push({ method: request.method, type: request.headers["content-type"], body });
        response.writeHead(201).end();
      });
    });

    await deliverWebhook(db, deliveryId, target);

    expect(await delivery()).toMatchObject({ status: "sent", lastError: null });
    expect(requests).toMatchObject([{ method: "POST", type: "application/json" }]);
    const body = JSON.parse(requests[0].body);
    expect(body).toEqual((await delivery()).payload);
    // The receiving side accepts exactly what booking produces
    expect(crmEventSchema.parse(body)).toEqual(body);

    // A sent event is not sent again
    await deliverWebhook(db, deliveryId, target);
    expect(requests).toHaveLength(1);
  });

  it.each([500, 302])("marks the delivery failed on HTTP %i", async (status) => {
    const target = await listen((_request, response) => response.writeHead(status, { location: "/ok" }).end());
    await deliverWebhook(db, deliveryId, target);
    expect(await delivery()).toMatchObject({ status: "failed", lastError: `HTTP ${status}` });
  });

  it("marks the delivery failed on a network error", async () => {
    const target = await listen(() => {});
    await close();
    await deliverWebhook(db, deliveryId, target);
    expect(await delivery()).toMatchObject({ status: "failed", lastError: expect.stringContaining("ECONNREFUSED") });
  });

  it("marks the delivery failed on a timeout", async () => {
    const target = await listen(() => {});
    await deliverWebhook(db, deliveryId, target, 100);
    expect(await delivery()).toMatchObject({ status: "failed", lastError: expect.stringContaining("timeout") });
  });

  it("marks the delivery failed when the URL is not set", async () => {
    await deliverWebhook(db, deliveryId, "");
    expect(await delivery()).toMatchObject({ status: "failed", lastError: "WEBHOOK_URL is not set" });
  });

  it("does not throw when the database fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = new PrismaClient({ datasourceUrl: `file:${join(directory, "missing", "test.db")}` });
    await expect(deliverWebhook(broken, deliveryId, "http://127.0.0.1:1/")).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
    await broken.$disconnect();
  });
});
