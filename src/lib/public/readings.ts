// PUBLIC metric data. Reads ONLY PublicReading (owner-approved values), PublishedOperation and the
// owner's visibility settings. Never import private tracking models here. Visibility is enforced
// on every read: a metric that isn't public returns nothing, whatever is stored.
import { cache } from "react";
import { db } from "../db";
import { getSettings } from "../settings";
import { fromDbDate, todayIn, daysBetween, type LocalDate } from "@/shared/dates";
import { bmi as calcBmi } from "@/shared/units";
import { readPublicMetrics, METRIC_KEYS, isBp, type MetricKey, type MetricValue, type PublicMetricSettings } from "@/shared/metrics";

export interface PublicMetricReading {
  metric: MetricKey;
  value: MetricValue;
  /** Null when the owner hides measurement dates for this metric. */
  localDate: LocalDate | null;
  measuredAt: Date | null;
}

const founder = cache(async () =>
  db.user.findFirst({ where: { isFounder: true }, select: { id: true, preferences: { select: { publicMetrics: true, heightCm: true, timezone: true, weightUnit: true, lengthUnit: true, volumeUnit: true } } } }),
);

/** The owner's per-metric visibility. Weight also respects the site-wide "show weights" setting. */
export const getPublicVisibility = cache(async (): Promise<PublicMetricSettings & { units: { weightUnit: "LB" | "KG"; lengthUnit: "IN" | "CM"; volumeUnit: "OZ" | "ML" }; timezone: string }> => {
  const [f, s] = await Promise.all([founder(), getSettings()]);
  const v = readPublicMetrics(f?.preferences?.publicMetrics);
  if (!s.progress.showWeights) {
    v.metrics.weight = { public: false, chart: false, date: false };
  }
  // BMI plus height would reveal weight, so BMI is never public while weight is private.
  if (!v.metrics.weight.public) v.metrics.bmi = { public: false, chart: false, date: false };
  const p = f?.preferences;
  return { ...v, units: { weightUnit: (p?.weightUnit ?? "LB") as "LB", lengthUnit: (p?.lengthUnit ?? "IN") as "IN", volumeUnit: (p?.volumeUnit ?? "OZ") as "OZ" }, timezone: p?.timezone ?? "America/Chicago" };
});

function toValue(metric: MetricKey, raw: unknown): MetricValue | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (metric === "bloodPressure") return isBp(o) ? { systolic: Number(o.systolic), diastolic: Number(o.diastolic), pulse: o.pulse == null ? null : Number(o.pulse) } : null;
  return typeof o.v === "number" ? o.v : o.v != null && Number.isFinite(Number(o.v)) ? Number(o.v) : null;
}

type Row = { metric: string; value: unknown; localDate: Date; measuredAt: Date | null };
function shape(r: Row, showDate: boolean): PublicMetricReading | null {
  const value = toValue(r.metric as MetricKey, r.value);
  if (value == null) return null;
  return { metric: r.metric as MetricKey, value, localDate: showDate ? fromDbDate(r.localDate) : null, measuredAt: showDate ? r.measuredAt : null };
}

/** Latest approved reading of every PUBLIC metric (each with its own date). BMI is derived from the latest public weight. */
export const publicLatest = cache(async (): Promise<Record<MetricKey, PublicMetricReading | null>> => {
  const [f, vis] = await Promise.all([founder(), getPublicVisibility()]);
  const out = Object.fromEntries(METRIC_KEYS.map((k) => [k, null])) as Record<MetricKey, PublicMetricReading | null>;
  if (!f) return out;
  const wanted = METRIC_KEYS.filter((k) => k !== "bmi" && vis.metrics[k].public);
  await Promise.all(wanted.map(async (k) => {
    const r = await db.publicReading.findFirst({ where: { userId: f.id, metric: k, revokedAt: null }, orderBy: [{ localDate: "desc" }, { measuredAt: { sort: "desc", nulls: "last" } }, { approvedAt: "desc" }] });
    if (r) out[k] = shape(r, vis.metrics[k].date);
  }));
  const h = f.preferences?.heightCm ? Number(f.preferences.heightCm) : null;
  if (vis.metrics.bmi.public && out.weight && h) {
    const w = await db.publicReading.findFirst({ where: { userId: f.id, metric: "weight", revokedAt: null }, orderBy: { localDate: "desc" } });
    const grams = w ? toValue("weight", w.value) : null;
    if (w && typeof grams === "number") out.bmi = { metric: "bmi", value: calcBmi(grams, h)!, localDate: vis.metrics.bmi.date ? fromDbDate(w.localDate) : null, measuredAt: null };
  }
  return out;
});

/** Approved readings for a public chart, oldest first. Empty when the metric or its chart isn't public. */
export async function publicSeries(metric: MetricKey, from?: LocalDate, to?: LocalDate): Promise<{ localDate: LocalDate; value: MetricValue }[]> {
  const [f, vis] = await Promise.all([founder(), getPublicVisibility()]);
  if (!f || !vis.metrics[metric].public || !vis.metrics[metric].chart) return [];
  const source = metric === "bmi" ? "weight" : metric;
  const h = f.preferences?.heightCm ? Number(f.preferences.heightCm) : null;
  if (metric === "bmi" && !h) return [];
  const rows = await db.publicReading.findMany({
    where: { userId: f.id, metric: source, revokedAt: null, ...(from || to ? { localDate: { ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}), ...(to ? { lte: new Date(`${to}T00:00:00Z`) } : {}) } } : {}) },
    orderBy: [{ localDate: "asc" }, { measuredAt: { sort: "asc", nulls: "first" } }],
  });
  const out: { localDate: LocalDate; value: MetricValue }[] = [];
  for (const r of rows) {
    const v = toValue(source, r.value);
    if (v == null) continue;
    out.push({ localDate: fromDbDate(r.localDate), value: metric === "bmi" ? calcBmi(v as number, h!)! : v });
  }
  return out;
}

/** Public weight points (one per day) for charts and averages. */
export async function publicWeightPoints(from?: LocalDate, to?: LocalDate) {
  return (await publicSeries("weight", from, to)).map((p) => ({ date: p.localDate, grams: p.value as number }));
}

export interface UnchunkDashboard {
  operationName: string;
  startDate: LocalDate;
  day: number;
  startGrams: number | null;
  goalGrams: number | null;
  current: PublicMetricReading | null;
  lostGrams: number | null;
  remainingGrams: number | null;
  /** Share of the starting body weight lost (0–1). */
  bodyWeightLost: number | null;
  /** Share of the planned loss completed (0–1, capped). */
  missionComplete: number | null;
  readings: Record<MetricKey, PublicMetricReading | null>;
  visibility: PublicMetricSettings;
  units: { weightUnit: "LB" | "KG"; lengthUnit: "IN" | "CM"; volumeUnit: "OZ" | "ML" };
  lastApproved: Date | null;
  timezone: string;
}

/** Everything the public UnChunk Dashboard shows, calculated from approved values and mission settings. */
export const getUnchunkDashboard = cache(async (): Promise<UnchunkDashboard | null> => {
  const f = await founder();
  if (!f) return null;
  const [op, vis, readings, s, lastRow] = await Promise.all([
    db.publishedOperation.findFirst({ where: { userId: f.id }, orderBy: { updatedAt: "desc" } }),
    getPublicVisibility(),
    publicLatest(),
    getSettings(),
    db.publicReading.findFirst({ where: { userId: f.id, revokedAt: null }, orderBy: { approvedAt: "desc" }, select: { approvedAt: true } }),
  ]);
  if (!op) return null;
  const showW = vis.metrics.weight.public && op.showWeights;
  const start = showW ? op.startWeightGrams : null;
  const goal = showW && s.progress.showGoal ? op.goalWeightGrams : null;
  const current = showW ? readings.weight : null;
  const cur = current && typeof current.value === "number" ? current.value : null;
  const lost = start != null && cur != null ? start - cur : null;
  const remaining = goal != null && cur != null ? Math.max(0, cur - goal) : null;
  const total = start != null && goal != null ? start - goal : null;
  const startDate = fromDbDate(op.startDate);
  return {
    operationName: op.name,
    startDate,
    day: Math.max(0, daysBetween(startDate, todayIn(vis.timezone)) + 1),
    startGrams: start,
    goalGrams: goal,
    current,
    lostGrams: lost,
    remainingGrams: remaining,
    bodyWeightLost: lost != null && start ? Math.max(0, lost / start) : null,
    missionComplete: lost != null && total && total > 0 ? Math.min(1, Math.max(0, lost / total)) : null,
    readings,
    visibility: vis,
    units: vis.units,
    lastApproved: lastRow?.approvedAt ?? null,
    timezone: vis.timezone,
  };
});

/** Strip daily-snapshot stats for metrics that aren't public (used by day logs and the food diary). */
export function filterDayStats<T extends { weightGrams?: number | null; stats?: unknown; meals?: unknown }>(d: T, vis: PublicMetricSettings): T {
  const s = { ...((d.stats ?? {}) as Record<string, unknown>) };
  const drop = (metric: MetricKey, keys: string[]) => { if (!vis.metrics[metric].public) for (const k of keys) delete s[k]; };
  drop("calories", ["calories", "caloriesEstimated"]);
  drop("protein", ["proteinG", "carbsG", "fatG"]);
  drop("water", ["waterMl"]);
  drop("steps", ["steps"]);
  drop("sleep", ["sleepMinutes"]);
  const meals = Array.isArray(d.meals)
    ? (d.meals as Record<string, unknown>[]).map((m) => ({
        ...m,
        ...(vis.metrics.calories.public ? {} : { calories: null }),
        ...(vis.metrics.protein.public ? {} : { proteinG: null, carbsG: null, fatG: null }),
      }))
    : d.meals;
  return { ...d, stats: s, ...("meals" in d ? { meals } : {}), ...("weightGrams" in d ? { weightGrams: vis.metrics.weight.public ? d.weightGrams : null } : {}) };
}
