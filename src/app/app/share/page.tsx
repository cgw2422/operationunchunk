import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { canApprove } from "@/lib/mission";
import { shareCandidates } from "@/lib/tracking/public-readings";
import { readingWhen } from "@/lib/tracking/metrics";
import { getUnchunkDashboard } from "@/lib/public/readings";
import { getSettings } from "@/lib/settings";
import { METRICS, METRIC_KEYS, formatMetric, readPublicMetrics, type MetricKey, type MetricValue } from "@/shared/metrics";
import { formatShortDate, fromDbDate } from "@/shared/dates";
import { SubmitButton } from "@/components/ui/client";
import { UnchunkDashboard } from "@/components/site/UnchunkDashboard";
import { approveReadingsAction, revokeReadingAction, saveVisibilityAction } from "./actions";

export const metadata = { title: "Public dashboard" };

function valueOf(metric: MetricKey, raw: unknown): MetricValue {
  const o = (raw ?? {}) as Record<string, number>;
  return metric === "bloodPressure" ? { systolic: o.systolic, diastolic: o.diastolic } : Number(o.v);
}

export default async function SharePage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; preview?: string }> }) {
  const u = await requireTrackerPage("/app/share");
  const { msg, err, preview } = await searchParams;
  const ctx = await getTrackerContext(u.id);
  const units = { weightUnit: ctx.prefs.weightUnit, lengthUnit: ctx.prefs.lengthUnit, volumeUnit: ctx.prefs.volumeUnit };
  const pref = await db.userPreference.findUnique({ where: { userId: u.id }, select: { publicMetrics: true } });
  const vis = readPublicMetrics(pref?.publicMetrics);
  const [cands, recent, settings] = await Promise.all([
    shareCandidates(u.id),
    db.publicReading.findMany({ where: { userId: u.id, revokedAt: null }, orderBy: [{ localDate: "desc" }, { approvedAt: "desc" }], take: 30 }),
    getSettings(),
  ]);
  const mayPublish = canApprove(u);
  const shareable = cands.filter((c) => c.latest && c.isPublicMetric);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-5xl">Public dashboard</h1>
        <p className="hint mt-1">Everything you track is private. A number appears on the public UnChunk Dashboard only after you approve it here or in Complete Today&apos;s Mission, and only for metrics you&apos;ve made public.</p>
      </div>
      {msg && <p role="status" className="rounded-md border border-mission/30 bg-mission/10 px-3 py-2 text-sm font-semibold">{msg}</p>}
      {err && <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{err}</p>}

      <section className="panel p-4" aria-labelledby="share-now">
        <h2 id="share-now" className="font-heading text-xl font-extrabold">Share latest readings</h2>
        {!mayPublish ? <p className="mt-2 text-sm">Your account can&apos;t publish to the public site.</p>
          : shareable.length === 0 ? <p className="mt-2 text-sm">No readings to share yet. Record a check-in, then make the metric public below.</p> : (
          <form action={approveReadingsAction} className="mt-3 space-y-2">
            <ul className="divide-y divide-stone-200">
              {shareable.map((c) => (
                <li key={c.metric} className="flex items-center gap-3 py-2">
                  <input id={`k-${c.metric}`} type="checkbox" name="key" value={c.latest!.sourceKey} defaultChecked={!c.upToDate} disabled={c.upToDate} className="h-5 w-5" />
                  <label htmlFor={`k-${c.metric}`} className="flex-1">
                    <span className="font-semibold">{c.label}: {formatMetric(c.metric, c.latest!.value, units)}</span>
                    <span className="block text-xs text-charcoal/70">{readingWhen(c.latest!, ctx.prefs.timezone, ctx.today)}{c.upToDate ? " · already public" : c.currentPublic ? ` · public now: ${formatMetric(c.metric, c.currentPublic.value, units)} (${formatShortDate(c.currentPublic.localDate)})` : " · not public yet"}</span>
                  </label>
                </li>
              ))}
            </ul>
            <SubmitButton className="btn btn-primary" pendingLabel="Sharing…">Approve selected for public dashboard</SubmitButton>
          </form>
        )}
        {cands.some((c) => c.latest && !c.isPublicMetric) && (
          <p className="hint mt-3">Private metrics with readings: {cands.filter((c) => c.latest && !c.isPublicMetric).map((c) => c.label).join(", ")}. Turn on &ldquo;Public&rdquo; below to share them.</p>
        )}
      </section>

      <section className="panel p-4" aria-labelledby="vis">
        <h2 id="vis" className="font-heading text-xl font-extrabold">Privacy &amp; visibility</h2>
        <p className="hint mb-3">Public: the latest approved value may appear. Chart: approved history may be charted on /progress. Date: show when it was measured. BMI is calculated from your public weight and your height, so it can only be public when weight is.</p>
        {!settings.progress.showWeights && <p className="mb-3 text-sm font-semibold">Weights are hidden site-wide in Website settings, so weight and BMI stay private whatever you choose here.</p>}
        <form action={saveVisibilityAction} className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left"><th className="py-1">Metric</th><th>Public</th><th>Chart</th><th>Date</th></tr></thead>
              <tbody>
                {METRIC_KEYS.map((k) => (
                  <tr key={k} className="border-t border-stone-200">
                    <th scope="row" className="py-2 text-left font-semibold">{METRICS[k].label}{METRICS[k].sensitive && <span className="ml-1 text-xs font-normal text-charcoal/60">(health)</span>}</th>
                    {(["public", "chart", "date"] as const).map((f) => (
                      <td key={f}><input type="checkbox" name={`${k}:${f}`} defaultChecked={vis.metrics[k][f]} aria-label={`${METRICS[k].label}: ${f}`} className="h-5 w-5" /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <fieldset className="text-sm">
            <legend className="font-semibold">Public metrics with no approved reading</legend>
            <label className="mr-4 inline-flex items-center gap-2"><input type="radio" name="empty" value="show" defaultChecked={vis.empty === "show"} /> Show &ldquo;Not yet recorded&rdquo;</label>
            <label className="inline-flex items-center gap-2"><input type="radio" name="empty" value="hide" defaultChecked={vis.empty === "hide"} /> Hide the card</label>
          </fieldset>
          <SubmitButton className="btn btn-primary btn-sm">Save visibility</SubmitButton>
        </form>
      </section>

      <section className="panel p-4" aria-labelledby="pub">
        <h2 id="pub" className="font-heading text-xl font-extrabold">Currently public</h2>
        {recent.length === 0 ? <p className="mt-2 text-sm">Nothing is public yet.</p> : (
          <ul className="mt-2 divide-y divide-stone-200">
            {recent.map((r) => {
              const k = r.metric as MetricKey;
              const visible = vis.metrics[k]?.public;
              return (
                <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="flex-1"><b>{METRICS[k]?.label ?? r.metric}</b>: {formatMetric(k, valueOf(k, r.value), units)} · {formatShortDate(fromDbDate(r.localDate))}{!visible && <span className="text-charcoal/60"> (hidden: metric is private)</span>}</span>
                  <form action={revokeReadingAction}><input type="hidden" name="id" value={r.id} /><SubmitButton className="btn btn-ghost btn-sm" pendingLabel="Removing…">Remove</SubmitButton></form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="prev">
        <div className="flex items-center justify-between">
          <h2 id="prev" className="font-heading text-xl font-extrabold">Public preview</h2>
          {preview ? <Link href="/app/share" className="text-sm font-semibold underline">Hide preview</Link> : <Link href="/app/share?preview=1#prev" className="btn btn-outline btn-sm">Show what visitors see</Link>}
        </div>
        {preview && <UnchunkDashboard preview data={await getUnchunkDashboard()} emptyText={settings.homepage.glanceEmpty} joinCta={settings.homepage.joinCta} />}
      </section>
    </div>
  );
}
