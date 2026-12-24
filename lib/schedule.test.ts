import { describe, expect, it } from "vitest";
import { parseSchedule } from "./schedule";

function form(fields: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) formData.set(name, value);
  return formData;
}

const monday = { day1: "on", start1: "9", end1: "18" };

describe("parseSchedule", () => {
  it("keeps only checked days and forces capacity 1 for the individual format", () => {
    const result = parseSchedule(
      form({ ...monday, start2: "10", end2: "12", format: "individual", capacity: "50" }),
    );
    expect(result.data).toEqual({
      format: "individual",
      capacity: 1,
      days: [{ weekday: 1, startHour: 9, endHour: 18 }],
    });
  });

  it("accepts a group schedule with a whole day interval", () => {
    const result = parseSchedule(
      form({ day7: "on", start7: "0", end7: "24", format: "group", capacity: "8" }),
    );
    expect(result.data).toEqual({
      format: "group",
      capacity: 8,
      days: [{ weekday: 7, startHour: 0, endHour: 24 }],
    });
  });

  it.each(["", "0", "101", "2.5", "abc"])("rejects group capacity %j", (capacity) => {
    const result = parseSchedule(form({ ...monday, format: "group", capacity }));
    expect(result.fieldErrors?.capacity).toBeDefined();
  });

  it.each([
    ["9", "9"],
    ["18", "9"],
    ["-1", "9"],
    ["9", "25"],
    ["9.5", "12"],
  ])("rejects the interval %s-%s on its day", (start3, end3) => {
    const result = parseSchedule(form({ day3: "on", start3, end3, format: "individual" }));
    expect(Object.keys(result.fieldErrors ?? {})).toEqual(["day3"]);
  });

  it.each<Record<string, string>>([{ end3: "12" }, { start3: "", end3: "12" }])("rejects a missing start hour: %j", (hours) => {
    const result = parseSchedule(form({ day3: "on", ...hours, format: "individual" }));
    expect(result.fieldErrors?.day3).toBeDefined();
  });

  it("requires a working day", () => {
    expect(parseSchedule(form({ format: "individual" })).fieldErrors?.days).toBeDefined();
  });

  it("rejects an unknown format", () => {
    expect(parseSchedule(form({ ...monday, format: "other" })).fieldErrors?.format).toBeDefined();
  });
});
