import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { addDays, dbDate, eachDay, fromDbDate, isLocalDate } from "@/shared/dates";
import { formatVolume, fromMl } from "@/shared/units";
import { WaterButtons } from "@/components/app/WaterButtons";
import { SimpleBarChart } from "@/components/charts/WeightChart";
import { EntryList } from "@/components/app/EntryList";
import { summarize } from "@/lib/tracking/format";
import { ProgressBar } from "@/components/ui";
import { DateNav } from "@/components/app/DateNav";

export const metadata = { title: "Water" };

export default async function WaterPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const sp = await searchParams;
  const date = sp.date && isLocalDate(sp.date) && sp.date <= ctx.today ? sp.date : ctx.today;
  const vu = ctx.prefs.volumeUnit;
  const todays = await db.waterEntry.findMany({ where: { userId: u.id, localDate: dbDate(date) }, orderBy: { occurredAt: "desc" } });
  const total = todays.reduce((a, w) => a + w.amountMl, 0);
  const goal = ctx.operation?.goalWaterMl ?? null;
  const from = addDays(ctx.today, -29);
  const grouped = await db.waterEntry.groupBy({ by: ["localDate"], where: { userId: u.id, localDate: { gte: dbDate(from) } }, _sum: { amountMl: true } });
  const map = new Map(grouped.map((g) => [fromDbDate(g.localDate), g._sum.amountMl ?? 0]));
  const series = eachDay(from, ctx.today).map((d) => ({ date: d, value: map.has(d) ? Math.round(fromMl(map.get(d)!, vu)) : null }));
  const logged = series.filter((s) => s.value != null);
  const avg7 = logged.slice(-7).reduce((a, s) => a + (s.value ?? 0), 0) / Math.max(1, Math.min(7, logged.slice(-7).length));
  return (
    <div className="space-y-5">
      <h1 className="font-display text-5xl">Water</h1>
      <DateNav date={date} today={ctx.today} base="/app/water" />
      <section className="panel p-4">
        <p className="font-display text-4xl">{formatVolume(total, vu)}{goal && <span className="text-xl text-stone-700"> / {formatVolume(goal, vu)}</span>}</p>
        {goal && <ProgressBar value={total / goal} label="Water toward daily goal" tone="mission" className="mt-2" />}
        <div className="mt-4"><WaterButtons presetsMl={ctx.prefs.waterPresetsMl} unit={vu} date={date} /></div>
        <p className="mt-2 text-xs text-stone-700">Change the quick-add sizes in <a href="/app/settings#prefs" className="underline">Settings</a>.{ctx.operation ? <> {goal ? "Change" : "Set"} an optional daily goal in <a href={`/app/operations/${ctx.operation.id}`} className="underline">your operation</a>.</> : null}</p>
      </section>
      <section className="panel p-4">
        <h2 className="font-heading text-lg font-extrabold">Last 30 days</h2>
        <p className="text-sm text-stone-700">7-day average: {logged.length ? `${Math.round(avg7)} ${vu === "OZ" ? "oz" : "ml"}` : "—"}</p>
        <div className="mt-3"><SimpleBarChart data={series} unit={vu === "OZ" ? "oz" : "ml"} label="Water" color="#556B2F" goal={goal ? Math.round(fromMl(goal, vu)) : null} /></div>
      </section>
      {todays.length > 0 && <EntryList kind="water" items={todays.map((r) => ({ id: r.id, ...summarize("water", r as never, ctx.prefs) }))} returnTo={`/app/water?date=${date}`} />}
    </div>
  );
}
