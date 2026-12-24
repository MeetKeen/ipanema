import { IANAZone } from "luxon";
import { z } from "zod";

const id = z.string().min(1).max(64);
const name = z.string().min(1).max(100);

/** The booking event as the external system receives it. */
export const crmEventSchema = z.object({
  event: z.literal("booking.created"),
  bookingId: id,
  startsAt: z.iso.datetime(),
  timezone: z.string().max(64).refine((zone) => IANAZone.isValidZone(zone)),
  client: z.object({ firstName: name, lastName: name, phone: z.string().min(1).max(20) }),
  calendar: z.object({
    id,
    slug: id,
    businessName: z.string().max(100).nullable(),
    format: z.enum(["individual", "group"]),
  }),
});
