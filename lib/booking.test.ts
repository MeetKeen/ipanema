import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { cancelBooking, createBooking, getSlotsWithPlaces, getUserBookings, takePlace } from "./booking";
import { migrateTestDatabase } from "./test-db";

// A throwaway database: the development one must never be touched
const directory = mkdtempSync(join(tmpdir(), "booking-test-"));
const url = `file:${join(directory, "test.db")}`;
const db = new PrismaClient({ datasourceUrl: `${url}?connection_limit=1` });

// Monday, 10:00 in Moscow
const now = new Date("2027-01-04T07:00:00Z");
const startsAt = new Date("2027-01-05T07:00:00Z");
const slug = "test";

const contact = (n: number) => ({ phone: `+7900000000${n}`, firstName: "Ivan", lastName: `Client${n}` });
const book = (n: number, time = startsAt) => createBooking(db, { slug, startsAt: time, client: contact(n) }, now);
const bookedCount = async () => (await db.slot.findFirstOrThrow()).bookedCount;

beforeAll(async () => {
  migrateTestDatabase(url);
}, 60_000);

beforeEach(async () => {
  await db.webhookDelivery.deleteMany();
  await db.booking.deleteMany();
  await db.slot.deleteMany();
  await db.calendar.deleteMany();
  await db.user.deleteMany();
  await db.calendar.create({
    data: {
      slug,
      format: "group",
      capacity: 2,
      timezone: "Europe/Moscow",
      owner: { create: { phone: "+79990000000", firstName: "Anna", lastName: "Owner" } },
      workingDays: { create: [{ weekday: 1, startHour: 9, endHour: 18 }, { weekday: 2, startHour: 9, endHour: 18 }] },
    },
  });
});

afterAll(async () => {
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});

describe("createBooking", () => {
  it("creates a booking with a pending webhook delivery", async () => {
    const result = await book(1);
    expect(result.status).toBe("booked");
    expect(await db.webhookDelivery.findMany()).toMatchObject([
      {
        status: "pending",
        payload: {
          event: "booking.created",
          startsAt: startsAt.toISOString(),
          timezone: "Europe/Moscow",
          client: contact(1),
          calendar: { slug },
        },
      },
    ]);
  });

  it("never exceeds the capacity under concurrent requests", async () => {
    const results = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map((n) => book(n)));
    const statuses = results.map((result) => result.status);
    expect(statuses.filter((status) => status === "booked")).toHaveLength(2);
    expect(statuses.filter((status) => status === "full")).toHaveLength(6);
    expect(await bookedCount()).toBe(2);
    expect(await db.booking.count()).toBe(2);
    expect(await db.webhookDelivery.count()).toBe(2);
    // Rejected clients leave nothing behind: the owner and the two booked ones
    expect(await db.user.count()).toBe(3);
  });

  // No transaction on purpose: SQLite runs transactions one by one, which would hide
  // a read-then-write implementation of the limit
  it("takes no more places than the capacity without a transaction", async () => {
    const calendar = await db.calendar.findUniqueOrThrow({ where: { slug } });
    const slot = await db.slot.create({ data: { calendarId: calendar.id, startsAt } });
    const taken = await Promise.all(Array.from({ length: 20 }, () => takePlace(db, slot.id, 2)));
    expect(taken.filter(Boolean)).toHaveLength(2);
    expect(await bookedCount()).toBe(2);
  });

  it("reports an unknown calendar", async () => {
    const result = await createBooking(db, { slug: "nope", startsAt, client: contact(1) }, now);
    expect(result).toEqual({ status: "not_found" });
  });

  it("does not take a second place for a repeated booking", async () => {
    const results = await Promise.all([book(1), book(1)]);
    expect(results.map((result) => result.status).sort()).toEqual(["already_booked", "booked"]);
    expect(await bookedCount()).toBe(1);
    expect(await db.webhookDelivery.count()).toBe(1);
  });

  it("keeps the name of an existing user", async () => {
    await createBooking(db, { slug, startsAt, client: { ...contact(1), phone: "+79990000000" } }, now);
    expect(await db.user.findMany()).toMatchObject([{ firstName: "Anna", lastName: "Owner" }]);
  });

  it.each([
    ["the past", "2027-01-04T06:00:00Z"],
    ["outside working hours", "2027-01-05T18:00:00Z"],
    ["off the hourly grid", "2027-01-05T07:30:00Z"],
    ["a day off", "2027-01-06T07:00:00Z"],
    ["beyond 14 days", "2027-01-18T07:00:00Z"],
  ])("rejects a time in %s", async (_name, time) => {
    expect(await book(1, new Date(time))).toEqual({ status: "invalid_time" });
    expect(await db.slot.count()).toBe(0);
    expect(await db.user.count()).toBe(1);
  });

  it("never shows a negative number of free places", async () => {
    await book(1);
    await book(2);
    await db.calendar.updateMany({ data: { capacity: 1 } });
    const calendar = await db.calendar.findUniqueOrThrow({ where: { slug }, include: { workingDays: true } });
    const slots = await getSlotsWithPlaces(db, calendar, now);
    expect(slots.find((slot) => slot.startsAt.getTime() === startsAt.getTime())?.free).toBe(0);
  });
});

describe("cancelBooking", () => {
  const bookOk = async (n: number, time = startsAt) => {
    const result = await book(n, time);
    if (result.status !== "booked") throw new Error(`expected booked, got ${result.status}`);
    return result;
  };
  const cancel = ({ bookingId, userId }: { bookingId: string; userId: string }, at = now) =>
    cancelBooking(db, { bookingId, userId }, at);
  const expectConsistentCounters = async () => {
    for (const slot of await db.slot.findMany({ include: { bookings: { where: { status: "active" } } } })) {
      expect(slot.bookedCount).toBe(slot.bookings.length);
    }
  };

  beforeEach(async () => {
    await db.calendar.updateMany({ data: { capacity: 1 } });
  });

  it("frees the place for another client, and the cancelled one has to compete again", async () => {
    const first = await bookOk(1);
    expect((await book(2)).status).toBe("full");

    expect(await cancel(first)).toEqual({ status: "cancelled" });
    expect(await bookedCount()).toBe(0);
    const second = await bookOk(2);
    expect((await book(1)).status).toBe("full");
    await expectConsistentCounters();

    // Rebooking after cancelling revives the same row and sends a new event
    await cancel(second);
    expect((await bookOk(1)).bookingId).toBe(first.bookingId);
    expect(await db.booking.count()).toBe(2);
    expect(await db.webhookDelivery.count()).toBe(3);
    await expectConsistentCounters();
  });

  it("frees exactly one place on a concurrent double cancel", async () => {
    await db.calendar.updateMany({ data: { capacity: 2 } });
    const first = await bookOk(1);
    await bookOk(2);
    const results = await Promise.all([cancel(first), cancel(first)]);
    expect(results.map((result) => result.status).sort()).toEqual(["cancelled", "not_cancellable"]);
    expect(await bookedCount()).toBe(1);
    await expectConsistentCounters();
  });

  it("keeps the counter equal to the active bookings when cancelling and booking run concurrently", async () => {
    await db.calendar.updateMany({ data: { capacity: 2 } });
    const first = await bookOk(1);
    const second = await bookOk(2);
    const [cancelledFirst, , , cancelledSecond] = await Promise.all([
      cancel(first),
      book(3),
      book(4),
      cancel(second),
      book(1),
    ]);
    expect([cancelledFirst.status, cancelledSecond.status]).toEqual(["cancelled", "cancelled"]);
    expect(await bookedCount()).toBeLessThanOrEqual(2);
    await expectConsistentCounters();
  });

  it("keeps bookings above a lowered capacity and gives a place only once one is really free", async () => {
    await db.calendar.updateMany({ data: { capacity: 2 } });
    const first = await bookOk(1);
    const second = await bookOk(2);
    await db.calendar.updateMany({ data: { capacity: 1 } });

    // A client who is already booked is told so even though the slot is over its limit
    expect((await book(1)).status).toBe("already_booked");
    expect((await book(3)).status).toBe("full");
    expect(await db.booking.count({ where: { status: "active" } })).toBe(2);

    await cancel(first);
    expect((await book(3)).status).toBe("full");
    await cancel(second);
    await bookOk(3);
    await expectConsistentCounters();
  });

  it("does not cancel another user's booking", async () => {
    const first = await bookOk(1);
    const second = await bookOk(2, new Date("2027-01-05T08:00:00Z"));
    expect(await cancel({ bookingId: first.bookingId, userId: second.userId })).toEqual({
      status: "not_cancellable",
    });
    expect(await db.booking.count({ where: { status: "active" } })).toBe(2);
    await expectConsistentCounters();
  });

  it("does not cancel a booking that has already started", async () => {
    const first = await bookOk(1);
    expect(await cancel(first, startsAt)).toEqual({ status: "not_cancellable" });
    expect(await db.booking.findMany()).toMatchObject([{ status: "active" }]);
    await expectConsistentCounters();
  });

  it("lists own bookings: upcoming soonest first, then past and cancelled newest first", async () => {
    const at = (hour: string) => new Date(`2027-01-05T${hour}:00:00Z`);
    const later = await bookOk(1, at("10"));
    const cancelled = await bookOk(1, at("11"));
    const past = await bookOk(1, at("07"));
    const sooner = await bookOk(1, at("09"));
    await bookOk(2, at("12"));
    await cancel(cancelled);

    const { upcoming, history } = await getUserBookings(db, later.userId, at("08"));
    expect(upcoming.map((booking) => booking.id)).toEqual([sooner.bookingId, later.bookingId]);
    expect(history.map((booking) => booking.id)).toEqual([cancelled.bookingId, past.bookingId]);
  });
});
