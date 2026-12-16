// Read helpers for the operation pages (owner-scoped).
import { db } from "../db";
import { fromDbDate, operationDay, type LocalDate } from "@/shared/dates";
import { fromGrams, round } from "@/shared/units";
import { progressSummary } from "@/shared/calculations";
import type { TrackerPrefs } from "./context";
import { weightHistory } from "./day";
import { milestoneStatuses } from "./operations";

export type Operation = NonNullable<Awaited<ReturnType<typeof db.operation.findFirst>>>;

/** Form defaults in the person's own units. */
export function operationDefaults(op: Operation, prefs: TrackerPrefs): Record<string, string> {
  const wu = prefs.weightUnit;
  const s = (x: number | null | undefined) => (x == null ? "" : String(x));
  return {
    name: op.name, description: op.description ?? "", motivation: op.motivation ?? "",
    startDate: fromDbDate(op.startDate), targetDate: op.targetDate ? fromDbDate(op.targetDate) : "",
    startWeight: String(round(fromGrams(op.startWeightGrams, wu), 1)), goalWeight: op.goalWeightGrams ? String(round(fromGrams(op.goalWeightGrams, wu), 1)) : "",
    goalCalories: s(op.goalCalories), goalProteinG: s(op.goalProteinG), goalCarbsG: s(op.goalCarbsG), goalFatG: s(op.goalFatG), goalFiberG: s(op.goalFiberG),
    goalWater: op.goalWaterMl == null ? "" : String(Math.round(prefs.volumeUnit === "OZ" ? op.goalWaterMl / 29.5735 : op.goalWaterMl)),
    goalSteps: s(op.goalSteps), goalSleepHours: op.goalSleepMinutes ? String(op.goalSleepMinutes / 60) : "", goalActiveMinutes: s(op.goalActiveMinutes),
    goalExerciseMinutes: s(op.goalExerciseMinutes), goalWorkoutsPerWeek: s(op.goalWorkoutsPerWeek), faithGoals: op.faithGoals ?? "", familyGoals: op.familyGoals ?? "",
  };
}

/**
 * Everything derived from the operation's current settings: recalculated on every read, so a new
 * start date, starting weight or goal updates the numbers without rewriting any weigh-in.
 */
export async function operationProgress(userId: string, op: Operation, today: LocalDate) {
  const start = fromDbDate(op.startDate);
  const end = op.endDate ? fromDbDate(op.endDate) : today;
  const daily = await weightHistory(userId, start, end);
  const latest = daily.at(-1) ?? null;
  const sum = progressSummary(op.startWeightGrams, latest?.grams ?? null, op.goalWeightGrams);
  const milestones = await db.milestone.findMany({ where: { userId, operationId: op.id }, orderBy: [{ targetWeightGrams: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }] });
  const [missions, completed] = await Promise.all([
    db.dailySummary.count({ where: { operationId: op.id } }),
    db.dailySummary.count({ where: { operationId: op.id, status: "COMPLETED" } }),
  ]);
  return {
    dayNumber: operationDay(start, end < today ? end : today),
    currentGrams: latest?.grams ?? null,
    lostGrams: sum.lostGrams,
    remainingGrams: sum.remainingGrams,
    percentChange: sum.percentChange,
    goalProgress: sum.goalProgress,
    milestones: milestoneStatuses(milestones, daily, op.startWeightGrams).map((m, i) => ({ ...m, description: milestones[i].description })),
    missions, completed, weighIns: daily.length,
  };
}
