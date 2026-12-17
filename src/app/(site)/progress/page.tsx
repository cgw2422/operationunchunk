import Link from "next/link";
import { MediaImg } from "@/components/site/MediaImg";
import type { Metadata } from "next";
import { getPublicOperation, getPublishedDays, resolveRange, weightSeries, monthlySummary, type RangeKey } from "@/lib/public/progress";
import { MissionGlance } from "@/components/site/MissionGlance";
import { PageHero, Container, ArticleGrid, NewsletterCta } from "@/components/site/PageParts";
import { getSettings } from "@/lib/settings";
import { latestArticles } from "@/lib/public/content";
import { WeightChart } from "@/components/charts/WeightChart";
import { MetricChart } from "@/components/charts/MetricChart";
import { HEALTH_DISCLAIMER } from "@/components/site/UnchunkDashboard";
import { getPublicVisibility, publicSeries, filterDayStats } from "@/lib/public/readings";
import { METRICS, METRIC_KEYS, displayNumber, metricUnit, isBp } from "@/shared/metrics";
import { EmptyState, cx } from "@/components/ui";
import { db } from "@/lib/db";
import { eachDay, isLocalDate, formatShortDate } from "@/shared/dates";
import { fromGrams, round, weightLabel, formatWeight, formatMinutes } from "@/shared/units";

export const metadata: Metadata = { title: "Progress", description: "Follow Operation Unchunk from day one: weight trend, seven-day averages, milestones, progress photos and non-scale victories.", alternates: { canonical: "/progress" } };

const RANGES: [RangeKey, string][] = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["180", "6 months"], ["365", "1 year"], ["all", "All time"], ["custom", "Custom"]];

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  const sp = await searchParams;
  const range = (RANGES.some(([k]) => k === sp.range) ? sp.range : "all") as RangeKey;
  const op = await getPublicOperation();
  const custom = { from: sp.from && isLocalDate(sp.from) ? sp.from : undefined, to: sp.to && isLocalDate(sp.to) ? sp.to : undefined };
  const r = op ? resolveRange(range, op.timezone, custom) : {};
  const days = op ? await getPublishedDays(op.operationId, r.from, r.to) : [];
  const wu = (op?.weightUnit ?? "LB") as "LB" | "KG";
  const { points, avg } = await weightSeries(r.from, r.to);
  const am = new Map(points.map((p, i) => [p.date, [p.grams, avg[i].grams]]));
  const chart = points.length ? eachDay(points[0].date, points.at(-1)!.date).map((d) => ({ date: d, weight: am.has(d) ? round(fromGrams(am.get(d)![0], wu), 1) : null, avg: am.has(d) ? round(fromGrams(am.get(d)![1], wu), 1) : null })) : [];
  const months = op?.showWeights ? monthlySummary(days) : [];
  const vis = await getPublicVisibility();
  const chartMetrics = METRIC_KEYS.filter((k) => k !== "weight" && vis.metrics[k].public && vis.metrics[k].chart);
  const charts = (await Promise.all(chartMetrics.map(async (k) => ({
    k,
    points: (await publicSeries(k, r.from, r.to)).map((p) => ({ date: p.localDate, value: displayNumber(k, p.value, vis.units), value2: isBp(p.value) ? p.value.diastolic : null })),
  })))).filter((c) => c.points.length > 0);
  const lostPoints = op?.showWeights && op.startWeightGrams != null && vis.metrics.weight.chart ? points.map((p) => ({ date: p.date, value: round(fromGrams(op.startWeightGrams! - p.grams, wu), 1) })) : [];
  const settings = await getSettings();
  const photoIds = op && settings.progress.showPhotos ? days.flatMap((d) => d.photoIds).slice(-60) : [];
  const photos = photoIds.length
    ? (await db.mediaAsset.findMany({ where: { id: { in: photoIds }, visibility: "PUBLIC", kind: "progress_photo_public" }, select: { id: true, alt: true, caption: true, createdAt: true } })).sort((a, b) => photoIds.indexOf(b.id) - photoIds.indexOf(a.id)).slice(0, 12)
    : [];
  const photoDay = new Map(days.flatMap((d) => d.photoIds.map((id) => [id, d] as const)));
  const nsv = op ? await latestArticles({ take: 3, category: "non-scale-victories" }) : [];
  const milestones = await db.publicMilestone.findMany({ where: { revokedAt: null }, orderBy: { achievedOn: "desc" }, take: 6 });
  const dayRows = op ? await db.publishedDay.findMany({ where: { operationId: op.operationId, revokedAt: null, ...(r.from || r.to ? { localDate: { ...(r.from ? { gte: new Date(`${r.from}T00:00:00Z`) } : {}), ...(r.to ? { lte: new Date(`${r.to}T00:00:00Z`) } : {}) } } : {}) }, orderBy: { localDate: "desc" }, take: 30, select: { localDate: true, dayNumber: true, weightGrams: true, stats: true, articleId: true } }) : [];
  const articleSlugs = new Map((await db.article.findMany({ where: { id: { in: dayRows.map((d) => d.articleId).filter((x): x is string => !!x) }, status: "PUBLISHED", publishedAt: { lte: new Date() } }, select: { id: true, slug: true } })).map((a) => [a.id, a.slug]));
  return (
    <>
      <PageHero path="/progress" eyebrow="The mission, by the numbers" title="Progress" subtitle="Every pound, every step, and every small win since day one. The good days and the hard ones." />
      <MissionGlance variant="page" />
      <Container>
        {!op ? <EmptyState title="Day one starts here" action={<Link href="/newsletter#join" className="btn btn-primary">{settings.homepage.joinCta}</Link>}>{settings.homepage.glanceEmpty}</EmptyState> : (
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
                <p className="mt-1 text-sm text-stone-700">Dots are daily weigh-ins. The orange line is the seven-day average, which smooths out the normal day-to-day ups and downs. Days without a weigh-in are left as gaps.</p>
                <div className="mt-4 border-2 border-charcoal bg-white p-3"><WeightChart data={chart} unit={weightLabel(wu)} height={320} goal={op.goalWeightGrams ? round(fromGrams(op.goalWeightGrams, wu), 1) : null} /></div>
              </section>
            )}
            {(charts.length > 0 || lostPoints.length > 0) && (
              <div className="grid gap-8 md:grid-cols-2">
                {lostPoints.length > 0 && (
                  <section aria-labelledby="c-lost">
                    <h2 id="c-lost" className="font-heading text-xl font-extrabold">Total lost</h2>
                    <div className="mt-2 border-2 border-charcoal bg-white p-3"><MetricChart data={lostPoints} label="Total lost" unit={weightLabel(wu)} /></div>
                  </section>
                )}
                {charts.map(({ k, points }) => (
                  <section key={k} aria-labelledby={`c-${k}`}>
                    <h2 id={`c-${k}`} className="font-heading text-xl font-extrabold">{METRICS[k].label}</h2>
                    <div className="mt-2 border-2 border-charcoal bg-white p-3">
                      <MetricChart data={points} label={k === "bloodPressure" ? "Systolic" : METRICS[k].label} series2Label={k === "bloodPressure" ? "Diastolic" : undefined} unit={metricUnit(k, vis.units) || "BMI"} />
                    </div>
                  </section>
                ))}
              </div>
            )}
            <p className="text-xs text-stone-700">Only readings that were actually recorded and approved for sharing are shown. Days without a reading are left out, never estimated. {HEALTH_DISCLAIMER}</p>
            {months.length > 0 && (
              <section aria-labelledby="ms"><h2 id="ms" className="font-heading text-2xl font-extrabold">Monthly Summary</h2>
                <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b-2 border-charcoal text-left font-heading"><th scope="col" className="p-2">Month</th><th scope="col" className="p-2">Start</th><th scope="col" className="p-2">End</th><th scope="col" className="p-2">Change</th><th scope="col" className="p-2">Average</th><th scope="col" className="p-2">Weigh-ins</th></tr></thead>
                  <tbody>{months.map((m) => <tr key={m.month} className="border-b border-stone-200"><td className="p-2 font-semibold">{new Date(`${m.month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</td><td className="p-2">{formatWeight(m.first, wu)}</td><td className="p-2">{formatWeight(m.last, wu)}</td><td className="p-2">{m.change > 0 ? "+" : ""}{round(fromGrams(m.change, wu), 1)} {weightLabel(wu)}</td><td className="p-2">{formatWeight(m.average, wu)}</td><td className="p-2">{m.weighIns}</td></tr>)}</tbody></table></div>
              </section>
            )}
            <section aria-labelledby="dl"><h2 id="dl" className="font-heading text-2xl font-extrabold">Day by Day</h2>
              {dayRows.length ? (
                <ul className="mt-3 divide-y divide-stone-200 border-y-2 border-charcoal">{dayRows.map((raw) => { const d = filterDayStats(raw, vis); const s = d.stats as Record<string, number>; const slug = d.articleId ? articleSlugs.get(d.articleId) : null; return (
                  <li key={d.dayNumber} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span><strong className="font-heading">Day {d.dayNumber}</strong> · {formatShortDate(d.localDate.toISOString().slice(0, 10))}</span>
                    <span className="text-stone-700">{[op.showWeights && d.weightGrams != null && formatWeight(d.weightGrams, wu), s.steps != null && `${s.steps.toLocaleString()} steps`, s.exerciseMinutes != null && formatMinutes(s.exerciseMinutes)].filter(Boolean).join(" · ")}</span>
                    {slug && <Link href={`/articles/${slug}`} className="font-semibold text-mission underline">Read log</Link>}
                  </li>); })}</ul>
              ) : <p className="mt-2 text-sm text-stone-700">Nothing logged in this date range yet.</p>}
            </section>
            {milestones.length > 0 && (
              <section aria-labelledby="mi"><div className="flex items-end justify-between"><h2 id="mi" className="font-heading text-2xl font-extrabold">Milestones</h2><Link href="/milestones" className="text-sm font-semibold text-mission underline">All milestones</Link></div>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">{milestones.map((m) => <li key={m.id} className="border-2 border-charcoal bg-[#fffdf8] p-4"><p className="font-heading font-extrabold">🏆 {m.title}</p><p className="text-sm text-stone-700">{formatShortDate(m.achievedOn.toISOString().slice(0, 10))}</p></li>)}</ul></section>
            )}
            {photos.length > 0 && (
              <section aria-labelledby="ph"><h2 id="ph" className="font-heading text-2xl font-extrabold">Progress Photos</h2>
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{photos.map((ph) => { const d = photoDay.get(ph.id); return (
                  <li key={ph.id}><figure className="polaroid">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <MediaImg id={ph.id} alt={ph.alt || (d ? `Progress photo, day ${d.dayNumber}` : "Progress photo")} sizes="(min-width: 1024px) 240px, 45vw" max={1080} className="aspect-[3/4] w-full object-cover" />
                    {d && <figcaption className="font-nav mt-1.5 text-center text-sm">Day {d.dayNumber} · {formatShortDate(d.date)}</figcaption>}
                  </figure></li>); })}</ul>
              </section>
            )}
            {nsv.length > 0 && (
              <section aria-labelledby="nsv"><div className="flex items-end justify-between"><h2 id="nsv" className="font-heading text-2xl font-extrabold">Non-Scale Victories</h2><Link href="/milestones" className="text-sm font-semibold text-mission underline">More victories</Link></div>
                <div className="mt-3"><ArticleGrid items={nsv} empty={{ title: "", description: "" }} /></div>
              </section>
            )}
          </div>
        )}
        <NewsletterCta source="progress" title="Follow my progress by email." text="Get each day's numbers, meals and lessons in The Daily Unchunk — free, straight to your inbox." />
      </Container>
    </>
  );
}
