"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { cancelBooking } from "@/lib/booking";
import { BUSY_MESSAGE, db, isBusyError } from "@/lib/db";
import type { FormState } from "../actions";

export async function cancel(_state: FormState, formData: FormData): Promise<FormState> {
  const bookingId = formData.get("bookingId");
  if (typeof bookingId !== "string") return {};

  try {
    const user = await requireUser();
    const { status } = await cancelBooking(db, { bookingId, userId: user.id });
    if (status === "busy") return { error: BUSY_MESSAGE };
    revalidatePath("/my");
    return status === "cancelled" ? {} : { error: "Эту запись уже нельзя отменить." };
  } catch (error) {
    if (isBusyError(error)) return { error: BUSY_MESSAGE };
    throw error;
  }
}
