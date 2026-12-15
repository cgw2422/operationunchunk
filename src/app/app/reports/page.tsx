import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { buildReport, periodRange } from "@/lib/tracking/reports";
import { addDays, formatShortDate, isLocalDate } from "@/shared/dates";
import { formatWeight, formatVolume, formatMinutes, fromGrams, round, formatLength } from "@/shared/units";
import { MEASUREMENT_LABELS } from "@/shared/tracking";
import { db } from "@/lib/db";
import { saveReportAction } from "./actions";
import { SubmitButton } from "@/components/ui/client";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string; anchor?: string; from?: string; to?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const sp = await searchParams;
  const period = (["WEEKLY", "MONTHLY", "ANNUAL", "CUSTOM"].includes(sp.period ?? "") ? sp.period : "WEEKLY") as "WEEKLY" | "MONTHLY" | "ANNUAL" | "CUSTOM";
  const anchor = sp.anchor && isLocalDate(sp.anchor) ? sp.anchor : ctx.today;
  const r0 = period === "CUSTOM" ? { from: sp.from && isLocalDate(sp.from) ? sp.from : addDays(ctx.today, -13), to: sp.to && isLocalDate(sp.to) ? sp.to : ctx.today } : periodRange(period, anchor);
  const rep = await buildReport(u.id, r0.from, r0.to);
  const wu = ctx.prefs.weightUnit;
  const saved = await db.progressReport.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, take: 10 });
  const prev = period === "WEEKLY" ? addDays(r0.from, -7) : period === "MONTHLY" ? addDays(r0.from, -1) : period === "ANNUAL" ? `${Number(r0.from.slice(0, 4)) - 1}-06-01` : null;
  const next = period === "WEEKLY" ? addDays(r0.from, 7) : period === "MONTHLY" ? addDays(r0.to, 1) : period === "ANNUAL" ? `${Number(r0.from.slice(0, 4)) + 1}-06-01` : null;
  return (
    <div className="space-y-5">
      <h1 className="font-display text-5xl">Reports</h1>
      <nav aria-label="Report period" className="flex flex-wrap gap-1">{(["WEEKLY", "MONTHLY", "ANNUAL", "CUSTOM"] as const).map((p) => <Link key={p} href={`?period=${p}`} aria-current={p === period ? "true" : undefined} className="btn btn-sm btn-outline aria-[current=true]:bg-charcoal aria-[current=true]:text-bone">{p.toLowerCase()}</Link>)}</nav>
      {period === "CUSTOM" ? (
        <form className="flex flex-wrap items-end gap-2"><input type="hidden" name="period" value="CUSTOM" /><div className="field"><label className="label" htmlFor="rf">From</label><input id="rf" type="date" name="from" defaultValue={r0.from} className="input" /></div><div className="field"><label className="label" htmlFor="rt">To</label><input id="rt" type="date" name="to" defaultValue={r0.to} className="input" /></div><button className="btn btn-outline">Run</button></form>
      ) : (
        <div className="flex items-center gap-2">{prev && <Link className="btn btn-ghost btn-sm" href={`?period=${period}&anchor=${prev}`}>←</Link>}<p className="font-heading font-extrabold">{formatShortDate(r0.from)} – {formatShortDate(r0.to)}</p>{next && next <= ctx.today && <Link className="btn btn-ghost btn-sm" href={`?period=${period}&anchor=${next}`}>→</Link>}</div>
      )}
      <section className="panel p-4">
        <h2 className="font-heading text-lg font-extrabold">Summary <span className="text-sm font-normal text-stone-700">(🔒 private)</span></h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <R l="Weight" v={rep.weight.weighIns ? `${formatWeight(rep.weight.start, wu)} → ${formatWeight(rep.weight.end, wu)}${rep.weight.change != null ? ` (${rep.weight.change > 0 ? "+" : ""}${round(fromGrams(rep.weight.change, wu), 1)})` : ""}` : "No weigh-ins"} />
          <R l="Average weight" v={rep.weight.average ? formatWeight(rep.weight.average, wu) : "—"} />
          <R l="Weigh-ins" v={`${rep.weight.weighIns} of ${rep.days} days`} />
          <R l="Avg calories / protein" v={rep.nutrition.avgCalories ? `${Math.round(rep.nutrition.avgCalories)} cal · ${Math.round(rep.nutrition.avgProtein ?? 0)} g (${rep.nutrition.daysLogged} days logged)` : "—"} />
          <R l="Avg water" v={rep.water.avgMl ? formatVolume(Math.round(rep.water.avgMl), ctx.prefs.volumeUnit) : "—"} />
          <R l="Steps" v={rep.activity.totalSteps ? `${rep.activity.totalSteps.toLocaleString()} total · ${Math.round(rep.activity.avgSteps ?? 0).toLocaleString()} avg` : "—"} />
          <R l="Exercise" v={`${rep.exercise.workouts} workouts · ${formatMinutes(rep.exercise.minutes)}`} />
          <R l="Sleep" v={rep.sleep.nights ? `${formatMinutes(rep.sleep.avgMinutes)} avg over ${rep.sleep.nights} nights` : "—"} />
          <R l="Habits" v={`${rep.habits.completions} check-offs`} />
          <R l="Progress photos" v={String(rep.photos)} />
        </dl>
        {rep.measurementChanges.length > 0 && <p className="mt-3 text-sm"><strong>Measurements:</strong> {rep.measurementChanges.map((m) => `${MEASUREMENT_LABELS[m.type] ?? m.type} ${m.type === "body_fat" ? `${m.start}→${m.end}%` : `${formatLength(m.start, ctx.prefs.lengthUnit)}→${formatLength(m.end, ctx.prefs.lengthUnit)}`}`).join(" · ")}</p>}
        {rep.milestones.length > 0 && <p className="mt-2 text-sm"><strong>Milestones:</strong> {rep.milestones.map((m) => m.title).join(", ")}</p>}
        {rep.moments.length > 0 && <p className="mt-2 text-sm"><strong>Wins & family moments:</strong> {rep.moments.map((m) => m.title).join(" · ")}</p>}
        {rep.reflections.length > 0 && <p className="mt-2 text-sm"><strong>Reflections written:</strong> {rep.reflections.length}</p>}
        <form action={saveReportAction} className="mt-4 flex flex-wrap gap-2">
          <input type="hidden" name="period" value={period} /><input type="hidden" name="from" value={r0.from} /><input type="hidden" name="to" value={r0.to} />
          <SubmitButton className="btn btn-outline btn-sm">Save report</SubmitButton>
          <SubmitButton className="btn btn-primary btn-sm" name="draft" value="1">Turn into a draft article (Weekly Debrief / Monthly Recap)</SubmitButton>
        </form>
        <p className="mt-2 text-xs text-stone-700">The draft only includes the numbers you see above as an editable starting point; nothing is published until you approve it in the editor.</p>
      </section>
      {saved.length > 0 && <section><h2 className="font-heading font-extrabold">Saved reports</h2><ul className="mt-1 text-sm">{saved.map((s) => <li key={s.id}>{s.period.toLowerCase()} · {s.startDate.toISOString().slice(0, 10)} – {s.endDate.toISOString().slice(0, 10)}{s.articleId ? " · draft article created" : ""}</li>)}</ul></section>}
    </div>
  );
}
function R({ l, v }: { l: string; v: string }) {
  return <div className="flex justify-between gap-3 border-b border-stone-200 py-1"><dt className="font-semibold">{l}</dt><dd className="text-right">{v}</dd></div>;
}
