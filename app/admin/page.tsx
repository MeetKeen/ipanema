import { DateTime } from "luxon";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { LogoutButton } from "../logout-button";
import { ScheduleForm } from "./schedule-form";
import { ShareLink } from "./share-link";

export const metadata: Metadata = {
  title: "Мой календарь",
};

export default async function AdminPage() {
  const user = await requireUser();
  const { calendar } = user;
  if (!calendar) redirect("/my");

  const workingDays = await db.workingDay.findMany({ where: { calendarId: calendar.id } });
  const bookings = await db.booking.findMany({
    where: { status: "active", slot: { calendarId: calendar.id, startsAt: { gt: new Date() } } },
    include: { user: true, slot: true },
    orderBy: { slot: { startsAt: "asc" } },
  });
  const formatTime = (date: Date) =>
    DateTime.fromJSDate(date, { zone: calendar.timezone }).setLocale("ru").toFormat("ccc, d MMMM, HH:mm");
  const requestHeaders = await headers();
  // Behind a chain of proxies a forwarded header holds a list, the first entry is the client's
  const header = (name: string) => requestHeaders.get(name)?.split(",")[0].trim();
  const host = header("x-forwarded-host") ?? header("host");
  const protocol = header("x-forwarded-proto") ?? "http";
  const path = `/b/${calendar.slug}`;

  return (
    <main className="mx-auto max-w-xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{calendar.businessName ?? "Мой календарь"}</h1>
        <div className="flex items-center gap-4">
          <Link href="/my" className="underline">
            Мои записи
          </Link>
          <LogoutButton />
        </div>
      </header>
      <p>
        {user.firstName} {user.lastName}, {user.phone}
      </p>

      <section className="space-y-2">
        <h2 className="font-semibold">Ссылка для записи клиентов</h2>
        {workingDays.length === 0 && (
          <p role="alert" className="rounded border border-amber-500 bg-amber-50 p-2 text-sm text-amber-900">
            Расписание ещё не сохранено: клиенты не увидят свободное время. Проверьте дни и часы ниже и
            нажмите «Сохранить».
          </p>
        )}
        <ShareLink url={`${protocol}://${host}${path}`} />
        <Link href={path} className="text-sm underline">
          Открыть страницу записи
        </Link>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Предстоящие записи клиентов</h2>
        {bookings.length === 0 ? (
          <p className="text-sm">Пока никто не записался.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="py-1 pr-3">Время</th>
                <th className="py-1 pr-3">Клиент</th>
                <th className="py-1">Телефон</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map(({ id, slot, user: client }) => (
                <tr key={id} className="border-t border-gray-300">
                  <td className="py-1 pr-3">{formatTime(slot.startsAt)}</td>
                  <td className="py-1 pr-3">
                    {client.firstName} {client.lastName}
                  </td>
                  <td className="py-1">{client.phone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="text-sm">Часовой пояс календаря: {calendar.timezone}</p>
      <ScheduleForm format={calendar.format} capacity={calendar.capacity} workingDays={workingDays} />
    </main>
  );
}
