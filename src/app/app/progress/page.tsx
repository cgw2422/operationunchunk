import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { weightHistory, latestWeight } from "@/lib/tracking/day";
import { buildReport } from "@/lib/tracking/reports";
import { rollingAverage, progressSummary } from "@/shared/calculations";
import { addDays, eachDay, fromDbDate, daysBetween } from "@/shared/dates";
import { fromGrams, round, weightLabel, formatWeight, formatVolume, formatMinutes } from "@/shared/units";
import { WeightChart } from "@/components/charts/WeightChart";
import { ProgressBar, StatTile } from "@/components/ui";
import { db } from "@/lib/db";

export const metadata = { title: "Progress" };

export default async function ProgressPage() {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const op = ctx.operation;
  const wu = ctx.prefs.weightUnit;
  const start = op ? fromDbDate(op.startDate) : addDays(ctx.today, -89);
  const hist = await weightHistory(u.id, start, ctx.today);
  const avg = rollingAverage(hist);
  const m = new Map(hist.map((p, i) => [p.date, [p.grams, avg[i].grams]]));
  const chart = hist.length ? eachDay(hist[0].date, ctx.today).map((d) => ({ date: d, weight: m.has(d) ? round(fromGrams(m.get(d)![0], wu), 1) : null, avg: m.has(d) ? round(fromGrams(m.get(d)![1], wu), 1) : null })) : [];
  const lw = await latestWeight(u.id);
  const sum = progressSummary(op?.startWeightGrams ?? null, lw?.weightGrams ?? null, op?.goalWeightGrams ?? null);
  const last30 = await buildReport(u.id, addDays(ctx.today, -29), ctx.today);
  const milestones = await db.milestone.findMany({ where: { userId: u.id }, orderBy: [{ achievedOn: { sort: "asc", nulls: "last" } }] });
  const moments = await db.moment.count({ where: { userId: u.id } });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="font-display text-5xl">Progress</h1><Link href="/app/reports" className="btn btn-outline btn-sm">Reports</Link></div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile label="Days in" value={op ? Math.max(0, daysBetween(start, ctx.today) + 1) : "—"} />
        <StatTile accent label="Total change" value={sum.changeGrams == null ? "—" : `${sum.changeGrams > 0 ? "+" : ""}${round(fromGrams(sum.changeGrams, wu), 1)} ${weightLabel(wu)}`} />
        <StatTile label="Current" value={formatWeight(lw?.weightGrams, wu)} />
        <StatTile label="Goal" value={formatWeight(op?.goalWeightGrams, wu)} />
      </div>
      {sum.goalProgress != null && <ProgressBar value={sum.goalProgress} label="Progress toward goal weight" />}
      <section className="panel p-4"><h2 className="font-heading text-lg font-extrabold">Since the start</h2><div className="mt-3"><WeightChart data={chart} unit={weightLabel(wu)} goal={op?.goalWeightGrams ? round(fromGrams(op.goalWeightGrams, wu), 1) : null} /></div></section>
      <section className="panel p-4">
        <h2 className="font-heading text-lg font-extrabold">Last 30 days</h2>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <D l="Avg calories" v={last30.nutrition.avgCalories ? Math.round(last30.nutrition.avgCalories).toLocaleString() : "—"} s={`${last30.nutrition.daysLogged} days logged`} />
          <D l="Avg protein" v={last30.nutrition.avgProtein ? `${Math.round(last30.nutrition.avgProtein)} g` : "—"} />
          <D l="Avg water" v={last30.water.avgMl ? formatVolume(Math.round(last30.water.avgMl), ctx.prefs.volumeUnit) : "—"} />
          <D l="Avg steps" v={last30.activity.avgSteps ? Math.round(last30.activity.avgSteps).toLocaleString() : "—"} />
          <D l="Workouts" v={String(last30.exercise.workouts)} s={formatMinutes(last30.exercise.minutes)} />
          <D l="Avg sleep" v={last30.sleep.avgMinutes ? formatMinutes(last30.sleep.avgMinutes) : "—"} />
          <D l="Habit check-offs" v={String(last30.habits.completions)} />
          <D l="Family moments & wins" v={String(last30.moments.length)} s={`${moments} all-time`} />
        </dl>
      </section>
      <section className="panel p-4">
        <div className="flex items-center justify-between"><h2 className="font-heading text-lg font-extrabold">Milestones</h2><Link href="/app/log/milestone?returnTo=/app/progress" className="text-sm font-semibold text-mission underline">+ Add</Link></div>
        {milestones.length ? <ul className="mt-2 space-y-1 text-sm">{milestones.map((x) => <li key={x.id} className="flex justify-between border-b border-stone-200 py-1"><span>{x.achievedOn ? "🏆" : "⛰️"} {x.title}</span><span className="text-stone-700">{x.achievedOn ? fromDbDate(x.achievedOn) : x.targetWeightGrams ? `target ${formatWeight(x.targetWeightGrams, wu)}` : "ahead"}</span></li>)}</ul> : <p className="mt-1 text-sm text-stone-700">Set milestones you want to celebrate — first 10 lb, a hike with the kids, a smaller belt notch.</p>}
      </section>
    </div>
  );
}

function D({ l, v, s }: { l: string; v: string; s?: string }) {
  return <div className="border border-stone-200 bg-bone p-2"><dt className="text-xs font-bold uppercase text-stone-700">{l}</dt><dd className="font-display text-2xl">{v}</dd>{s && <dd className="text-xs text-stone-700">{s}</dd>}</div>;
}
