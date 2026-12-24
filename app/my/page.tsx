import { DateTime } from "luxon";
import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getUserBookings } from "@/lib/booking";
import { db } from "@/lib/db";
import { LogoutButton } from "../logout-button";
import { CancelForm } from "./cancel-form";

export const metadata: Metadata = {
  title: "Мои записи",
};

type Booking = Awaited<ReturnType<typeof getUserBookings>>["upcoming"][number];

export default async function MyPage() {
  const user = await requireUser();
  const { upcoming, history } = await getUserBookings(db, user.id);

  return (
    <main className="mx-auto max-w-xl space-y-6 p-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Мои записи</h1>
        <div className="flex items-center gap-4">
          {user.calendar && (
            <Link href="/admin" className="underline">
              Мой календарь
            </Link>
          )}
          <LogoutButton />
        </div>
      </header>
      <p>
        {user.firstName} {user.lastName}, {user.phone}
      </p>

      {upcoming.length === 0 && history.length === 0 ? (
        <p>У вас пока нет записей. Чтобы записаться, откройте ссылку на календарь, которую вам прислали.</p>
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="font-semibold">Предстоящие</h2>
            {upcoming.length === 0 ? (
              <p>Предстоящих записей нет.</p>
            ) : (
              <ul className="space-y-2">
                {upcoming.map((booking) => (
                  <BookingItem key={booking.id} booking={booking} status="Активна">
                    <CancelForm bookingId={booking.id} />
                  </BookingItem>
                ))}
              </ul>
            )}
          </section>

          {history.length > 0 && (
            <section className="space-y-2 border-t border-gray-300 pt-4 text-gray-600">
              <h2 className="font-semibold">Прошедшие и отменённые</h2>
              <ul className="space-y-2">
                {history.map((booking) => (
                  <BookingItem
                    key={booking.id}
                    booking={booking}
                    status={booking.status === "cancelled" ? "Отменена" : "Прошла"}
                  />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

function BookingItem({
  booking: { slot },
  status,
  children,
}: {
  booking: Booking;
  status: string;
  children?: React.ReactNode;
}) {
  const { calendar } = slot;
  const start = DateTime.fromJSDate(slot.startsAt, { zone: calendar.timezone }).setLocale("ru");

  return (
    <li className="space-y-1 rounded border border-gray-300 p-3">
      <Link href={`/b/${calendar.slug}`} className="font-medium underline">
        {calendar.businessName ?? `${calendar.owner.firstName} ${calendar.owner.lastName}`}
      </Link>
      <p>{start.toFormat("cccc, d MMMM yyyy, HH:mm")}</p>
      <p className="text-sm">Часовой пояс: {calendar.timezone}</p>
      <p className="text-sm">Статус: {status}</p>
      {children}
    </li>
  );
}
