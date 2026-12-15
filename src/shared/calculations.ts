// Pure progress calculations shared by the app, public site, newsletter and reports.
import { addDays, daysBetween, type LocalDate } from "./dates";

export interface WeightPoint {
  date: LocalDate;
  grams: number;
}

/** One value per day: the earliest weigh-in of the day is the "daily weight" (morning convention). */
export function dailyWeights(entries: { localDate: LocalDate; occurredAt: Date | string; weightGrams: number }[]): WeightPoint[] {
  const byDay = new Map<LocalDate, { t: number; g: number }>();
  for (const e of entries) {
    const t = new Date(e.occurredAt).getTime();
    const cur = byDay.get(e.localDate);
    if (!cur || t < cur.t) byDay.set(e.localDate, { t, g: e.weightGrams });
  }
  return [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, v]) => ({ date, grams: v.g }));
}

/**
 * Trailing rolling average over a calendar window (default 7 days). Missing days are NOT filled in:
 * the average uses only days that actually have a weigh-in within the window. Days with no
 * weigh-ins at all inside the window produce no point.
 */
export function rollingAverage(points: WeightPoint[], windowDays = 7): WeightPoint[] {
  const out: WeightPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const end = points[i].date;
    const start = addDays(end, -(windowDays - 1));
    const inWindow = points.filter((p) => p.date >= start && p.date <= end);
    const avg = inWindow.reduce((s, p) => s + p.grams, 0) / inWindow.length;
    out.push({ date: end, grams: Math.round(avg) });
  }
  return out;
}

export interface ProgressSummary {
  startGrams: number | null;
  currentGrams: number | null;
  goalGrams: number | null;
  changeGrams: number | null; // negative = lost
  lostGrams: number | null; // positive = lost
  percentChange: number | null;
  goalProgress: number | null; // 0..1 (clamped), null if no goal
  remainingGrams: number | null;
}

export function progressSummary(startGrams: number | null, currentGrams: number | null, goalGrams: number | null): ProgressSummary {
  const changeGrams = startGrams != null && currentGrams != null ? currentGrams - startGrams : null;
  const lostGrams = changeGrams != null ? -changeGrams : null;
  const percentChange = changeGrams != null && startGrams ? (changeGrams / startGrams) * 100 : null;
  let goalProgress: number | null = null;
  let remainingGrams: number | null = null;
  if (startGrams != null && goalGrams != null && currentGrams != null && startGrams !== goalGrams) {
    goalProgress = Math.min(1, Math.max(0, (startGrams - currentGrams) / (startGrams - goalGrams)));
    remainingGrams = Math.max(0, startGrams > goalGrams ? currentGrams - goalGrams : goalGrams - currentGrams);
  }
  return { startGrams, currentGrams, goalGrams, changeGrams, lostGrams, percentChange, goalProgress, remainingGrams };
}

export function averageBy<T>(items: T[], pick: (t: T) => number | null | undefined): number | null {
  const vals = items.map(pick).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export interface Nutrients {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
}

export function sumNutrients(
  entries: { calories: number; proteinG: unknown; carbsG: unknown; fatG: unknown; fiberG?: unknown; sugarG?: unknown; sodiumMg?: number | null }[],
): Nutrients {
  const n = (v: unknown) => (v == null ? 0 : Number(v));
  const t = entries.reduce<Nutrients>(
    (acc, e) => {
      acc.calories += n(e.calories);
      acc.proteinG += n(e.proteinG);
      acc.carbsG += n(e.carbsG);
      acc.fatG += n(e.fatG);
      acc.fiberG += n(e.fiberG);
      acc.sugarG += n(e.sugarG);
      acc.sodiumMg += n(e.sodiumMg);
      return acc;
    },
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sugarG: 0, sodiumMg: 0 },
  );
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return { calories: Math.round(t.calories), proteinG: r1(t.proteinG), carbsG: r1(t.carbsG), fatG: r1(t.fatG), fiberG: r1(t.fiberG), sugarG: r1(t.sugarG), sodiumMg: Math.round(t.sodiumMg) };
}

/** Scale per-serving nutrition by quantity (number of servings). */
export function scaleNutrients<T extends Partial<Record<keyof Nutrients, number | null>>>(per: T, quantity: number): T {
  const out = { ...per } as Record<string, number | null>;
  for (const [k, v] of Object.entries(per)) {
    if (typeof v === "number") out[k] = k === "calories" || k === "sodiumMg" ? Math.round(v * quantity) : Math.round(v * quantity * 10) / 10;
  }
  return out as T;
}

/** Percentage of calories from each macro (4/4/9 kcal per gram). */
export function macroSplit(n: Pick<Nutrients, "proteinG" | "carbsG" | "fatG">) {
  const p = n.proteinG * 4, c = n.carbsG * 4, f = n.fatG * 9;
  const total = p + c + f;
  if (!total) return { protein: 0, carbs: 0, fat: 0 };
  return { protein: Math.round((p / total) * 100), carbs: Math.round((c / total) * 100), fat: Math.round((f / total) * 100) };
}

/** Consecutive-day count is intentionally NOT used anywhere ("streaks" can feel punitive). */
export function daysWithData(dates: LocalDate[], from: LocalDate, to: LocalDate): number {
  const span = daysBetween(from, to) + 1;
  return Math.min(span, new Set(dates.filter((d) => d >= from && d <= to)).size);
}

/** Habit due on a given date? */
export function habitDueOn(h: { frequency: "DAILY" | "WEEKLY" | "CUSTOM"; daysOfWeek: number[] }, date: LocalDate): boolean {
  if (h.frequency === "DAILY" || h.frequency === "WEEKLY") return true;
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return h.daysOfWeek.includes(dow);
}

/** Personal records from sets: max weight per exercise name. */
export function personalRecords(sets: { exercise: string; weightGrams: number | null; reps: number | null; date: LocalDate }[]) {
  const best = new Map<string, { weightGrams: number; reps: number | null; date: LocalDate }>();
  for (const s of sets) {
    if (s.weightGrams == null) continue;
    const key = s.exercise.trim().toLowerCase();
    const cur = best.get(key);
    if (!cur || s.weightGrams > cur.weightGrams) best.set(key, { weightGrams: s.weightGrams, reps: s.reps, date: s.date });
  }
  return best;
}
