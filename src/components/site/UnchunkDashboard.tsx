import Link from "next/link";
import type { UnchunkDashboard as Data, PublicMetricReading } from "@/lib/public/readings";
import { DASHBOARD_HEALTH, METRICS, formatMetric, type MetricKey } from "@/shared/metrics";
import { formatShortDate } from "@/shared/dates";
import { fromGrams, round, weightLabel } from "@/shared/units";
import { ProgressBar } from "@/components/ui";
import { BrandImage } from "@/components/brand/BrandImage";

export const HEALTH_DISCLAIMER =
  "Personal tracking shared for encouragement and accountability only. It isn't medical advice, and nothing here is a diagnosis or a recommendation for you. Talk with your doctor before changing your diet, fasting or medication.";

function when(r: PublicMetricReading, tz: string) {
  if (!r.localDate) return null;
  const time = r.measuredAt ? r.measuredAt.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }) : null;
  return time ? `${formatShortDate(r.localDate)}, ${time}` : formatShortDate(r.localDate);
}

/**
 * The public "UnChunk Dashboard": headline mission numbers and the latest approved reading of each
 * public metric, each with its own date. Every value comes from owner-approved PublicReading rows.
 */
export function UnchunkDashboard({ data, emptyText, preview = false }: { data: Data | null; emptyText: string; preview?: boolean }) {
  const shell = (children: React.ReactNode) => (
    <section aria-labelledby="unchunk-dash-title" className={preview ? "" : "relative z-20 mx-auto -mt-10 max-w-[1240px] px-3 sm:-mt-14 sm:px-6"}>
      <div className="paper rounded-xl border border-stone-200 px-4 py-5 shadow-[0_10px_30px_-12px_rgba(32,35,30,.55)] sm:px-6">{children}</div>
    </section>
  );
  const title = (
    <div className="flex items-center gap-3">
      <BrandImage asset="mountain" height={40} alt="" className="shrink-0" />
      <h2 id="unchunk-dash-title" className="font-display text-[1.8rem] leading-[0.9] text-mission sm:text-[2.1rem]">The UnChunk Dashboard</h2>
    </div>
  );
  if (!data) {
    return shell(
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-8">
        {title}
        <p className="flex-1 text-[0.98rem] text-charcoal/85">{emptyText}</p>
        {!preview && <Link href="/progress" className="btn btn-primary btn-sm shrink-0 self-start rounded-md">View My Full Progress <span aria-hidden>→</span></Link>}
      </div>,
    );
  }
  const u = data.units;
  const unit = weightLabel(u.weightUnit);
  const w = (g: number | null) => (g == null ? null : `${round(fromGrams(g, u.weightUnit), 1).toFixed(1)} ${unit}`);
  const tz = data.timezone;
  const hideEmpty = data.visibility.empty === "hide";
  const primary: { label: string; value: string | null; note?: string | null; accent?: boolean }[] = [];
  if (data.visibility.metrics.weight.public) {
    primary.push({ label: "Starting weight", value: w(data.startGrams) });
    primary.push({ label: "Current weight", value: w(data.current && typeof data.current.value === "number" ? data.current.value : null), note: data.current ? when(data.current, tz) : null });
    if (data.goalGrams != null) primary.push({ label: "Goal weight", value: w(data.goalGrams) });
    primary.push({ label: data.lostGrams != null && data.lostGrams < 0 ? "Total change" : "Total lost", value: data.lostGrams == null ? null : `${Math.abs(round(fromGrams(data.lostGrams, u.weightUnit), 1)).toFixed(1)} ${unit}`, accent: true });
    if (data.goalGrams != null) primary.push({ label: "Remaining", value: w(data.remainingGrams) });
    primary.push({ label: "Body weight lost", value: data.bodyWeightLost == null ? null : `${(data.bodyWeightLost * 100).toFixed(1)}%` });
  }
  primary.push({ label: "Operation day", value: data.day > 0 ? String(data.day) : "Starts soon", note: `Started ${formatShortDate(data.startDate)}` });
  const shown = primary.filter((p) => !(hideEmpty && p.value == null));

  const health = DASHBOARD_HEALTH.filter((k) => data.visibility.metrics[k].public)
    .map((k) => ({ k, r: data.readings[k] }))
    .filter((x) => !(hideEmpty && !x.r));

  return shell(
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {title}
        <p className="text-xs font-semibold uppercase tracking-wider text-charcoal/70">{data.operationName}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((t) => (
          <div key={t.label} className={`rounded-lg border px-3 py-3 ${t.accent ? "border-mission bg-mission text-bone" : "border-stone-200 bg-white/70"}`}>
            <dt className={`eyebrow !text-[0.66rem] ${t.accent ? "text-bone/80" : "text-charcoal/70"}`}>{t.label}</dt>
            <dd className="font-display mt-1 text-3xl leading-none sm:text-4xl">{t.value ?? <span className="font-sans text-base font-semibold text-charcoal/60">Not yet recorded</span>}</dd>
            {t.note && <dd className={`mt-1 text-xs ${t.accent ? "text-bone/80" : "text-charcoal/70"}`}>{t.note}</dd>}
          </div>
        ))}
      </dl>
      {data.missionComplete != null && (
        <div>
          <div className="mb-1.5 flex justify-between text-sm">
            <span className="font-heading font-extrabold uppercase tracking-wider">Mission complete</span>
            <span className="font-display text-xl text-mission">{Math.round(data.missionComplete * 100)}%</span>
          </div>
          <ProgressBar value={data.missionComplete} tone="mission" label="Share of the planned weight loss completed" />
        </div>
      )}
      {health.length > 0 && (
        <div>
          <h3 className="sr-only">Latest health readings</h3>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {health.map(({ k, r }) => (
              <li key={k} className="rounded-md border border-stone-200 bg-white/60 px-3 py-2">
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-charcoal/70">{METRICS[k as MetricKey].label}</p>
                {r ? (
                  <>
                    <p className="font-heading text-lg font-extrabold leading-tight">{formatMetric(k, r.value, u)}</p>
                    {when(r, tz) && <p className="text-[0.7rem] text-charcoal/65">{when(r, tz)}</p>}
                  </>
                ) : <p className="text-sm font-semibold text-charcoal/55">Not yet recorded</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-col gap-2 border-t border-stone-200 pt-3 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-3xl text-xs text-charcoal/70">{HEALTH_DISCLAIMER}</p>
        {!preview && <Link href="/progress" className="btn btn-primary btn-sm shrink-0 gap-2 rounded-md">View My Full Progress <span aria-hidden>→</span></Link>}
      </div>
    </div>,
  );
}
