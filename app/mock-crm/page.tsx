import { DateTime } from "luxon";
import type { Metadata } from "next";
import { crmEventSchema } from "@/lib/crm-event";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Имитация внешней системы",
};

const LIMIT = 50;

export default async function MockCrmPage() {
  const rows = await db.mockCrmEvent.findMany({ orderBy: { receivedAt: "desc" }, take: LIMIT });
  const events = rows.flatMap((row) => {
    const parsed = crmEventSchema.safeParse(row.payload);
    return parsed.success ? [{ id: row.id, ...parsed.data }] : [];
  });

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Имитация внешней системы</h1>
      <p className="text-sm">
        Это демонстрационная заглушка: имена и телефоны клиентов видны здесь без входа. Показаны последние{" "}
        {LIMIT} полученных событий.
      </p>
      {events.length === 0 ? (
        <p>Событий пока нет.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-400">
                <th className="py-2 pr-4">Событие</th>
                <th className="py-2 pr-4">Время</th>
                <th className="py-2 pr-4">Клиент</th>
                <th className="py-2">Календарь</th>
              </tr>
            </thead>
            <tbody>
              {events.map(({ id, event, startsAt, timezone, client, calendar }) => (
                <tr key={id} className="border-b border-gray-200 align-top">
                  <td className="py-2 pr-4">{event}</td>
                  <td className="py-2 pr-4">
                    {DateTime.fromISO(startsAt, { zone: timezone }).setLocale("ru").toFormat("d MMMM yyyy, HH:mm")}
                    <div className="text-gray-600">{timezone}</div>
                  </td>
                  <td className="py-2 pr-4">
                    {client.firstName} {client.lastName}
                    <div className="text-gray-600">{client.phone}</div>
                  </td>
                  <td className="py-2">{calendar.businessName ?? calendar.slug}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
