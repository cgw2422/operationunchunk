import { cache } from "react";
import { db } from "../db";
import { fromDbDate, todayIn, operationDay, type LocalDate } from "@/shared/dates";
import type { Category } from "@/shared/tracking";

export interface TrackerPrefs {
  timezone: string;
  weightUnit: "LB" | "KG";
  lengthUnit: "IN" | "CM";
  volumeUnit: "OZ" | "ML";
  disabledCategories: Category[];
  dashboardWidgets: string[];
  mealCategories: string[];
  waterPresetsMl: number[];
  showBmi: boolean;
  heightCm: number | null;
}

export async function getPrefs(userId: string): Promise<TrackerPrefs> {
  const p = await db.userPreference.upsert({ where: { userId }, create: { userId }, update: {} });
  return {
    timezone: p.timezone,
    weightUnit: p.weightUnit,
    lengthUnit: p.lengthUnit,
    volumeUnit: p.volumeUnit,
    disabledCategories: p.disabledCategories as Category[],
    dashboardWidgets: p.dashboardWidgets,
    mealCategories: p.mealCategories,
    waterPresetsMl: p.waterPresetsMl,
    showBmi: p.showBmi,
    heightCm: p.heightCm ? Number(p.heightCm) : null,
  };
}

export async function getActiveOperation(userId: string) {
  // The current operation is the active one, or the paused one (paused keeps its dashboard).
  return db.operation.findFirst({ where: { userId, status: { in: ["ACTIVE", "PAUSED"] } }, orderBy: [{ status: "asc" }, { startDate: "desc" }] });
}

export interface TrackerContext {
  userId: string;
  prefs: TrackerPrefs;
  today: LocalDate;
  operation: Awaited<ReturnType<typeof getActiveOperation>>;
  dayNumber: number | null;
}

export const getTrackerContext = cache(async (userId: string): Promise<TrackerContext> => {
  const prefs = await getPrefs(userId);
  const today = todayIn(prefs.timezone);
  const operation = await getActiveOperation(userId);
  return { userId, prefs, today, operation, dayNumber: operation ? operationDay(fromDbDate(operation.startDate), today) : null };
});

export function enabled(prefs: TrackerPrefs, c: Category) {
  return !prefs.disabledCategories.includes(c);
}
