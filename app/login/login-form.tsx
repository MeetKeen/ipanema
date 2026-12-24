"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login } from "../actions";
import { FormField } from "../form-field";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, {});

  return (
    <form action={formAction} className="space-y-4">
      <FormField state={state} name="phone" label="Телефон" type="tel" autoComplete="tel" required />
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
          {state.suggest === "register" && (
            <Link href="/" className="underline">
              Зарегистрироваться
            </Link>
          )}
        </p>
      )}
      <button disabled={pending} className="rounded bg-black px-4 py-2 text-white disabled:opacity-50">
        Войти
      </button>
    </form>
  );
}
