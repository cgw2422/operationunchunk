import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { weightHistory, latestWeight } from "@/lib/tracking/day";
import { listEntries } from "@/lib/tracking/entries";
import { summarize } from "@/lib/tracking/format";
import { rollingAverage, progressSummary, averageBy } from "@/shared/calculations";
import { fromGrams, round, weightLabel, formatWeight } from "@/shared/units";
import { addDays, eachDay, startOfWeek } from "@/shared/dates";
import { WeightChart } from "@/components/charts/WeightChart";
import { QuickWeight } from "@/components/app/QuickWeight";
import { EntryList } from "@/components/app/EntryList";
import { StatTile } from "@/components/ui";

export const metadata = { title: "Weight" };
const RANGES: Record<string, number | null> = { "30": 30, "90": 90, "365": 365, all: null };

export default async function WeightPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const wu = ctx.prefs.weightUnit;
  const { range = "90" } = await searchParams;
  const days = RANGES[range] ?? null;
  const from = days ? addDays(ctx.today, -(days - 1)) : undefined;
  const hist = await weightHistory(u.id, from, ctx.today);
  const avg = rollingAverage(hist);
  const byDate = new Map(hist.map((p, i) => [p.date, { w: p.grams, a: avg[i].grams }]));
  const span = hist.length ? eachDay(from ?? hist[0].date, ctx.today) : [];
  const chart = span.map((d) => ({ date: d, weight: byDate.has(d) ? round(fromGrams(byDate.get(d)!.w, wu), 1) : null, avg: byDate.has(d) ? round(fromGrams(byDate.get(d)!.a, wu), 1) : null }));
  const lw = await latestWeight(u.id);
  const op = ctx.operation;
  const sum = progressSummary(op?.startWeightGrams ?? null, lw?.weightGrams ?? null, op?.goalWeightGrams ?? null);
  // Weekly & monthly averages
  const weekly = new Map<string, number[]>(), monthly = new Map<string, number[]>();
  for (const p of hist) {
    weekly.set(startOfWeek(p.date), [...(weekly.get(startOfWeek(p.date)) ?? []), p.grams]);
    monthly.set(p.date.slice(0, 7), [...(monthly.get(p.date.slice(0, 7)) ?? []), p.grams]);
  }
  const avgOf = (a: number[]) => averageBy(a, (x) => x)!;
  const entries = await listEntries(u.id, "weight", { take: 30 });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-5xl">Weight</h1>
        <Link href="/app/log/weight" className="btn btn-primary">+ Detailed entry</Link>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile label="Start" value={formatWeight(op?.startWeightGrams, wu)} />
        <StatTile label="Current" value={formatWeight(lw?.weightGrams, wu)} />
        <StatTile accent label="Total change" value={sum.changeGrams == null ? "—" : `${sum.changeGrams > 0 ? "+" : ""}${round(fromGrams(sum.changeGrams, wu), 1)} ${weightLabel(wu)}`} sub={sum.percentChange != null ? `${round(sum.percentChange, 1)}%` : undefined} />
        <StatTile label="To goal" value={sum.remainingGrams == null ? "—" : formatWeight(sum.remainingGrams, wu)} sub={sum.goalProgress != null ? `${Math.round(sum.goalProgress * 100)}% of the way` : undefined} />
      </div>
      <div className="panel p-4"><QuickWeight unit={weightLabel(wu)} today={ctx.today} hasToday={false} /></div>
      <section className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-extrabold">History</h2>
          <nav aria-label="Range" className="flex gap-1">
            {Object.keys(RANGES).map((r) => <Link key={r} href={`?range=${r}`} aria-current={r === range ? "true" : undefined} className="btn btn-sm btn-outline aria-[current=true]:bg-charcoal aria-[current=true]:text-bone">{r === "all" ? "All" : r === "365" ? "1y" : `${r}d`}</Link>)}
          </nav>
        </div>
        <div className="mt-3"><WeightChart data={chart} unit={weightLabel(wu)} goal={op?.goalWeightGrams ? round(fromGrams(op.goalWeightGrams, wu), 1) : null} /></div>
        <p className="mt-2 text-xs text-stone-700">Daily weight = your first weigh-in of the day. Normal day-to-day fluctuation is expected; the average line shows the trend. A missed weigh-in is just a missed weigh-in.</p>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="panel p-4">
          <h2 className="font-heading text-lg font-extrabold">Weekly averages</h2>
          <ul className="mt-2 text-sm">{[...weekly.entries()].reverse().slice(0, 12).map(([w, a]) => <li key={w} className="flex justify-between border-b border-stone-200 py-1"><span>Week of {w}</span><span className="font-semibold">{formatWeight(avgOf(a), wu)} <span className="text-xs text-stone-700">({a.length} weigh-in{a.length > 1 ? "s" : ""})</span></span></li>)}</ul>
        </section>
        <section className="panel p-4">
          <h2 className="font-heading text-lg font-extrabold">Monthly averages</h2>
          <ul className="mt-2 text-sm">{[...monthly.entries()].reverse().map(([m, a]) => <li key={m} className="flex justify-between border-b border-stone-200 py-1"><span>{m}</span><span className="font-semibold">{formatWeight(avgOf(a), wu)}</span></li>)}</ul>
        </section>
      </div>
      <section>
        <h2 className="font-heading text-lg font-extrabold">Recent weigh-ins</h2>
        <div className="mt-2"><EntryList kind="weight" items={entries.map((r) => ({ id: String(r.id), ...summarize("weight", r, ctx.prefs) }))} returnTo="/app/weight" /></div>
      </section>
    </div>
  );
}
