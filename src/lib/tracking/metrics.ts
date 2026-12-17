// PRIVATE metric reads for the owner: latest reading per metric and history series, calculated
// from the recorded entries only. Missing data stays missing (never zero, never carried forward).
import { db } from "../db";
import { dbDate, formatShortDate, fromDbDate, type LocalDate } from "@/shared/dates";
import { dailyWeights } from "@/shared/calculations";
import { bmi } from "@/shared/units";
import { METRIC_KEYS, MMOL_TO_MGDL_GLUCOSE, type MetricKey, type MetricValue } from "@/shared/metrics";

export interface Reading {
  metric: MetricKey;
  value: MetricValue;
  localDate: LocalDate;
  /** Exact time for point readings; null for daily totals. */
  measuredAt: Date | null;
  /** Stable identity used when approving for the public dashboard. */
  sourceKey: string;
}

type Range = { from?: LocalDate; to?: LocalDate };
const dateWhere = (r: Range) => (r.from || r.to ? { localDate: { ...(r.from ? { gte: dbDate(r.from) } : {}), ...(r.to ? { lte: dbDate(r.to) } : {}) } } : {});

export function glucoseMgDl(value: number, unit: string | null) {
  return unit === "mmol/L" ? Math.round(value * MMOL_TO_MGDL_GLUCOSE) : value;
}

/** All readings of one metric in a range, oldest first. Daily metrics: one per day that has data. */
export async function metricSeries(userId: string, metric: MetricKey, range: Range = {}, heightCm?: number | null): Promise<Reading[]> {
  const w = { userId, ...dateWhere(range) };
  switch (metric) {
    case "weight":
    case "bmi": {
      const rows = await db.weightEntry.findMany({ where: w, orderBy: [{ localDate: "asc" }, { occurredAt: "asc" }], select: { localDate: true, occurredAt: true, weightGrams: true } });
      const first = new Map<string, Date>();
      for (const r of rows) { const d = fromDbDate(r.localDate); if (!first.has(d)) first.set(d, r.occurredAt); }
      const daily = dailyWeights(rows.map((r) => ({ localDate: fromDbDate(r.localDate), occurredAt: r.occurredAt, weightGrams: r.weightGrams })));
      if (metric === "weight") return daily.map((p) => ({ metric, value: p.grams, localDate: p.date, measuredAt: first.get(p.date) ?? null, sourceKey: `day:${p.date}:weight` }));
      if (!heightCm) return [];
      return daily.map((p) => ({ metric, value: bmi(p.grams, heightCm)!, localDate: p.date, measuredAt: first.get(p.date) ?? null, sourceKey: `day:${p.date}:bmi` }));
    }
    case "waist": {
      const rows = await db.measurementEntry.findMany({ where: { ...w, type: "waist" }, orderBy: { occurredAt: "asc" } });
      return rows.map((r) => ({ metric, value: Number(r.value), localDate: fromDbDate(r.localDate), measuredAt: r.occurredAt, sourceKey: `waist:${r.id}` }));
    }
    case "bloodPressure":
    case "glucose":
    case "ketones":
    case "restingHeartRate": {
      const kind = { bloodPressure: "BLOOD_PRESSURE", glucose: "BLOOD_GLUCOSE", ketones: "BLOOD_KETONES", restingHeartRate: "RESTING_HEART_RATE" }[metric] as "BLOOD_PRESSURE";
      const rows = await db.healthEntry.findMany({ where: { ...w, kind }, orderBy: { occurredAt: "asc" } });
      const out: Reading[] = [];
      for (const r of rows) {
        let value: MetricValue | null = null;
        if (metric === "bloodPressure" && r.systolic != null && r.diastolic != null) value = { systolic: r.systolic, diastolic: r.diastolic, pulse: r.pulse };
        if (metric === "glucose" && r.value != null) value = glucoseMgDl(Number(r.value), r.unit);
        if (metric === "ketones" && r.value != null) value = Number(r.value);
        if (metric === "restingHeartRate" && r.pulse != null) value = r.pulse;
        if (value != null) out.push({ metric, value, localDate: fromDbDate(r.localDate), measuredAt: r.occurredAt, sourceKey: `${metric}:${r.id}` });
      }
      return out;
    }
    case "sleep": {
      const g = await db.sleepEntry.groupBy({ by: ["localDate"], where: w, _sum: { durationMin: true }, orderBy: { localDate: "asc" } });
      return g.filter((x) => x._sum.durationMin != null).map((x) => daily(metric, fromDbDate(x.localDate), x._sum.durationMin!));
    }
    case "steps": {
      const g = await db.activityEntry.groupBy({ by: ["localDate"], where: { ...w, steps: { not: null } }, _sum: { steps: true }, orderBy: { localDate: "asc" } });
      return g.filter((x) => x._sum.steps != null).map((x) => daily(metric, fromDbDate(x.localDate), x._sum.steps!));
    }
    case "water": {
      const g = await db.waterEntry.groupBy({ by: ["localDate"], where: w, _sum: { amountMl: true }, orderBy: { localDate: "asc" } });
      return g.map((x) => daily(metric, fromDbDate(x.localDate), x._sum.amountMl ?? 0));
    }
    case "calories":
    case "protein": {
      const g = await db.foodEntry.groupBy({ by: ["localDate"], where: w, _sum: { calories: true, proteinG: true }, orderBy: { localDate: "asc" } });
      return g.map((x) => daily(metric, fromDbDate(x.localDate), metric === "calories" ? x._sum.calories ?? 0 : Math.round(Number(x._sum.proteinG ?? 0))));
    }
  }
}

function daily(metric: MetricKey, date: LocalDate, v: number): Reading {
  return { metric, value: v, localDate: date, measuredAt: null, sourceKey: `day:${date}:${metric}` };
}

/** Most recent reading of every metric, each with its own date. Never-recorded metrics are null. */
export async function latestReadings(userId: string, heightCm?: number | null): Promise<Record<MetricKey, Reading | null>> {
  const latestDay = async (metric: MetricKey, find: () => Promise<{ localDate: Date } | null>) => {
    const r = await find();
    if (!r) return null;
    const d = fromDbDate(r.localDate);
    return (await metricSeries(userId, metric, { from: d, to: d }, heightCm)).at(-1) ?? null;
  };
  const reading = async (metric: MetricKey, find: () => Promise<{ localDate: Date } | null>) => {
    const r = await find();
    if (!r) return null;
    const d = fromDbDate(r.localDate);
    return (await metricSeries(userId, metric, { from: d, to: d })).at(-1) ?? null;
  };
  const healthLatest = (kind: "BLOOD_PRESSURE" | "BLOOD_GLUCOSE" | "BLOOD_KETONES" | "RESTING_HEART_RATE") => () =>
    db.healthEntry.findFirst({ where: { userId, kind, ...(kind === "BLOOD_PRESSURE" ? { systolic: { not: null }, diastolic: { not: null } } : kind === "RESTING_HEART_RATE" ? { pulse: { not: null } } : { value: { not: null } }) }, orderBy: { occurredAt: "desc" }, select: { localDate: true } });
  const weightLatest = () => db.weightEntry.findFirst({ where: { userId }, orderBy: { localDate: "desc" }, select: { localDate: true } });
  const [weight, bmiR, waist, bloodPressure, glucose, ketones, restingHeartRate, sleep, steps, water, calories, protein] = await Promise.all([
    latestDay("weight", weightLatest),
    latestDay("bmi", weightLatest),
    reading("waist", () => db.measurementEntry.findFirst({ where: { userId, type: "waist" }, orderBy: { occurredAt: "desc" }, select: { localDate: true } })),
    reading("bloodPressure", healthLatest("BLOOD_PRESSURE")),
    reading("glucose", healthLatest("BLOOD_GLUCOSE")),
    reading("ketones", healthLatest("BLOOD_KETONES")),
    reading("restingHeartRate", healthLatest("RESTING_HEART_RATE")),
    latestDay("sleep", () => db.sleepEntry.findFirst({ where: { userId }, orderBy: { localDate: "desc" }, select: { localDate: true } })),
    latestDay("steps", () => db.activityEntry.findFirst({ where: { userId, steps: { not: null } }, orderBy: { localDate: "desc" }, select: { localDate: true } })),
    latestDay("water", () => db.waterEntry.findFirst({ where: { userId }, orderBy: { localDate: "desc" }, select: { localDate: true } })),
    latestDay("calories", () => db.foodEntry.findFirst({ where: { userId }, orderBy: { localDate: "desc" }, select: { localDate: true } })),
    latestDay("protein", () => db.foodEntry.findFirst({ where: { userId }, orderBy: { localDate: "desc" }, select: { localDate: true } })),
  ]);
  const out = { weight, bmi: bmiR, waist, bloodPressure, glucose, ketones, restingHeartRate, sleep, steps, water, calories, protein };
  for (const k of METRIC_KEYS) out[k] ??= null;
  return out;
}

/** The readings recorded on one date (for the Mission Report and "not recorded on this date" labels). */
export async function readingsOn(userId: string, date: LocalDate, heightCm?: number | null) {
  const out = {} as Record<MetricKey, Reading | null>;
  await Promise.all(METRIC_KEYS.map(async (k) => { out[k] = (await metricSeries(userId, k, { from: date, to: date }, heightCm)).at(-1) ?? null; }));
  return out;
}

/** "Dec 16, 2026, 7:05 AM" for timed readings, "Dec 16, 2026" for daily totals; "today" when today. */
export function readingWhen(r: Pick<Reading, "localDate" | "measuredAt">, timeZone: string, today?: LocalDate) {
  const time = r.measuredAt ? r.measuredAt.toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" }) : null;
  if (today && r.localDate === today) return time ? `today, ${time}` : "today";
  return time ? `${formatShortDate(r.localDate)}, ${time}` : formatShortDate(r.localDate);
}
