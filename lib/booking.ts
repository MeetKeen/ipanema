import type { Prisma, PrismaClient } from "@prisma/client";
import { isBusyError } from "./db";
import { generateSlots, type SlotSchedule } from "./slots";
import { findOrCreateVerifiedUser, type VerifiedContact } from "./users";

/**
 * Who is booking. Both forms must already be authenticated by the caller:
 * `userId` comes from the session, a contact only after its code was verified.
 */
export type BookingClient = { userId: string } | VerifiedContact;

export type BookingResult =
  // deliveryId is the webhook event to send once the transaction is committed
  | { status: "booked"; bookingId: string; userId: string; deliveryId: string }
  | { status: "already_booked"; bookingId: string; userId: string }
  | { status: "full" | "invalid_time" | "busy" | "not_found" };

// Thrown inside the transaction to roll it back
class Rejected extends Error {
  constructor(readonly status: "full" | "invalid_time" | "busy") {
    super(status);
  }
}

export async function createBooking(
  db: PrismaClient,
  { slug, startsAt, client }: { slug: string; startsAt: Date; client: BookingClient },
  now: Date = new Date(),
): Promise<BookingResult> {
  try {
    // Only `tx` inside: a query through `db` would wait for the connection held by this transaction
    return await db.$transaction((tx) => book(tx, slug, startsAt, client, now));
  } catch (error) {
    if (error instanceof Rejected) return { status: error.status };
    if (isBusyError(error)) return { status: "busy" };
    throw error;
  }
}

async function book(
  tx: Prisma.TransactionClient,
  slug: string,
  startsAt: Date,
  client: BookingClient,
  now: Date,
): Promise<BookingResult> {
  const calendar = await tx.calendar.findUnique({ where: { slug }, include: { workingDays: true } });
  if (!calendar) return { status: "not_found" };
  if (!generateSlots(calendar, now).some((slot) => slot.getTime() === startsAt.getTime())) {
    throw new Rejected("invalid_time");
  }

  const user =
    "userId" in client
      ? await tx.user.findUniqueOrThrow({ where: { id: client.userId } })
      : await findOrCreateVerifiedUser(tx, client);

  const slot = await tx.slot.upsert({
    where: { calendarId_startsAt: { calendarId: calendar.id, startsAt } },
    create: { calendarId: calendar.id, startsAt },
    update: {},
  });

  const existing = await tx.booking.findUnique({
    where: { slotId_userId: { slotId: slot.id, userId: user.id } },
  });
  if (existing?.status === "active") {
    return { status: "already_booked", bookingId: existing.id, userId: user.id };
  }

  if (!(await takePlace(tx, slot.id, calendar.capacity))) throw new Rejected("full");

  let bookingId: string;
  if (existing) {
    const revived = await tx.booking.updateMany({
      where: { id: existing.id, status: "cancelled" },
      data: { status: "active" },
    });
    if (revived.count === 0) throw new Rejected("busy");
    bookingId = existing.id;
  } else {
    bookingId = (await tx.booking.create({ data: { slotId: slot.id, userId: user.id } })).id;
  }

  const delivery = await tx.webhookDelivery.create({
    data: {
      bookingId,
      status: "pending",
      payload: {
        event: "booking.created",
        bookingId,
        startsAt: startsAt.toISOString(),
        timezone: calendar.timezone,
        client: { firstName: user.firstName, lastName: user.lastName, phone: user.phone },
        calendar: {
          id: calendar.id,
          slug: calendar.slug,
          businessName: calendar.businessName,
          format: calendar.format,
        },
      },
    },
  });

  return { status: "booked", bookingId, userId: user.id, deliveryId: delivery.id };
}

/**
 * Takes one place in a slot, returns false when it is full. The limit is enforced by
 * this single conditional update, never by a read followed by a write.
 */
export async function takePlace(client: Prisma.TransactionClient, slotId: string, capacity: number) {
  const { count } = await client.slot.updateMany({
    where: { id: slotId, bookedCount: { lt: capacity } },
    data: { bookedCount: { increment: 1 } },
  });
  return count === 1;
}

export type CancelResult = { status: "cancelled" | "not_cancellable" | "busy" };

/**
 * Cancels the user's own future booking and frees its place. `userId` must come from the session.
 */
export async function cancelBooking(
  db: PrismaClient,
  { bookingId, userId }: { bookingId: string; userId: string },
  now: Date = new Date(),
): Promise<CancelResult> {
  try {
    return await db.$transaction(async (tx): Promise<CancelResult> => {
      const { count } = await tx.booking.updateMany({
        where: { id: bookingId, userId, status: "active", slot: { startsAt: { gt: now } } },
        data: { status: "cancelled" },
      });
      // A repeated cancellation ends here, so the place is freed only once
      if (count !== 1) return { status: "not_cancellable" };

      const { slotId } = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
      await tx.slot.update({ where: { id: slotId }, data: { bookedCount: { decrement: 1 } } });
      return { status: "cancelled" };
    });
  } catch (error) {
    if (isBusyError(error)) return { status: "busy" };
    throw error;
  }
}

/**
 * All bookings of the user: active future ones soonest first, then past and cancelled
 * ones newest first.
 */
export async function getUserBookings(db: PrismaClient, userId: string, now: Date = new Date()) {
  const bookings = await db.booking.findMany({
    where: { userId },
    include: { slot: { include: { calendar: { include: { owner: true } } } } },
    orderBy: { slot: { startsAt: "asc" } },
  });
  const isUpcoming = ({ status, slot }: (typeof bookings)[number]) => status === "active" && slot.startsAt > now;
  return {
    upcoming: bookings.filter(isUpcoming),
    history: bookings.filter((booking) => !isUpcoming(booking)).reverse(),
  };
}

/** Generated slots with the number of free places in each. */
export async function getSlotsWithPlaces(
  db: PrismaClient,
  calendar: SlotSchedule & { id: string; capacity: number },
  now: Date = new Date(),
) {
  const slots = generateSlots(calendar, now);
  const rows = await db.slot.findMany({ where: { calendarId: calendar.id, startsAt: { gt: now } } });
  const booked = new Map(rows.map((row) => [row.startsAt.getTime(), row.bookedCount]));
  return slots.map((startsAt) => ({
    startsAt,
    free: Math.max(0, calendar.capacity - (booked.get(startsAt.getTime()) ?? 0)),
  }));
}
