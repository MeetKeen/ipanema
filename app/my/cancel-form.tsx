"use client";

import { useActionState } from "react";
import { cancel } from "./actions";

export function CancelForm({ bookingId }: { bookingId: string }) {
  const [state, formAction, pending] = useActionState(cancel, {});

  return (
    <form action={formAction} className="text-sm">
      {/* A hidden field rather than a bound argument, see app/b/[slug]/actions.ts */}
      <input type="hidden" name="bookingId" value={bookingId} />
      {/* A two-step confirmation that works without JavaScript */}
      <details>
        <summary className="cursor-pointer underline">Отменить запись</summary>
        <button disabled={pending} className="mt-2 rounded bg-black px-4 py-2 text-white disabled:opacity-50">
          Подтвердить отмену
        </button>
      </details>
      {state.error && (
        <p role="alert" className="mt-1 text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
