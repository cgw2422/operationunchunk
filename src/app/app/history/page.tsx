import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { gatherDay } from "@/lib/tracking/day";
import { db } from "@/lib/db";
import { addDays, dbDate, eachDay, endOfMonth, formatLongDate, isLocalDate, startOfMonth, operationDay, fromDbDate } from "@/shared/dates";
import { DayDetail } from "@/components/app/DayDetail";
import { cx } from "@/components/ui";

export const metadata = { title: "History" };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ date?: string; month?: string }> }) {
  const u = await requireTrackerPage("/app/history");
  const ctx = await getTrackerContext(u.id);
  const sp = await searchParams;
  const selected = sp.date && isLocalDate(sp.date) && sp.date <= ctx.today ? sp.date : null;
  const anchor = selected ?? (sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? `${sp.month}-01` : ctx.today);
  const from = startOfMonth(anchor), to = endOfMonth(anchor);
  // Days with any entries this month (owner-scoped).
  const rows = await db.$queryRaw<{ d: Date }[]>`
    SELECT DISTINCT "localDate" AS d FROM (
      SELECT "localDate" FROM "WeightEntry" WHERE "userId" = ${u.id} AND "localDate" BETWEEN ${dbDate(from)} AND ${dbDate(to)}
      UNION SELECT "localDate" FROM "FoodEntry" WHERE "userId" = ${u.id} AND "localDate" BETWEEN ${dbDate(from)} AND ${dbDate(to)}
      UNION SELECT "localDate" FROM "WaterEntry" WHERE "userId" = ${u.id} AND "localDate" BETWEEN ${dbDate(from)} AND ${dbDate(to)}
      UNION SELECT "localDate" FROM "ActivityEntry" WHERE "userId" = ${u.id} AND "localDate" BETWEEN ${dbDate(from)} AND ${dbDate(to)}
      UNION SELECT "localDate" FROM "Workout" WHERE "userId" = ${u.id} AND "localDate" BETWEEN ${dbDate(from)} AND ${dbDate(to)}
      UNION SELECT "localDate" FROM "JournalEntry" WHERE "userId" = ${u.id} AND "localDate" BETWEEN ${dbDate(from)} AND ${dbDate(to)}
      UNION SELECT "localDate" FROM "Moment" WHERE "userId" = ${u.id} AND "localDate" BETWEEN ${dbDate(from)} AND ${dbDate(to)}
    ) t`;
  const withData = new Set(rows.map((r) => fromDbDate(r.d)));
  const summaries = await db.dailySummary.findMany({ where: { userId: u.id, localDate: { gte: dbDate(from), lte: dbDate(to) } }, select: { localDate: true, status: true, articleId: true } });
  const status = new Map(summaries.map((s) => [fromDbDate(s.localDate), s]));
  const days = eachDay(from, to);
  const lead = (new Date(`${from}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday-first
  const prevMonth = addDays(from, -1).slice(0, 7), nextMonth = addDays(to, 1).slice(0, 7);
  const day = selected ? await gatherDay(u.id, selected) : null;
  const startLocal = ctx.operation ? fromDbDate(ctx.operation.startDate) : null;
  return (
    <div className="space-y-5">
      <h1 className="font-display text-5xl">History</h1>
      <section className="panel p-4" aria-labelledby="cal-h">
        <div className="mb-2 flex items-center justify-between">
          <Link href={`?month=${prevMonth}`} className="btn btn-ghost btn-sm" aria-label="Previous month">←</Link>
          <h2 id="cal-h" className="font-heading text-lg font-extrabold">{new Date(`${from}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
          {nextMonth <= ctx.today.slice(0, 7) ? <Link href={`?month=${nextMonth}`} className="btn btn-ghost btn-sm" aria-label="Next month">→</Link> : <span className="w-10" />}
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold uppercase text-stone-700" aria-hidden>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}</div>
        <ol className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: lead }).map((_, i) => <li key={`x${i}`} aria-hidden />)}
          {days.map((d) => {
            const st = status.get(d);
            const future = d > ctx.today;
            const label = `${formatLongDate(d)}${withData.has(d) ? ", has entries" : ""}${st?.status === "COMPLETED" ? ", mission completed" : ""}`;
            return (
              <li key={d}>
                {future ? <span className="block aspect-square p-1 text-stone-400">{Number(d.slice(8))}</span> : (
                  <Link href={`?date=${d}`} aria-label={label} aria-current={d === selected ? "date" : undefined}
                    className={cx("flex aspect-square flex-col items-center justify-center border text-sm font-semibold", d === selected ? "border-charcoal bg-charcoal text-bone" : "border-stone-200 bg-white hover:border-charcoal", d === ctx.today && d !== selected && "ring-2 ring-signal")}>
                    {Number(d.slice(8))}
                    <span className="flex gap-0.5" aria-hidden>{withData.has(d) && <span className="h-1.5 w-1.5 rounded-full bg-mission" />}{st?.status === "COMPLETED" && <span className="h-1.5 w-1.5 rounded-full bg-signal" />}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
        <p className="mt-2 flex gap-4 text-xs text-stone-700"><span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-mission" />Has entries</span><span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-signal" />Mission completed</span></p>
      </section>
      {day && selected && (
        <section className="panel p-4" aria-labelledby="day-h">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              {startLocal && selected >= startLocal && <p className="eyebrow text-mission">Day {operationDay(startLocal, selected)}</p>}
              <h2 id="day-h" className="font-heading text-xl font-extrabold">{formatLongDate(selected)}</h2>
            </div>
            <Link href={`/app/mission?date=${selected}`} className="btn btn-outline btn-sm">{status.get(selected)?.status === "COMPLETED" ? "Mission review / publishing" : "Complete this day's mission"}</Link>
          </div>
          <DayDetail day={day} prefs={ctx.prefs} />
        </section>
      )}
    </div>
  );
}
