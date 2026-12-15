// Private progress reports over any date range. Reports stay private until converted into
// public content through the publishing workflow.
import { db } from "../db";
import { dbDate, eachDay, daysBetween, fromDbDate, type LocalDate, addDays, startOfWeek, startOfMonth, endOfMonth } from "@/shared/dates";
import { dailyWeights, averageBy, sumNutrients } from "@/shared/calculations";

export async function buildReport(userId: string, from: LocalDate, to: LocalDate) {
  const range = { gte: dbDate(from), lte: dbDate(to) };
  const w = { userId, localDate: range };
  const [weights, foods, water, activities, workouts, sleep, habits, completions, moments, milestones, photos, journals, measurements] = await Promise.all([
    db.weightEntry.findMany({ where: w, orderBy: [{ localDate: "asc" }, { occurredAt: "asc" }] }),
    db.foodEntry.findMany({ where: w }),
    db.waterEntry.findMany({ where: w }),
    db.activityEntry.findMany({ where: w }),
    db.workout.findMany({ where: w }),
    db.sleepEntry.findMany({ where: w }),
    db.habit.findMany({ where: { userId, archivedAt: null } }),
    db.habitCompletion.findMany({ where: { habit: { userId }, localDate: range } }),
    db.moment.findMany({ where: w, orderBy: { localDate: "asc" } }),
    db.milestone.findMany({ where: { userId, achievedOn: range } }),
    db.progressPhoto.count({ where: w }),
    db.journalEntry.findMany({ where: w, orderBy: { localDate: "asc" }, select: { localDate: true, title: true, prompt: true, kind: true } }),
    db.measurementEntry.findMany({ where: w, orderBy: { localDate: "asc" } }),
  ]);
  const daily = dailyWeights(weights.map((x) => ({ localDate: fromDbDate(x.localDate), occurredAt: x.occurredAt, weightGrams: x.weightGrams })));
  const days = daysBetween(from, to) + 1;
  const byDay = <T extends { localDate: Date }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) m.set(fromDbDate(r.localDate), [...(m.get(fromDbDate(r.localDate)) ?? []), r]);
    return m;
  };
  const foodDays = byDay(foods), waterDays = byDay(water), actDays = byDay(activities);
  const nutritionPerDay = [...foodDays.values()].map((f) => sumNutrients(f));
  const waterPerDay = [...waterDays.values()].map((x) => x.reduce((a, b) => a + b.amountMl, 0));
  const stepsPerDay = [...actDays.values()].map((x) => x.reduce((a, b) => a + (b.steps ?? 0), 0)).filter((s) => s > 0);
  const measurementChanges: { type: string; start: number; end: number }[] = [];
  const mt = new Map<string, number[]>();
  for (const m of measurements) mt.set(m.type, [...(mt.get(m.type) ?? []), Number(m.value)]);
  for (const [type, v] of mt) if (v.length > 1) measurementChanges.push({ type, start: v[0], end: v[v.length - 1] });
  return {
    from, to, days,
    weight: {
      start: daily[0]?.grams ?? null, end: daily.at(-1)?.grams ?? null, change: daily.length > 1 ? daily.at(-1)!.grams - daily[0].grams : null,
      average: averageBy(daily, (d) => d.grams), low: daily.length ? Math.min(...daily.map((d) => d.grams)) : null, weighIns: daily.length, series: daily,
    },
    nutrition: {
      daysLogged: foodDays.size, avgCalories: averageBy(nutritionPerDay, (n) => n.calories), avgProtein: averageBy(nutritionPerDay, (n) => n.proteinG),
      avgCarbs: averageBy(nutritionPerDay, (n) => n.carbsG), avgFat: averageBy(nutritionPerDay, (n) => n.fatG),
    },
    water: { daysLogged: waterDays.size, avgMl: averageBy(waterPerDay, (x) => x) },
    activity: { avgSteps: averageBy(stepsPerDay, (x) => x), totalSteps: stepsPerDay.reduce((a, b) => a + b, 0), activeMinutes: activities.reduce((a, b) => a + (b.activeMinutes ?? 0), 0), familyActivities: activities.filter((a) => a.isFamily).length },
    exercise: { workouts: workouts.length, minutes: workouts.reduce((a, b) => a + (b.durationMin ?? 0), 0) + activities.filter((a) => a.activityType !== "steps").reduce((a, b) => a + (b.durationMin ?? 0), 0) },
    sleep: { nights: sleep.length, avgMinutes: averageBy(sleep, (s) => s.durationMin), avgQuality: averageBy(sleep, (s) => s.quality) },
    habits: { active: habits.length, completions: completions.length },
    moments: moments.map((m) => ({ id: m.id, kind: m.kind, title: m.title, date: fromDbDate(m.localDate) })),
    milestones: milestones.map((m) => ({ id: m.id, title: m.title, date: m.achievedOn ? fromDbDate(m.achievedOn) : null })),
    photos,
    reflections: journals.map((j) => ({ date: fromDbDate(j.localDate), title: j.title || j.prompt || "Journal entry" })),
    measurementChanges,
  };
}
export type Report = Awaited<ReturnType<typeof buildReport>>;

export function periodRange(period: "WEEKLY" | "MONTHLY" | "ANNUAL", anchor: LocalDate): { from: LocalDate; to: LocalDate } {
  if (period === "WEEKLY") { const f = startOfWeek(anchor); return { from: f, to: addDays(f, 6) }; }
  if (period === "MONTHLY") return { from: startOfMonth(anchor), to: endOfMonth(anchor) };
  return { from: `${anchor.slice(0, 4)}-01-01`, to: `${anchor.slice(0, 4)}-12-31` };
}

export { eachDay };
