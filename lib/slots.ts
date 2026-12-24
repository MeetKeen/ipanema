import { DateTime } from "luxon";

export const SLOT_DAYS = 14;

export type SlotSchedule = {
  timezone: string; // IANA name
  workingDays: { weekday: number; startHour: number; endHour: number }[];
};

/**
 * Bookable slot start times: future only, within SLOT_DAYS calendar days of the
 * calendar timezone starting today, in ascending order. The single source of
 * truth both for display and for validation of a submitted time.
 */
export function generateSlots({ timezone, workingDays }: SlotSchedule, now: Date = new Date()): Date[] {
  const today = DateTime.fromJSDate(now, { zone: timezone });
  // Dates are iterated in UTC so that DST cannot affect the day arithmetic
  const firstDate = DateTime.utc(today.year, today.month, today.day);
  const slots: Date[] = [];

  for (let offset = 0; offset < SLOT_DAYS; offset++) {
    const { year, month, day, weekday } = firstDate.plus({ days: offset });
    const workingDay = workingDays.find((item) => item.weekday === weekday);
    if (!workingDay) continue;

    for (let hour = workingDay.startHour; hour < workingDay.endHour; hour++) {
      const local = DateTime.fromObject({ year, month, day, hour }, { zone: timezone });
      // A wall time skipped by DST is shifted by luxon: there is no such slot
      if (local.day !== day || local.hour !== hour || local.minute !== 0) continue;
      if (local.toMillis() > now.getTime()) slots.push(local.toJSDate());
    }
  }
  return slots;
}
