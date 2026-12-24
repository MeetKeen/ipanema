import { DateTime } from "luxon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSlotsWithPlaces } from "@/lib/booking";
import { db } from "@/lib/db";
import { LogoutButton } from "../../logout-button";
import { BookingForm, type SlotDay } from "./booking-form";

export default async function BookingPage({ params, searchParams }: PageProps<"/b/[slug]">) {
  const { slug } = await params;
  const { booked, already } = await searchParams;
  const calendar = await db.calendar.findUnique({
    where: { slug },
    include: { owner: true, workingDays: true },
  });
  if (!calendar) notFound();

  const user = await getCurrentUser();
  const local = (date: Date) => DateTime.fromJSDate(date, { zone: calendar.timezone }).setLocale("ru");
  // Success state: shown only for the visitor's own active booking in this calendar
  const booking =
    user && typeof booked === "string"
      ? await db.booking.findFirst({
          where: { id: booked, userId: user.id, status: "active", slot: { calendarId: calendar.id } },
          include: { slot: true },
        })
      : null;

  const days: SlotDay[] = [];
  if (!booking) {
    for (const { startsAt, free } of await getSlotsWithPlaces(db, calendar)) {
      const start = local(startsAt);
      const date = start.toFormat("cccc, d MMMM");
      if (days.at(-1)?.date !== date) days.push({ date, slots: [] });
      days.at(-1)!.slots.push({ value: startsAt.toISOString(), time: start.toFormat("HH:mm"), free });
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 p-6">
      <h1 className="text-2xl font-semibold">
        {calendar.businessName ?? `${calendar.owner.firstName} ${calendar.owner.lastName}`}
      </h1>
      <p>Часовой пояс: {calendar.timezone}</p>

      {booking ? (
        <>
          <p role="status" className="rounded border border-green-700 p-3 text-green-800">
            {already ? "Вы уже записаны на это время: " : "Вы записаны: "}
            {local(booking.slot.startsAt).toFormat("cccc, d MMMM, HH:mm")}
            {/* The stored name wins over the typed one, so show whose booking it is */}
            <span className="mt-1 block text-sm">
              Запись оформлена на: {user!.firstName} {user!.lastName}, {user!.phone}
            </span>
          </p>
          <Link href={`/b/${slug}`} className="block underline">
            Записаться на другое время
          </Link>
        </>
      ) : days.length === 0 ? (
        <p>Свободного времени для записи пока нет.</p>
      ) : (
        <BookingForm
          slug={slug}
          days={days}
          user={user && { id: user.id, firstName: user.firstName, lastName: user.lastName, phone: user.phone }}
        />
      )}

      {user && (
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/my" className="underline">
            Мои записи
          </Link>
          <LogoutButton returnTo={`/b/${slug}`} label="Записать другого человека" />
        </div>
      )}
    </main>
  );
}
