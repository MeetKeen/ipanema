"use client";

import { startTransition, useActionState, useState } from "react";
import {
  DEFAULT_END_HOUR,
  DEFAULT_GROUP_CAPACITY,
  DEFAULT_START_HOUR,
  DEFAULT_WEEKDAYS,
  MAX_CAPACITY,
  WEEKDAYS,
} from "@/lib/schedule";
import { FormField } from "../form-field";
import { saveSchedule } from "./actions";

type Props = {
  format: "individual" | "group";
  capacity: number;
  workingDays: { weekday: number; startHour: number; endHour: number }[];
};

export function ScheduleForm({ format, capacity, workingDays }: Props) {
  const [state, formAction, pending] = useActionState(saveSchedule, {});
  // Hides the "saved" note as soon as the form is edited again
  const [edited, setEdited] = useState(false);

  // Submitting by hand skips React's automatic form reset, so entered values stay in place
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setEdited(false);
    startTransition(() => formAction(formData));
  }

  return (
    <form action={formAction} onSubmit={submit} onChange={() => setEdited(true)} noValidate className="space-y-6">
      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold">Рабочие дни и часы</legend>
        {WEEKDAYS.map(({ weekday, label }) => {
          const saved = workingDays.find((day) => day.weekday === weekday);
          const checked = workingDays.length > 0 ? Boolean(saved) : DEFAULT_WEEKDAYS.includes(weekday);
          const error = state.fieldErrors?.[`day${weekday}`]?.[0];
          return (
            <div key={weekday}>
              <div className="flex items-center gap-2">
                <label className="flex w-36 items-center gap-2">
                  <input type="checkbox" name={`day${weekday}`} defaultChecked={checked} />
                  {label}
                </label>
                <HourSelect
                  name={`start${weekday}`}
                  label={`${label}: начало`}
                  from={0}
                  to={23}
                  defaultValue={saved?.startHour ?? DEFAULT_START_HOUR}
                />
                <span>–</span>
                <HourSelect
                  name={`end${weekday}`}
                  label={`${label}: окончание`}
                  from={1}
                  to={24}
                  defaultValue={saved?.endHour ?? DEFAULT_END_HOUR}
                />
              </div>
              {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
            </div>
          );
        })}
        {state.fieldErrors?.days && <p className="text-sm text-red-600">{state.fieldErrors.days[0]}</p>}
      </fieldset>

      <fieldset className="group space-y-2">
        <legend className="mb-2 font-semibold">Формат записи</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="format" value="individual" defaultChecked={format === "individual"} />
          Индивидуально (один человек на слот)
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="format" value="group" defaultChecked={format === "group"} />
          Группа
        </label>
        {state.fieldErrors?.format && <p className="text-sm text-red-600">{state.fieldErrors.format[0]}</p>}
        <div className="hidden group-has-[input[value=group]:checked]:block">
          <FormField
            state={state}
            name="capacity"
            label="Мест в группе"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_CAPACITY}
            defaultValue={format === "group" ? capacity : DEFAULT_GROUP_CAPACITY}
          />
        </div>
      </fieldset>

      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state.fieldErrors && (
        <p role="alert" className="text-sm text-red-600">
          Расписание не сохранено, проверьте отмеченные поля.
        </p>
      )}
      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded bg-black px-4 py-2 text-white disabled:opacity-50">
          Сохранить
        </button>
        <span role="status" className="text-sm text-green-700">
          {state.saved && !edited && !pending && "Расписание сохранено"}
        </span>
      </div>
    </form>
  );
}

function HourSelect({
  name,
  label,
  from,
  to,
  defaultValue,
}: {
  name: string;
  label: string;
  from: number;
  to: number;
  defaultValue: number;
}) {
  return (
    <select name={name} aria-label={label} defaultValue={defaultValue} className="rounded border border-gray-400 px-2 py-1">
      {Array.from({ length: to - from + 1 }, (_, index) => from + index).map((hour) => (
        <option key={hour} value={hour}>
          {String(hour).padStart(2, "0")}:00
        </option>
      ))}
    </select>
  );
}
