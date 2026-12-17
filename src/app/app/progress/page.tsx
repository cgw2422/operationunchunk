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
import { metricSeries } from "@/lib/tracking/metrics";
import { resolveRange } from "@/lib/public/progress";
import { MetricChart } from "@/components/charts/MetricChart";
import { RangeNav, parseRange } from "@/components/charts/RangeNav";
import { METRIC_KEYS, METRICS, displayNumber, metricUnit, isBp } from "@/shared/metrics";
import { isLocalDate } from "@/shared/dates";

export const metadata = { title: "Progress" };

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const sp = await searchParams;
  const range = parseRange(sp.range, "90");
  const custom = { from: sp.from && isLocalDate(sp.from) ? sp.from : undefined, to: sp.to && isLocalDate(sp.to) ? sp.to : undefined };
  const r = resolveRange(range, ctx.prefs.timezone, custom);
  const units = { weightUnit: ctx.prefs.weightUnit, lengthUnit: ctx.prefs.lengthUnit, volumeUnit: ctx.prefs.volumeUnit };
  const tz = ctx.prefs.timezone;
  const series = await Promise.all(METRIC_KEYS.map(async (k) => ({ k, rows: await metricSeries(u.id, k, r, ctx.prefs.heightCm) })));
  const charts = series.filter((x) => x.rows.length).map(({ k, rows }) => ({
    k, label: METRICS[k].label, unit: metricUnit(k, units) || "BMI",
    points: rows.map((x) => ({ date: x.localDate, time: x.measuredAt && k !== "weight" && k !== "bmi" ? x.measuredAt.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }) : null, value: displayNumber(k, x.value, units), value2: isBp(x.value) ? x.value.diastolic : null })),
  }));
  const startW = ctx.operation?.startWeightGrams ?? null;
  const weightRows = series.find((x) => x.k === "weight")!.rows;
  if (startW != null && weightRows.length) {
    charts.splice(1, 0, { k: "weight", label: "Total lost", unit: weightLabel(ctx.prefs.weightUnit), points: weightRows.map((x) => ({ date: x.localDate, time: null, value: round(fromGrams(startW - (x.value as number), ctx.prefs.weightUnit), 1), value2: null })) });
  }
  const csv = (k: string) => `/api/app/export?${new URLSearchParams({ metric: k, ...(r.from ? { from: r.from } : {}), ...(r.to ? { to: r.to } : {}) })}`;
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
      <section className="space-y-3" aria-labelledby="charts">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="charts" className="font-heading text-xl font-extrabold">Charts</h2>
          <a href={csv("all")} className="btn btn-outline btn-sm" download>Export CSV</a>
        </div>
        <RangeNav range={range} from={custom.from} to={custom.to} />
        <p className="text-xs text-stone-700">Only readings you actually recorded. Days without one are left out, never estimated. Each chart has a table view.</p>
        {charts.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {charts.map((c) => (
              <section key={c.label} className="panel p-3" aria-label={c.label}>
                <div className="flex items-center justify-between"><h3 className="font-heading font-extrabold">{c.label}</h3>{c.label !== "Total lost" && <a href={csv(c.k)} className="text-xs font-semibold text-mission underline" download>CSV</a>}</div>
                <MetricChart data={c.points} unit={c.unit} label={c.k === "bloodPressure" ? "Systolic" : c.label} series2Label={c.k === "bloodPressure" ? "Diastolic" : undefined} height={200} />
              </section>
            ))}
          </div>
        ) : <p className="text-sm text-stone-700">Nothing recorded in this range yet.</p>}
      </section>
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
        <div className="flex items-center justify-between"><h2 className="font-heading text-lg font-extrabold">Milestones</h2><Link href="/app/milestones" className="text-sm font-semibold text-mission underline">Manage</Link></div>
        {milestones.length ? <ul className="mt-2 space-y-1 text-sm">{milestones.map((x) => <li key={x.id} className="flex justify-between border-b border-stone-200 py-1"><span>{x.achievedOn ? "🏆" : "⛰️"} {x.title}</span><span className="text-stone-700">{x.achievedOn ? fromDbDate(x.achievedOn) : x.targetWeightGrams ? `target ${formatWeight(x.targetWeightGrams, wu)}` : "ahead"}</span></li>)}</ul> : <p className="mt-1 text-sm text-stone-700">Set milestones you want to celebrate — first 10 lb, a hike with the kids, a smaller belt notch.</p>}
      </section>
    </div>
  );
}

function D({ l, v, s }: { l: string; v: string; s?: string }) {
  return <div className="border border-stone-200 bg-bone p-2"><dt className="text-xs font-bold uppercase text-stone-700">{l}</dt><dd className="font-display text-2xl">{v}</dd>{s && <dd className="text-xs text-stone-700">{s}</dd>}</div>;
}
