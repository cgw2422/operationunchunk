// Client-safe registry of the health metrics shown on Mission Control, the daily check-in, the
// public UnChunk Dashboard, progress charts and the newsletter Mission Report.
//
// Values are stored canonically: weight grams, length cm, volume ml, minutes, mg/dL, mmol/L.
// "daily" metrics are one value per day (a total); "reading" metrics are individual timestamped
// readings (several per day allowed); "derived" metrics are calculated from other recorded data.
import { formatMinutes, formatVolume, fromCm, fromGrams, fromMl, round, type LengthUnit, type VolumeUnit, type WeightUnit } from "./units";

export const METRIC_KEYS = ["weight", "bmi", "waist", "bloodPressure", "glucose", "ketones", "restingHeartRate", "sleep", "steps", "water", "calories", "protein"] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

export interface BpValue { systolic: number; diastolic: number; pulse?: number | null }
export type MetricValue = number | BpValue;

export interface MetricDef {
  key: MetricKey;
  label: string;
  group: "weight" | "health" | "lifestyle";
  kind: "daily" | "reading" | "derived";
  /** Health information that is private unless you explicitly make it public. */
  sensitive: boolean;
  /** Public by default? Only low-sensitivity metrics. Approval is still required for every value. */
  defaultPublic: boolean;
}

export const METRICS: Record<MetricKey, MetricDef> = {
  weight: { key: "weight", label: "Weight", group: "weight", kind: "daily", sensitive: false, defaultPublic: true },
  bmi: { key: "bmi", label: "BMI", group: "health", kind: "derived", sensitive: true, defaultPublic: false },
  waist: { key: "waist", label: "Waist", group: "health", kind: "reading", sensitive: true, defaultPublic: false },
  bloodPressure: { key: "bloodPressure", label: "Blood pressure", group: "health", kind: "reading", sensitive: true, defaultPublic: false },
  glucose: { key: "glucose", label: "Blood glucose", group: "health", kind: "reading", sensitive: true, defaultPublic: false },
  ketones: { key: "ketones", label: "Blood ketones", group: "health", kind: "reading", sensitive: true, defaultPublic: false },
  restingHeartRate: { key: "restingHeartRate", label: "Resting heart rate", group: "health", kind: "reading", sensitive: true, defaultPublic: false },
  sleep: { key: "sleep", label: "Sleep", group: "lifestyle", kind: "daily", sensitive: true, defaultPublic: false },
  steps: { key: "steps", label: "Daily steps", group: "lifestyle", kind: "daily", sensitive: false, defaultPublic: true },
  water: { key: "water", label: "Water", group: "lifestyle", kind: "daily", sensitive: false, defaultPublic: true },
  calories: { key: "calories", label: "Calories", group: "lifestyle", kind: "daily", sensitive: false, defaultPublic: true },
  protein: { key: "protein", label: "Protein", group: "lifestyle", kind: "daily", sensitive: false, defaultPublic: true },
};

/** Metrics on the public dashboard's secondary "health" strip, in display order. */
export const DASHBOARD_HEALTH: MetricKey[] = ["bloodPressure", "glucose", "ketones", "restingHeartRate", "bmi", "waist", "sleep", "steps"];

export const isMetricKey = (k: string): k is MetricKey => (METRIC_KEYS as readonly string[]).includes(k);

export interface Units { weightUnit: WeightUnit; lengthUnit: LengthUnit; volumeUnit: VolumeUnit }

export const isBp = (v: unknown): v is BpValue => !!v && typeof v === "object" && "systolic" in v && "diastolic" in v;

/** Unit label for charts and inputs. */
export function metricUnit(k: MetricKey, u: Units): string {
  switch (k) {
    case "weight": return u.weightUnit === "LB" ? "lb" : "kg";
    case "waist": return u.lengthUnit === "IN" ? "in" : "cm";
    case "bloodPressure": return "mmHg";
    case "glucose": return "mg/dL";
    case "ketones": return "mmol/L";
    case "restingHeartRate": return "bpm";
    case "sleep": return "hours";
    case "steps": return "steps";
    case "water": return u.volumeUnit === "OZ" ? "oz" : "ml";
    case "calories": return "cal";
    case "protein": return "g";
    case "bmi": return "";
  }
}

/** Canonical value → display number for charts (BP uses systolic; diastolic is charted separately). */
export function displayNumber(k: MetricKey, v: MetricValue, u: Units): number {
  if (isBp(v)) return v.systolic;
  switch (k) {
    case "weight": return round(fromGrams(v, u.weightUnit), 1);
    case "waist": return round(fromCm(v, u.lengthUnit), 1);
    case "water": return Math.round(fromMl(v, u.volumeUnit));
    case "sleep": return round(v / 60, 2);
    case "ketones": return round(v, 1);
    case "bmi": return round(v, 1);
    default: return Math.round(v);
  }
}

export function formatMetric(k: MetricKey, v: MetricValue | null | undefined, u: Units): string {
  if (v == null) return "—";
  if (isBp(v)) return `${v.systolic}/${v.diastolic}`;
  switch (k) {
    case "weight": return `${round(fromGrams(v, u.weightUnit), 1).toFixed(1)} ${metricUnit(k, u)}`;
    case "waist": return `${round(fromCm(v, u.lengthUnit), 1)} ${metricUnit(k, u)}`;
    case "water": return formatVolume(v, u.volumeUnit);
    case "sleep": return formatMinutes(v);
    case "steps": return Math.round(v).toLocaleString("en-US");
    case "calories": return `${Math.round(v).toLocaleString("en-US")} cal`;
    case "protein": return `${Math.round(v)} g`;
    case "glucose": return `${Math.round(v)} mg/dL`;
    case "ketones": return `${round(v, 1).toFixed(1)} mmol/L`;
    case "restingHeartRate": return `${Math.round(v)} bpm`;
    case "bmi": return round(v, 1).toFixed(1);
  }
  return String(v);
}

export const MMOL_TO_MGDL_GLUCOSE = 18.016;

// ── Public visibility ──
export interface MetricVisibility { public: boolean; chart: boolean; date: boolean }
export interface PublicMetricSettings { metrics: Record<MetricKey, MetricVisibility>; empty: "show" | "hide" }

/** Stored JSON → complete settings with private-by-default fallbacks for anything not set. */
export function readPublicMetrics(raw: unknown): PublicMetricSettings {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const metrics = {} as Record<MetricKey, MetricVisibility>;
  for (const k of METRIC_KEYS) {
    const v = (o[k] && typeof o[k] === "object" ? o[k] : {}) as Partial<MetricVisibility>;
    const pub = typeof v.public === "boolean" ? v.public : METRICS[k].defaultPublic;
    metrics[k] = { public: pub, chart: pub && (typeof v.chart === "boolean" ? v.chart : true), date: typeof v.date === "boolean" ? v.date : true };
  }
  return { metrics, empty: o._empty === "hide" ? "hide" : "show" };
}

export function serializePublicMetrics(s: PublicMetricSettings): Record<string, unknown> {
  return { ...s.metrics, _empty: s.empty };
}

// ── Weight milestones (detected only from recorded weigh-ins) ──
export interface MilestoneRule { key: string; title: string; test: (p: { startLb: number; currentLb: number; goalLb: number | null }) => boolean; order: number }

/** Default weight milestones. Never ketones, glucose, calorie restriction or fasting length. */
export function weightMilestoneRules(startLb: number, goalLb: number | null): MilestoneRule[] {
  const rules: MilestoneRule[] = [];
  for (const n of [5, 10, 25, 50, 75, 100, 125, 150]) {
    if (goalLb != null && n > startLb - goalLb) continue;
    rules.push({ key: `lost:${n}`, title: n <= 10 ? `First ${n} pounds lost` : `${n} pounds lost`, order: n, test: (p) => p.startLb - p.currentLb >= n });
  }
  for (const n of [350, 300, 275, 250, 225, 200]) {
    if (n >= startLb || (goalLb != null && n < goalLb)) continue;
    rules.push({ key: `under:${n}`, title: `Under ${n} pounds`, order: startLb - n, test: (p) => p.currentLb < n });
  }
  if (goalLb != null && goalLb < startLb) rules.push({ key: "goal", title: "Goal weight reached", order: 10_000, test: (p) => p.currentLb <= goalLb });
  return rules.sort((a, b) => a.order - b.order);
}
