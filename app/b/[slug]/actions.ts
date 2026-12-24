"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { createSession, getCurrentUser } from "@/lib/auth";
import { createBooking, type BookingClient, type BookingResult } from "@/lib/booking";
import { verifyCode } from "@/lib/code";
import { BUSY_MESSAGE, db, isBusyError } from "@/lib/db";
import { nameSchema, phoneSchema } from "@/lib/validation";
import { deliverWebhook } from "@/lib/webhook";
import type { FormState } from "../../actions";

const contactSchema = z.object({
  firstName: nameSchema("Введите имя"),
  lastName: nameSchema("Введите фамилию"),
  phone: phoneSchema,
  code: z.string(),
});

const ERRORS = {
  full: "На это время мест больше нет, выберите другое.",
  invalid_time: "Это время недоступно для записи, выберите другое.",
  busy: BUSY_MESSAGE,
  not_found: "Календарь не найден.",
} satisfies Record<Exclude<BookingResult["status"], "booked" | "already_booked">, string>;

export async function book(_state: FormState, formData: FormData): Promise<FormState> {
  const read = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  // A hidden field rather than a bound argument: with a bound one, a submission without
  // JavaScript that ends in an error never gets a response
  const slug = read("slug");
  const values = Object.fromEntries(
    ["startsAt", ...Object.keys(contactSchema.shape)].map((name) => [name, read(name)]),
  );
  // Set when the form was rendered for a logged-in visitor. It never identifies the client,
  // it only detects that the session has changed since then (e.g. in another tab)
  const sessionUser = read("sessionUser");

  const startsAt = new Date(values.startsAt);
  if (Number.isNaN(startsAt.getTime())) return { values, error: "Выберите время." };

  let client: BookingClient;
  let result: BookingResult;
  try {
    if (sessionUser) {
      const user = await getCurrentUser();
      if (user?.id !== sessionUser) {
        revalidatePath(`/b/${slug}`);
        return { values, error: "Вход изменился. Проверьте данные и отправьте форму ещё раз." };
      }
      client = { userId: user.id };
    } else {
      const parsed = contactSchema.safeParse(values);
      if (!parsed.success) return { values, fieldErrors: z.flattenError(parsed.error).fieldErrors };
      const { code, ...contact } = parsed.data;
      if (!(await verifyCode(contact.phone, code))) {
        return { values, fieldErrors: { code: ["Неверный код подтверждения"] } };
      }
      client = contact;
    }
    result = await createBooking(db, { slug, startsAt, client });
  } catch (error) {
    if (isBusyError(error)) return { values, error: BUSY_MESSAGE };
    throw error;
  }

  if (result.status !== "booked" && result.status !== "already_booked") {
    // Refresh the free places shown next to the form
    revalidatePath(`/b/${slug}`);
    return { values, error: ERRORS[result.status] };
  }

  // Sent after the response. Registered before anything below can throw or redirect
  if (result.status === "booked") {
    const { deliveryId } = result;
    after(() => deliverWebhook(db, deliveryId));
  }

  // Only after the booking is committed
  if (!sessionUser) await createSession(result.userId);
  const already = result.status === "already_booked" ? "&already=1" : "";
  redirect(`/b/${slug}?booked=${result.bookingId}${already}`);
}
