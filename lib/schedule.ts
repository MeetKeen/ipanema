import { z } from "zod";

/**
 * Weekday numbering of WorkingDay.weekday: ISO 8601, 1 = Monday ... 7 = Sunday.
 * It is the same as luxon's DateTime.weekday, so no conversion is needed
 * (unlike Date.getDay(), where Sunday is 0).
 */
export const WEEKDAYS = [
  { weekday: 1, label: "Понедельник" },
  { weekday: 2, label: "Вторник" },
  { weekday: 3, label: "Среда" },
  { weekday: 4, label: "Четверг" },
  { weekday: 5, label: "Пятница" },
  { weekday: 6, label: "Суббота" },
  { weekday: 7, label: "Воскресенье" },
] as const;

export const MAX_CAPACITY = 100;

// Preselected values for a calendar that has nothing saved yet
export const DEFAULT_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5];
export const DEFAULT_START_HOUR = 9;
export const DEFAULT_END_HOUR = 18;
export const DEFAULT_GROUP_CAPACITY = 5;

const CAPACITY_MESSAGE = `Введите целое число от 1 до ${MAX_CAPACITY}`;

// Strings only: z.coerce would silently turn a missing or empty value into 0
const hourSchema = (min: number, max: number) =>
  z
    .string("Неверный час")
    .regex(/^\d{1,2}$/, "Неверный час")
    .transform(Number)
    .pipe(z.number().min(min, "Неверный час").max(max, "Неверный час"));

const workingDaySchema = z
  .object({
    weekday: z.number().int().min(1).max(7),
    startHour: hourSchema(0, 23),
    endHour: hourSchema(1, 24),
  })
  .refine((day) => day.endHour > day.startHour, {
    path: ["endHour"],
    message: "Окончание должно быть позже начала",
  });

const daysSchema = z.array(workingDaySchema).min(1, "Выберите хотя бы один рабочий день");

const scheduleSchema = z.discriminatedUnion(
  "format",
  [
    // Individual format always means one place, whatever the hidden capacity field holds
    z.object({ format: z.literal("individual"), days: daysSchema }).transform((value) => ({
      ...value,
      capacity: 1,
    })),
    z.object({
      format: z.literal("group"),
      capacity: z.coerce
        .number(CAPACITY_MESSAGE)
        .int(CAPACITY_MESSAGE)
        .min(1, CAPACITY_MESSAGE)
        .max(MAX_CAPACITY, CAPACITY_MESSAGE),
      days: daysSchema,
    }),
  ],
  { error: "Выберите формат записи" },
);

/**
 * Parses the schedule form: checkbox `day{n}` with selects `start{n}` and `end{n}`
 * per weekday, plus `format` and `capacity`. Unchecked days are ignored.
 * Errors are keyed by `format`, `capacity`, `days` or `day{n}`.
 */
export function parseSchedule(formData: FormData) {
  const days = WEEKDAYS.filter(({ weekday }) => formData.has(`day${weekday}`)).map(({ weekday }) => ({
    weekday,
    startHour: formData.get(`start${weekday}`),
    endHour: formData.get(`end${weekday}`),
  }));
  const parsed = scheduleSchema.safeParse({
    format: formData.get("format"),
    capacity: formData.get("capacity"),
    days,
  });
  if (parsed.success) return { data: parsed.data };

  const fieldErrors: Record<string, string[]> = {};
  for (const { path, message } of parsed.error.issues) {
    const [field, index] = path;
    const key = typeof index === "number" ? `day${days[index].weekday}` : String(field);
    (fieldErrors[key] ??= []).push(message);
  }
  return { fieldErrors };
}
