import { DASHBOARD_WIDGETS } from "@/shared/widgets";
import { z } from "zod";
import { db } from "../db";
import { dbDate, isLocalDate, isValidTimeZone } from "@/shared/dates";
import { toGrams } from "@/shared/units";
import { ValidationError } from "./fields";
import { CATEGORIES } from "@/shared/tracking";

const n = (min: number, max: number) => z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().min(min).max(max).nullable());

export const operationSchema = z.object({
  name: z.string().trim().min(1).max(80),
  startDate: z.string().refine(isLocalDate, "Choose a start date"),
  startWeight: z.preprocess((v) => Number(v), z.number().min(20, "Enter your starting weight").max(1500)),
  goalWeight: n(20, 1500),
  goalCalories: n(0, 10000),
  goalProteinG: n(0, 1000),
  goalWater: n(0, 400),
  goalSteps: n(0, 100000),
  goalSleepHours: n(0, 16),
  goalActiveMinutes: n(0, 1440),
});

export async function saveOperation(userId: string, raw: Record<string, unknown>, id?: string | null) {
  const p = operationSchema.safeParse(raw);
  if (!p.success) throw new ValidationError({ [String(p.error.issues[0].path[0])]: p.error.issues[0].message });
  const v = p.data;
  const prefs = await db.userPreference.findUniqueOrThrow({ where: { userId } });
  const wu = prefs.weightUnit;
  const data = {
    name: v.name,
    startDate: dbDate(v.startDate),
    startWeightGrams: toGrams(v.startWeight, wu),
    goalWeightGrams: v.goalWeight == null ? null : toGrams(v.goalWeight, wu),
    goalCalories: v.goalCalories == null ? null : Math.round(v.goalCalories),
    goalProteinG: v.goalProteinG == null ? null : Math.round(v.goalProteinG),
    goalWaterMl: v.goalWater == null ? null : Math.round(prefs.volumeUnit === "OZ" ? v.goalWater * 29.5735 : v.goalWater),
    goalSteps: v.goalSteps == null ? null : Math.round(v.goalSteps),
    goalSleepMinutes: v.goalSleepHours == null ? null : Math.round(v.goalSleepHours * 60),
    goalActiveMinutes: v.goalActiveMinutes == null ? null : Math.round(v.goalActiveMinutes),
  };
  if (id) {
    if (!(await db.operation.updateMany({ where: { id, userId }, data })).count) throw new ValidationError({ _: "Operation not found." });
    return id;
  }
  // Starting a new operation keeps history: previous active operations are marked completed, never deleted.
  return db.$transaction(async (tx) => {
    await tx.operation.updateMany({ where: { userId, status: "ACTIVE" }, data: { status: "COMPLETED", endDate: dbDate(v.startDate) } });
    return (await tx.operation.create({ data: { ...data, userId, status: "ACTIVE" } })).id;
  });
}

const prefsSchema = z.object({
  timezone: z.string().refine(isValidTimeZone, "Unknown time zone"),
  weightUnit: z.enum(["LB", "KG"]),
  lengthUnit: z.enum(["IN", "CM"]),
  volumeUnit: z.enum(["OZ", "ML"]),
  disabledCategories: z.array(z.enum(CATEGORIES.map((c) => c.key) as [string, ...string[]])).default([]),
  mealCategories: z.array(z.string().trim().min(1).max(30)).min(1).max(12),
  waterPresets: z.array(z.number().positive().max(5000)).max(8),
  showBmi: z.boolean(),
  height: z.number().positive().max(300).nullable(),
});

export async function savePreferences(userId: string, raw: unknown) {
  const p = prefsSchema.safeParse(raw);
  if (!p.success) throw new ValidationError({ [String(p.error.issues[0].path[0])]: p.error.issues[0].message });
  const v = p.data;
  await db.userPreference.update({
    where: { userId },
    data: {
      timezone: v.timezone, weightUnit: v.weightUnit, lengthUnit: v.lengthUnit, volumeUnit: v.volumeUnit, disabledCategories: v.disabledCategories,
      mealCategories: v.mealCategories, waterPresetsMl: v.waterPresets.map((x) => Math.round(v.volumeUnit === "OZ" ? x * 29.5735 : x)), showBmi: v.showBmi,
      heightCm: v.height == null ? null : v.lengthUnit === "IN" ? v.height * 2.54 : v.height,
    },
  });
}

export async function saveDashboardWidgets(userId: string, widgets: string[]) {
  const known = new Set(DASHBOARD_WIDGETS.map((w) => w.key));
  const clean = [...new Set(widgets.filter((w) => known.has(w)))];
  // An empty list means "defaults", so keep at least the mission card.
  await db.userPreference.update({ where: { userId }, data: { dashboardWidgets: clean.length ? clean : ["mission"] } });
}

export async function reactivateOperation(userId: string, id: string) {
  await db.$transaction([
    db.operation.updateMany({ where: { userId, status: "ACTIVE" }, data: { status: "COMPLETED" } }),
    db.operation.updateMany({ where: { id, userId }, data: { status: "ACTIVE", endDate: null } }),
  ]);
}
