import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { generateSlots } from "./slots";

const everyDay = (startHour: number, endHour: number) =>
  [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, startHour, endHour }));

const localSlots = (timezone: string, date: string, slots: Date[]) =>
  slots
    .map((slot) => DateTime.fromJSDate(slot, { zone: timezone }))
    .filter((slot) => slot.toISODate() === date)
    .map((slot) => slot.hour);

describe("generateSlots", () => {
  // 2027-01-04 is a Monday, 10:30 in Moscow
  const now = new Date("2027-01-04T07:30:00Z");

  it("returns only future slots of working days within 14 days", () => {
    const slots = generateSlots(
      { timezone: "Europe/Moscow", workingDays: [{ weekday: 1, startHour: 9, endHour: 12 }] },
      now,
    );
    // Today 11:00 and three hours of the next Monday; the Monday after that is day 15
    expect(slots.map((slot) => slot.toISOString())).toEqual([
      "2027-01-04T08:00:00.000Z",
      "2027-01-11T06:00:00.000Z",
      "2027-01-11T07:00:00.000Z",
      "2027-01-11T08:00:00.000Z",
    ]);
  });

  it("supports an interval ending at midnight", () => {
    const slots = generateSlots({ timezone: "Europe/Moscow", workingDays: everyDay(22, 24) }, now);
    expect(localSlots("Europe/Moscow", "2027-01-05", slots)).toEqual([22, 23]);
  });

  it.each([
    // Spring forward: 02:00 does not exist
    ["2027-03-27T12:00:00Z", "2027-03-28", [0, 1, 3]],
    // Fall back: 02:00 happens twice but gives one slot
    ["2027-10-30T12:00:00Z", "2027-10-31", [0, 1, 2, 3]],
  ])("handles the DST transition after %s", (from, date, hours) => {
    const slots = generateSlots({ timezone: "Europe/Berlin", workingDays: everyDay(0, 4) }, new Date(from));
    expect(localSlots("Europe/Berlin", date, slots)).toEqual(hours);
    expect(new Set(slots.map((slot) => slot.getTime())).size).toBe(slots.length);
  });
});
