// Private daily aggregation used by the dashboard, Complete Today's Mission and reports.
import { db } from "../db";
import { dbDate, fromDbDate, type LocalDate } from "@/shared/dates";
import { dailyWeights, sumNutrients, habitDueOn } from "@/shared/calculations";

export interface DayStats {
  weightGrams: number | null;
  weighIns: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
  foodEntries: number;
  hasEstimates: boolean;
  waterMl: number;
  steps: number;
  distanceM: number;
  activeMinutes: number;
  exerciseMinutes: number;
  workouts: number;
  sleepMinutes: number | null;
  sleepQuality: number | null;
  habitsDue: number;
  habitsDone: number;
}

export async function gatherDay(userId: string, date: LocalDate) {
  const d = dbDate(date);
  const w = { userId, localDate: d };
  const [weights, foods, water, activities, workouts, sleep, health, mood, photos, moments, journals, prayers, bible, gratitude, habits, measurements, milestones] = await Promise.all([
    db.weightEntry.findMany({ where: w, orderBy: { occurredAt: "asc" } }),
    db.foodEntry.findMany({ where: w, orderBy: { occurredAt: "asc" } }),
    db.waterEntry.findMany({ where: w, orderBy: { occurredAt: "asc" } }),
    db.activityEntry.findMany({ where: w, orderBy: { occurredAt: "asc" } }),
    db.workout.findMany({ where: w, orderBy: { occurredAt: "asc" }, include: { exercises: { orderBy: { sortOrder: "asc" }, include: { sets: { orderBy: { setNumber: "asc" } } } } } }),
    db.sleepEntry.findMany({ where: w }),
    db.healthEntry.findMany({ where: w, orderBy: { occurredAt: "asc" } }),
    db.moodEntry.findMany({ where: w, orderBy: { occurredAt: "asc" } }),
    db.progressPhoto.findMany({ where: w, include: { media: true } }),
    db.moment.findMany({ where: w }),
    db.journalEntry.findMany({ where: w, orderBy: { createdAt: "asc" } }),
    db.prayerEntry.findMany({ where: w }),
    db.bibleReading.findMany({ where: w }),
    db.gratitudeEntry.findMany({ where: w }),
    db.habit.findMany({ where: { userId, archivedAt: null }, orderBy: { sortOrder: "asc" }, include: { completions: { where: { localDate: d } } } }),
    db.measurementEntry.findMany({ where: w }),
    db.milestone.findMany({ where: { userId, achievedOn: d } }),
  ]);
  const daily = dailyWeights(weights.map((x) => ({ localDate: date, occurredAt: x.occurredAt, weightGrams: x.weightGrams })));
  const n = sumNutrients(foods);
  const dueHabits = habits.filter((h) => habitDueOn(h, date));
  const sleepMinutes = sleep.length ? sleep.reduce((a, s) => a + s.durationMin, 0) : null;
  const stats: DayStats = {
    weightGrams: daily[0]?.grams ?? null,
    weighIns: weights.length,
    ...n,
    foodEntries: foods.length,
    hasEstimates: foods.some((f) => f.source !== "MANUAL"),
    waterMl: water.reduce((a, x) => a + x.amountMl, 0),
    steps: activities.reduce((a, x) => a + (x.steps ?? 0), 0),
    distanceM: activities.reduce((a, x) => a + (x.distanceM ?? 0), 0),
    activeMinutes: activities.reduce((a, x) => a + (x.activeMinutes ?? 0), 0),
    exerciseMinutes: workouts.reduce((a, x) => a + (x.durationMin ?? 0), 0) + activities.filter((x) => x.activityType !== "steps").reduce((a, x) => a + (x.durationMin ?? 0), 0),
    workouts: workouts.length,
    sleepMinutes,
    sleepQuality: sleep.find((s) => s.quality != null)?.quality ?? null,
    habitsDue: dueHabits.length,
    habitsDone: dueHabits.filter((h) => h.completions.length > 0).length,
  };
  return { date, stats, weights, foods, water, activities, workouts, sleep, health, mood, photos, moments, journals, prayers, bible, gratitude, habits: dueHabits, measurements, milestones };
}

export type GatheredDay = Awaited<ReturnType<typeof gatherDay>>;

/** Latest weight on or before a date (for "current weight"). */
export async function latestWeight(userId: string, onOrBefore?: LocalDate) {
  return db.weightEntry.findFirst({
    where: { userId, ...(onOrBefore ? { localDate: { lte: dbDate(onOrBefore) } } : {}) },
    orderBy: [{ localDate: "desc" }, { occurredAt: "asc" }],
  });
}

/** Daily weight series (earliest weigh-in per day) for a range. */
export async function weightHistory(userId: string, from?: LocalDate, to?: LocalDate) {
  const rows = await db.weightEntry.findMany({
    where: { userId, ...(from || to ? { localDate: { ...(from ? { gte: dbDate(from) } : {}), ...(to ? { lte: dbDate(to) } : {}) } } : {}) },
    orderBy: [{ localDate: "asc" }, { occurredAt: "asc" }],
    select: { localDate: true, occurredAt: true, weightGrams: true },
  });
  return dailyWeights(rows.map((r) => ({ localDate: fromDbDate(r.localDate), occurredAt: r.occurredAt, weightGrams: r.weightGrams })));
}
