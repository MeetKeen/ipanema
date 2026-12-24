"use client";

import Link from "next/link";
import { useActionState } from "react";
import { register } from "./actions";
import { FormField } from "./form-field";

export function RegisterForm() {
  const [state, formAction, pending] = useActionState(register, {});

  function submit(formData: FormData) {
    formData.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
    formAction(formData);
  }

  return (
    <form action={submit} className="space-y-4">
      <FormField state={state} name="firstName" label="Имя" autoComplete="given-name" required />
      <FormField state={state} name="lastName" label="Фамилия" autoComplete="family-name" required />
      <FormField state={state} name="phone" label="Телефон" type="tel" autoComplete="tel" required />
      <FormField
        state={state}
        name="businessName"
        label="Название бизнеса (необязательно)"
        autoComplete="organization"
      />
      <FormField
        state={state}
        name="code"
        label="Код подтверждения (для теста 0000)"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
      />
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}{" "}
          {state.suggest === "login" && (
            <Link href="/login" className="underline">
              Войти
            </Link>
          )}
        </p>
      )}
      <button disabled={pending} className="rounded bg-black px-4 py-2 text-white disabled:opacity-50">
        Зарегистрироваться
      </button>
    </form>
  );
}
