import Link from "next/link";
import type { Metadata } from "next";
import { getPublicOperation, getPublishedDays, resolveRange, weightSeries, monthlySummary, type RangeKey } from "@/lib/public/progress";
import { MissionGlance } from "@/components/site/MissionGlance";
import { PageHero, Container } from "@/components/site/PageParts";
import { WeightChart, SimpleBarChart } from "@/components/charts/WeightChart";
import { EmptyState, cx } from "@/components/ui";
import { db } from "@/lib/db";
import { eachDay, isLocalDate, formatShortDate } from "@/shared/dates";
import { fromGrams, round, weightLabel, formatWeight, formatMinutes } from "@/shared/units";

export const metadata: Metadata = { title: "Progress", description: "Approved, verified progress from Operation Unchunk — weight trend, daily stats and milestones.", alternates: { canonical: "/progress" } };

const RANGES: [RangeKey, string][] = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["year", "This year"], ["all", "All time"], ["custom", "Custom"]];

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  const sp = await searchParams;
  const range = (RANGES.some(([k]) => k === sp.range) ? sp.range : "all") as RangeKey;
  const op = await getPublicOperation();
  const custom = { from: sp.from && isLocalDate(sp.from) ? sp.from : undefined, to: sp.to && isLocalDate(sp.to) ? sp.to : undefined };
  const r = op ? resolveRange(range, op.timezone, custom) : {};
  const days = op ? await getPublishedDays(op.operationId, r.from, r.to) : [];
  const wu = (op?.weightUnit ?? "LB") as "LB" | "KG";
  const { points, avg } = weightSeries(days);
  const am = new Map(points.map((p, i) => [p.date, [p.grams, avg[i].grams]]));
  const chart = points.length ? eachDay(points[0].date, points.at(-1)!.date).map((d) => ({ date: d, weight: am.has(d) ? round(fromGrams(am.get(d)![0], wu), 1) : null, avg: am.has(d) ? round(fromGrams(am.get(d)![1], wu), 1) : null })) : [];
  const months = op?.showWeights ? monthlySummary(days) : [];
  const num = (k: string) => days.map((d) => ({ date: d.date, value: typeof d.stats[k] === "number" ? (d.stats[k] as number) : null }));
  const hasSteps = days.some((d) => typeof d.stats.steps === "number");
  const hasCalories = days.some((d) => typeof d.stats.calories === "number");
  const milestones = await db.publicMilestone.findMany({ where: { revokedAt: null }, orderBy: { achievedOn: "desc" }, take: 6 });
  const dayRows = op ? await db.publishedDay.findMany({ where: { operationId: op.operationId, revokedAt: null, ...(r.from || r.to ? { localDate: { ...(r.from ? { gte: new Date(`${r.from}T00:00:00Z`) } : {}), ...(r.to ? { lte: new Date(`${r.to}T00:00:00Z`) } : {}) } } : {}) }, orderBy: { localDate: "desc" }, take: 30, select: { localDate: true, dayNumber: true, weightGrams: true, stats: true, articleId: true } }) : [];
  const articleSlugs = new Map((await db.article.findMany({ where: { id: { in: dayRows.map((d) => d.articleId).filter((x): x is string => !!x) }, status: "PUBLISHED", publishedAt: { lte: new Date() } }, select: { id: true, slug: true } })).map((a) => [a.id, a.slug]));
  return (
    <>
      <PageHero eyebrow="Verified numbers only" title="Progress" subtitle="Every number here was reviewed and approved before it was published. No estimates presented as facts, no made-up stats." />
      <MissionGlance variant="page" />
      <Container>
        {!op ? <EmptyState title="No progress published yet">The first approved update will show up here.</EmptyState> : (
          <div className="space-y-12">
            <nav aria-label="Date range" className="flex flex-wrap gap-2">
              {RANGES.map(([k, l]) => <Link key={k} href={k === "custom" ? `?range=custom` : `?range=${k}`} aria-current={k === range ? "true" : undefined} className={cx("btn btn-sm", k === range ? "btn-dark" : "btn-outline")}>{l}</Link>)}
            </nav>
            {range === "custom" && (
              <form className="flex flex-wrap items-end gap-3"><input type="hidden" name="range" value="custom" />
                <div className="field"><label className="label" htmlFor="pf">From</label><input id="pf" type="date" name="from" defaultValue={custom.from} className="input" /></div>
                <div className="field"><label className="label" htmlFor="pt">To</label><input id="pt" type="date" name="to" defaultValue={custom.to} className="input" /></div>
                <button className="btn btn-outline">Show</button></form>
            )}
            {op.showWeights && (
              <section aria-labelledby="wt"><h2 id="wt" className="font-display text-4xl">Weight Trend</h2>
                <p className="mt-1 text-sm text-stone-700">Dots are daily weigh-ins; the orange line is the 7-day rolling average (only real weigh-ins are averaged — missing days are left as gaps).</p>
                <div className="mt-4 border-2 border-charcoal bg-white p-3"><WeightChart data={chart} unit={weightLabel(wu)} height={320} goal={op.goalWeightGrams ? round(fromGrams(op.goalWeightGrams, wu), 1) : null} /></div>
              </section>
            )}
            {(hasSteps || hasCalories) && (
              <div className="grid gap-8 md:grid-cols-2">
                {hasCalories && <section aria-labelledby="cal"><h2 id="cal" className="font-heading text-xl font-extrabold">Calories</h2><div className="mt-2 border-2 border-charcoal bg-white p-3"><SimpleBarChart data={num("calories")} unit="cal" label="Daily calories" /></div></section>}
                {hasSteps && <section aria-labelledby="st"><h2 id="st" className="font-heading text-xl font-extrabold">Steps</h2><div className="mt-2 border-2 border-charcoal bg-white p-3"><SimpleBarChart data={num("steps")} unit="steps" label="Daily steps" color="#F28C28" /></div></section>}
              </div>
            )}
            {months.length > 0 && (
              <section aria-labelledby="ms"><h2 id="ms" className="font-heading text-2xl font-extrabold">Monthly Summary</h2>
                <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b-2 border-charcoal text-left font-heading"><th scope="col" className="p-2">Month</th><th scope="col" className="p-2">Start</th><th scope="col" className="p-2">End</th><th scope="col" className="p-2">Change</th><th scope="col" className="p-2">Average</th><th scope="col" className="p-2">Weigh-ins</th></tr></thead>
                  <tbody>{months.map((m) => <tr key={m.month} className="border-b border-stone-200"><td className="p-2 font-semibold">{new Date(`${m.month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</td><td className="p-2">{formatWeight(m.first, wu)}</td><td className="p-2">{formatWeight(m.last, wu)}</td><td className="p-2">{m.change > 0 ? "+" : ""}{round(fromGrams(m.change, wu), 1)} {weightLabel(wu)}</td><td className="p-2">{formatWeight(m.average, wu)}</td><td className="p-2">{m.weighIns}</td></tr>)}</tbody></table></div>
              </section>
            )}
            <section aria-labelledby="dl"><h2 id="dl" className="font-heading text-2xl font-extrabold">Day by Day</h2>
              {dayRows.length ? (
                <ul className="mt-3 divide-y divide-stone-200 border-y-2 border-charcoal">{dayRows.map((d) => { const s = d.stats as Record<string, number>; const slug = d.articleId ? articleSlugs.get(d.articleId) : null; return (
                  <li key={d.dayNumber} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span><strong className="font-heading">Day {d.dayNumber}</strong> · {formatShortDate(d.localDate.toISOString().slice(0, 10))}</span>
                    <span className="text-stone-700">{[op.showWeights && d.weightGrams != null && formatWeight(d.weightGrams, wu), s.steps != null && `${s.steps.toLocaleString()} steps`, s.exerciseMinutes != null && formatMinutes(s.exerciseMinutes)].filter(Boolean).join(" · ")}</span>
                    {slug && <Link href={`/articles/${slug}`} className="font-semibold text-mission underline">Read log</Link>}
                  </li>); })}</ul>
              ) : <p className="mt-2 text-sm text-stone-700">No published days in this range.</p>}
            </section>
            {milestones.length > 0 && (
              <section aria-labelledby="mi"><div className="flex items-end justify-between"><h2 id="mi" className="font-heading text-2xl font-extrabold">Milestones</h2><Link href="/milestones" className="text-sm font-semibold text-mission underline">All milestones</Link></div>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">{milestones.map((m) => <li key={m.id} className="border-2 border-charcoal bg-[#fffdf8] p-4"><p className="font-heading font-extrabold">🏆 {m.title}</p><p className="text-sm text-stone-700">{formatShortDate(m.achievedOn.toISOString().slice(0, 10))}</p></li>)}</ul></section>
            )}
          </div>
        )}
      </Container>
    </>
  );
}
