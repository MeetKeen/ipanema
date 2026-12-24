"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { BUSY_MESSAGE, db, isBusyError } from "@/lib/db";
import { parseSchedule } from "@/lib/schedule";
import type { FormState } from "../actions";

export type ScheduleState = FormState & { saved?: boolean };

export async function saveSchedule(_state: ScheduleState, formData: FormData): Promise<ScheduleState> {
  // The calendar is chosen by the session only, never by anything sent from the client
  const user = await requireUser();
  if (!user.calendar) redirect("/my");

  const { data, fieldErrors } = parseSchedule(formData);
  if (!data) return { fieldErrors };

  const { format, capacity, days } = data;
  try {
    // A nested write is a single transaction
    await db.calendar.update({
      where: { ownerId: user.id },
      data: { format, capacity, workingDays: { deleteMany: {}, create: days } },
    });
  } catch (error) {
    if (isBusyError(error)) return { error: BUSY_MESSAGE };
    throw error;
  }

  revalidatePath("/admin");
  return { saved: true };
}
