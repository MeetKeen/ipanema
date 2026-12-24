"use client";

import { useActionState } from "react";
import { FormField } from "../../form-field";
import { book } from "./actions";

export type SlotDay = {
  date: string;
  slots: { value: string; time: string; free: number }[];
};

type Props = {
  slug: string;
  days: SlotDay[];
  // null for a visitor who has to enter contacts and the confirmation code
  user: { id: string; firstName: string; lastName: string; phone: string } | null;
};

export function BookingForm({ slug, days, user }: Props) {
  const [state, formAction, pending] = useActionState(book, {});

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="slug" value={slug} />
      {days.map((day) => (
        <fieldset key={day.date}>
          <legend className="mb-2 font-medium">{day.date}</legend>
          <div className="flex flex-wrap gap-2">
            {day.slots.map((slot) => (
              <label
                key={slot.value}
                className="rounded border border-gray-400 px-3 py-2 has-checked:border-black has-checked:bg-gray-200 has-disabled:opacity-50"
              >
                <input
                  type="radio"
                  name="startsAt"
                  value={slot.value}
                  required
                  disabled={slot.free === 0}
                  defaultChecked={slot.free > 0 && state.values?.startsAt === slot.value}
                  className="mr-2"
                />
                {slot.time}
                <span className="ml-2 text-sm">{slot.free > 0 ? `мест: ${slot.free}` : "мест нет"}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      {user ? (
        <>
          <input type="hidden" name="sessionUser" value={user.id} />
          <p>
            Вы записываетесь как {user.firstName} {user.lastName}, {user.phone}
          </p>
        </>
      ) : (
        <>
          <FormField state={state} name="firstName" label="Имя" autoComplete="given-name" required />
          <FormField state={state} name="lastName" label="Фамилия" autoComplete="family-name" required />
          <FormField state={state} name="phone" label="Телефон" type="tel" autoComplete="tel" required />
          <FormField
            state={state}
            name="code"
            label="Код подтверждения (для теста 0000)"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
          />
        </>
      )}

      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <button disabled={pending} className="rounded bg-black px-4 py-2 text-white disabled:opacity-50">
        Записаться
      </button>
    </form>
  );
}
