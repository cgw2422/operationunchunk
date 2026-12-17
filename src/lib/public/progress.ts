// PUBLIC progress data. Reads ONLY PublishedOperation and PublishedDay (approved, public-safe
// snapshots). Never import private tracking models here.
import { cache } from "react";
import { db } from "../db";
import { getSettings } from "../settings";
import { addDays, fromDbDate, todayIn, type LocalDate, daysBetween } from "@/shared/dates";
import { progressSummary, rollingAverage, type WeightPoint } from "@/shared/calculations";
import { filterDayStats, getPublicVisibility, publicLatest, publicWeightPoints } from "./readings";

export interface PublicDay {
  date: LocalDate;
  dayNumber: number;
  weightGrams: number | null;
  stats: Record<string, number | null | unknown>;
  meals: PublicMeal[];
  photoIds: string[];
  updatedAt: Date;
}
export interface PublicMeal {
  category: string;
  name: string;
  calories?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  imageId?: string | null;
  isEstimate?: boolean;
}

/** The public operation is the founder's currently published operation. */
export const getPublicOperation = cache(async () => {
  const founder = await db.user.findFirst({ where: { isFounder: true }, select: { id: true, preferences: { select: { timezone: true, weightUnit: true, volumeUnit: true } } } });
  if (!founder) return null;
  const op = await db.publishedOperation.findFirst({ where: { userId: founder.id }, orderBy: { updatedAt: "desc" } });
  if (!op) return null;
  const settings = await getSettings();
  return { ...op, showWeights: op.showWeights && settings.progress.showWeights, goalWeightGrams: settings.progress.showGoal ? op.goalWeightGrams : null, timezone: founder.preferences?.timezone ?? "America/Chicago", weightUnit: founder.preferences?.weightUnit ?? "LB", volumeUnit: founder.preferences?.volumeUnit ?? "OZ" };
});

function toDay(d: { localDate: Date; dayNumber: number; weightGrams: number | null; stats: unknown; meals: unknown; photoIds: string[]; updatedAt: Date }): PublicDay {
  return {
    date: fromDbDate(d.localDate),
    dayNumber: d.dayNumber,
    weightGrams: d.weightGrams,
    stats: (d.stats ?? {}) as Record<string, number | null>,
    meals: (Array.isArray(d.meals) ? d.meals : []) as PublicMeal[],
    photoIds: d.photoIds,
    updatedAt: d.updatedAt,
  };
}

export async function getPublishedDays(operationId: string, from?: LocalDate, to?: LocalDate): Promise<PublicDay[]> {
  const vis = await getPublicVisibility();
  const rows = await db.publishedDay.findMany({
    where: {
      operationId,
      revokedAt: null,
      ...(from || to ? { localDate: { ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}), ...(to ? { lte: new Date(`${to}T00:00:00Z`) } : {}) } } : {}),
    },
    orderBy: { localDate: "asc" },
  });
  return rows.map((r) => toDay(filterDayStats(r, vis)));
}

export async function latestPublishedDay(operationId: string) {
  const vis = await getPublicVisibility();
  const r = await db.publishedDay.findFirst({ where: { operationId, revokedAt: null }, orderBy: { localDate: "desc" } });
  return r ? toDay(filterDayStats(r, vis)) : null;
}

export async function getPublishedDay(operationId: string, date: LocalDate) {
  const vis = await getPublicVisibility();
  const r = await db.publishedDay.findFirst({ where: { operationId, revokedAt: null, localDate: new Date(`${date}T00:00:00Z`) } });
  return r ? toDay(filterDayStats(r, vis)) : null;
}

export interface MissionAtAGlance {
  operationName: string;
  startDate: LocalDate;
  startGrams: number | null;
  currentGrams: number | null;
  goalGrams: number | null;
  /** Average of the published weigh-ins in the 7 days ending at the latest weigh-in. */
  avg7Grams: number | null;
  lostGrams: number | null;
  goalProgress: number | null;
  daysIn: number;
  lastUpdated: Date | null;
  latestDayNumber: number | null;
  weightUnit: "LB" | "KG";
  showWeights: boolean;
}

export const getMissionAtAGlance = cache(async (): Promise<MissionAtAGlance | null> => {
  const op = await getPublicOperation();
  if (!op) return null;
  // Current weight = the latest owner-approved public weight reading (same source as the dashboard).
  const vis = await getPublicVisibility();
  const latest = await publicLatest();
  const showWeights = op.showWeights && vis.metrics.weight.public;
  const cur = showWeights && latest.weight && typeof latest.weight.value === "number" ? latest.weight.value : null;
  const latestAny = await db.publishedDay.findFirst({ where: { operationId: op.operationId, revokedAt: null }, orderBy: { updatedAt: "desc" } });
  const start = fromDbDate(op.startDate);
  let avg7Grams: number | null = null;
  if (cur != null && latest.weight?.localDate) {
    const week = await publicWeightPoints(addDays(latest.weight.localDate, -6), latest.weight.localDate);
    if (week.length) avg7Grams = Math.round(week.reduce((a, d) => a + d.grams, 0) / week.length);
  }
  const s = progressSummary(op.startWeightGrams, cur, op.goalWeightGrams);
  return {
    operationName: op.name,
    startDate: start,
    startGrams: showWeights ? op.startWeightGrams : null,
    currentGrams: cur,
    goalGrams: showWeights ? op.goalWeightGrams : null,
    avg7Grams,
    lostGrams: s.lostGrams,
    goalProgress: s.goalProgress,
    daysIn: Math.max(0, daysBetween(start, todayIn(op.timezone)) + 1),
    lastUpdated: latestAny?.updatedAt ?? null,
    latestDayNumber: latestAny?.dayNumber ?? null,
    weightUnit: op.weightUnit as "LB" | "KG",
    showWeights,
  };
});

export type RangeKey = "7" | "30" | "90" | "180" | "365" | "year" | "all" | "custom";

export function resolveRange(range: RangeKey, tz: string, custom?: { from?: string; to?: string }): { from?: LocalDate; to?: LocalDate } {
  const today = todayIn(tz);
  switch (range) {
    case "7": return { from: addDays(today, -6), to: today };
    case "30": return { from: addDays(today, -29), to: today };
    case "90": return { from: addDays(today, -89), to: today };
    case "180": return { from: addDays(today, -182), to: today };
    case "365": return { from: addDays(today, -364), to: today };
    case "year": return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case "custom": return { from: custom?.from, to: custom?.to };
    default: return {};
  }
}

/** Public weight chart data from approved weight readings (the single public weight source). */
export async function weightSeries(from?: LocalDate, to?: LocalDate): Promise<{ points: WeightPoint[]; avg: WeightPoint[] }> {
  const points = await publicWeightPoints(from, to);
  return { points, avg: rollingAverage(points, 7) };
}

export function monthlySummary(days: PublicDay[]) {
  const by = new Map<string, number[]>();
  for (const d of days) if (d.weightGrams != null) by.set(d.date.slice(0, 7), [...(by.get(d.date.slice(0, 7)) ?? []), d.weightGrams]);
  return [...by.entries()].map(([month, ws]) => ({
    month,
    first: ws[0],
    last: ws[ws.length - 1],
    change: ws[ws.length - 1] - ws[0],
    average: Math.round(ws.reduce((a, b) => a + b, 0) / ws.length),
    weighIns: ws.length,
  }));
}
