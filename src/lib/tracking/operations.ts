import { DASHBOARD_WIDGETS } from "@/shared/widgets";
import { z } from "zod";
import { db } from "../db";
import { dbDate, isLocalDate, isValidTimeZone, fromDbDate, addDays } from "@/shared/dates";
import type { Prisma } from "@/generated/prisma/client";
import { audit } from "../audit";
import { revokePublicCopies } from "../media";
import { toGrams } from "@/shared/units";
import { ValidationError } from "./fields";
import { CATEGORIES } from "@/shared/tracking";

const n = (min: number, max: number) => z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().min(min).max(max).nullable());
const text = (max: number) => z.preprocess((v) => (v == null ? "" : String(v).trim()), z.string().max(max)).transform((s) => s || null);

export const operationSchema = z.object({
  name: z.string().trim().min(1, "Give your operation a name").max(80),
  description: text(2000),
  motivation: text(4000),
  startDate: z.string().refine(isLocalDate, "Choose a start date"),
  startWeight: z.preprocess((v) => Number(v), z.number().min(20, "Enter your starting weight").max(1500)),
  goalWeight: n(20, 1500),
  targetDate: z.preprocess((v) => (v ? String(v) : null), z.string().refine(isLocalDate, "Choose a valid date").nullable()),
  goalCalories: n(0, 10000),
  goalProteinG: n(0, 1000),
  goalCarbsG: n(0, 2000),
  goalFatG: n(0, 1000),
  goalFiberG: n(0, 300),
  goalWater: n(0, 400),
  goalSteps: n(0, 100000),
  goalSleepHours: n(0, 16),
  goalActiveMinutes: n(0, 1440),
  goalExerciseMinutes: n(0, 1440),
  goalWorkoutsPerWeek: n(0, 21),
  faithGoals: text(4000),
  familyGoals: text(4000),
  changeNote: text(500),
});

/** Fields whose changes are recorded in the operation's goal history. */
export const TRACKED_FIELDS: Record<string, string> = {
  name: "Name", startDate: "Start date", startWeightGrams: "Starting weight", goalWeightGrams: "Goal weight", targetDate: "Target date",
  goalCalories: "Calorie goal", goalProteinG: "Protein goal", goalCarbsG: "Carb goal", goalFatG: "Fat goal", goalFiberG: "Fiber goal",
  goalWaterMl: "Water goal", goalSteps: "Step goal", goalSleepMinutes: "Sleep goal", goalActiveMinutes: "Active-minutes goal",
  goalExerciseMinutes: "Exercise goal", goalWorkoutsPerWeek: "Workouts per week", faithGoals: "Faith goals", familyGoals: "Family goals", status: "Status",
};

type OpRow = NonNullable<Awaited<ReturnType<typeof db.operation.findFirst>>>;
const jsonVal = (v: unknown) => (v instanceof Date ? fromDbDate(v) : v ?? null);

export async function saveOperation(userId: string, raw: Record<string, unknown>, id?: string | null): Promise<{ id: string; renumbered: number; changed: string[] }> {
  const p = operationSchema.safeParse(raw);
  if (!p.success) throw new ValidationError({ [String(p.error.issues[0].path[0])]: p.error.issues[0].message });
  const v = p.data;
  if (v.targetDate && v.targetDate <= v.startDate) throw new ValidationError({ targetDate: "The target date must be after the start date." });
  const prefs = await db.userPreference.findUniqueOrThrow({ where: { userId } });
  const wu = prefs.weightUnit;
  const int = (x: number | null) => (x == null ? null : Math.round(x));
  const data = {
    name: v.name,
    description: v.description,
    motivation: v.motivation,
    startDate: dbDate(v.startDate),
    startWeightGrams: toGrams(v.startWeight, wu),
    goalWeightGrams: v.goalWeight == null ? null : toGrams(v.goalWeight, wu),
    targetDate: v.targetDate ? dbDate(v.targetDate) : null,
    goalCalories: int(v.goalCalories),
    goalProteinG: int(v.goalProteinG),
    goalCarbsG: int(v.goalCarbsG),
    goalFatG: int(v.goalFatG),
    goalFiberG: int(v.goalFiberG),
    goalWaterMl: v.goalWater == null ? null : Math.round(prefs.volumeUnit === "OZ" ? v.goalWater * 29.5735 : v.goalWater),
    goalSteps: int(v.goalSteps),
    goalSleepMinutes: v.goalSleepHours == null ? null : Math.round(v.goalSleepHours * 60),
    goalActiveMinutes: int(v.goalActiveMinutes),
    goalExerciseMinutes: int(v.goalExerciseMinutes),
    goalWorkoutsPerWeek: int(v.goalWorkoutsPerWeek),
    faithGoals: v.faithGoals,
    familyGoals: v.familyGoals,
  };
  if (id) {
    const prev = await db.operation.findFirst({ where: { id, userId } });
    if (!prev) throw new ValidationError({ _: "Operation not found." });
    // A new start date may not leave existing daily missions before Day 1.
    if (data.startDate.getTime() !== prev.startDate.getTime()) {
      const earlier = await db.dailySummary.findFirst({ where: { operationId: id, localDate: { lt: data.startDate } }, orderBy: { localDate: "asc" } });
      if (earlier) throw new ValidationError({ startDate: `You have a daily mission on ${fromDbDate(earlier.localDate)}, before this start date. Choose ${fromDbDate(earlier.localDate)} or earlier, or move that mission first.` });
      if (prev.endDate && data.startDate > prev.endDate) throw new ValidationError({ startDate: "The start date must be before the operation's end date." });
    }
    const changed = Object.keys(TRACKED_FIELDS).filter((k) => k in data && JSON.stringify(jsonVal((prev as Record<string, unknown>)[k])) !== JSON.stringify(jsonVal((data as Record<string, unknown>)[k])));
    const renumbered = await db.$transaction(async (tx) => {
      await tx.operation.update({ where: { id }, data });
      if (changed.length) {
        await tx.operationChange.createMany({ data: changed.map((k) => ({ operationId: id, userId, field: k, fromValue: jsonVal((prev as Record<string, unknown>)[k]) as never, toValue: jsonVal((data as Record<string, unknown>)[k]) as never, note: v.changeNote })) });
      }
      return changed.includes("startDate") ? renumberDays(tx, id, data.startDate) : 0;
    });
    if (changed.length) await audit(userId, "operation.updated", "Operation", id, { fields: changed });
    return { id, renumbered, changed };
  }
  // Starting a new operation keeps history: the current operation is completed, never deleted.
  const newId = await db.$transaction(async (tx) => {
    await tx.operation.updateMany({ where: { userId, status: { in: ["ACTIVE", "PAUSED"] } }, data: { status: "COMPLETED", endDate: dbDate(addDays(v.startDate, -1)), completedAt: new Date(), pausedAt: null } });
    const op = await tx.operation.create({ data: { ...data, userId, status: "ACTIVE" } });
    await tx.operationChange.create({ data: { operationId: op.id, userId, field: "status", fromValue: null as never, toValue: "ACTIVE", note: "Operation started" } });
    return op.id;
  });
  await audit(userId, "operation.created", "Operation", newId);
  return { id: newId, renumbered: 0, changed: [] };
}

/** Recalculate private day numbers from the start date. Tracking entries are never touched. */
async function renumberDays(tx: Prisma.TransactionClient, operationId: string, startDate: Date) {
  return tx.$executeRaw`UPDATE "DailySummary" SET "dayNumber" = ("localDate" - ${startDate}::date) + 1, "updatedAt" = now() WHERE "operationId" = ${operationId}`;
}

// ── Status management ──
export type OperationAction = "pause" | "resume" | "complete" | "reopen" | "archive" | "unarchive";
const ALLOWED: Record<OperationAction, OpRow["status"][]> = {
  pause: ["ACTIVE"], resume: ["PAUSED"], complete: ["ACTIVE", "PAUSED"], reopen: ["COMPLETED", "ARCHIVED"], archive: ["COMPLETED"], unarchive: ["ARCHIVED"],
};

export async function changeOperationStatus(userId: string, id: string, action: OperationAction, opts: { endDate?: string; today: string; note?: string }) {
  const op = await db.operation.findFirst({ where: { id, userId } });
  if (!op) throw new ValidationError({ _: "Operation not found." });
  if (!ALLOWED[action].includes(op.status)) throw new ValidationError({ _: `A ${op.status.toLowerCase()} operation can't be ${action === "reopen" ? "reopened" : `${action}d`}.` });
  const now = new Date();
  let data: Prisma.OperationUpdateInput = {};
  const extra: Prisma.PrismaPromise<unknown>[] = [];
  switch (action) {
    case "pause": data = { status: "PAUSED", pausedAt: now }; break;
    case "resume": data = { status: "ACTIVE", pausedAt: null }; break;
    case "complete": {
      const end = opts.endDate && isLocalDate(opts.endDate) ? opts.endDate : opts.today;
      if (end < fromDbDate(op.startDate)) throw new ValidationError({ endDate: "The end date can't be before the start date." });
      data = { status: "COMPLETED", endDate: dbDate(end), completedAt: now, pausedAt: null };
      break;
    }
    case "reopen":
      // Only one current operation: whichever is current now is completed (its history stays).
      extra.push(db.operation.updateMany({ where: { userId, id: { not: id }, status: { in: ["ACTIVE", "PAUSED"] } }, data: { status: "COMPLETED", completedAt: now, pausedAt: null } }));
      data = { status: "ACTIVE", endDate: null, completedAt: null, archivedAt: null };
      break;
    case "archive": data = { status: "ARCHIVED", archivedAt: now }; break;
    case "unarchive": data = { status: "COMPLETED", archivedAt: null }; break;
  }
  const to = (data as { status: string }).status;
  await db.$transaction([
    ...extra,
    db.operation.update({ where: { id }, data }),
    db.operationChange.create({ data: { operationId: id, userId, field: "status", fromValue: op.status, toValue: to, note: opts.note || null } }),
  ]);
  await audit(userId, `operation.${action}`, "Operation", id);
}

/** Back-compat for the old "Make active" button. */
export async function reactivateOperation(userId: string, id: string, today: string) {
  return changeOperationStatus(userId, id, "reopen", { today });
}

/**
 * Permanently delete an operation and its mission records (daily missions, goal history,
 * operation milestones, public snapshots). Weigh-ins, meals and other tracking entries belong to
 * the person, not the operation, and are kept. Published mission logs are unpublished (kept as
 * articles in the admin) so no public page is left pointing at deleted data.
 */
export async function deleteOperation(userId: string, id: string, confirmName: string) {
  const op = await db.operation.findFirst({ where: { id, userId } });
  if (!op) throw new ValidationError({ _: "Operation not found." });
  if (confirmName.trim() !== op.name) throw new ValidationError({ confirm: `Type the operation name exactly ("${op.name}") to confirm.` });
  const summaries = await db.dailySummary.findMany({ where: { operationId: id }, select: { id: true, articleId: true } });
  const published = await db.publishedDay.findMany({ where: { operationId: id }, select: { photoIds: true } });
  const photoSources = await db.mediaAsset.findMany({ where: { id: { in: published.flatMap((p) => p.photoIds) } }, select: { sourceId: true } });
  for (const s of photoSources) if (s.sourceId) await revokePublicCopies(s.sourceId, userId);
  const milestones = await db.milestone.findMany({ where: { operationId: id, userId }, select: { id: true } });
  const articleIds = summaries.map((s) => s.articleId).filter((x): x is string => !!x);
  await db.$transaction([
    db.publishingJob.updateMany({ where: { entityType: "DailySummary", entityId: { in: summaries.map((s) => s.id) }, status: "PENDING" }, data: { status: "CANCELLED" } }),
    db.article.updateMany({ where: { id: { in: articleIds }, status: { in: ["PUBLISHED", "SCHEDULED"] } }, data: { status: "UNPUBLISHED", scheduledAt: null } }),
    db.publicMilestone.updateMany({ where: { sourceId: { in: milestones.map((m) => m.id) }, revokedAt: null }, data: { revokedAt: new Date() } }),
    db.publishedOperation.deleteMany({ where: { operationId: id } }),
    db.milestone.deleteMany({ where: { operationId: id, userId } }),
    db.operation.delete({ where: { id } }), // cascades daily missions, public day snapshots and goal history
  ]);
  await audit(userId, "operation.deleted", "Operation", id, { missions: summaries.length, unpublishedArticles: articleIds.length });
  return { missions: summaries.length, articles: articleIds.length };
}

// ── Derived progress (always computed from current settings, never stored) ──
export interface MilestoneStatus { id: string; title: string; targetWeightGrams: number | null; achievedOn: string | null; reachedOn: string | null; }

/** Weight milestones count as reached on the first day the daily weigh-in hits the target. */
export function milestoneStatuses(
  milestones: { id: string; title: string; kind: string; targetWeightGrams: number | null; achievedOn: Date | null }[],
  daily: { date: string; grams: number }[],
  startWeightGrams: number,
): MilestoneStatus[] {
  return milestones.map((m) => {
    let reachedOn: string | null = null;
    if (m.kind === "WEIGHT" && m.targetWeightGrams != null) {
      const losing = m.targetWeightGrams <= startWeightGrams;
      reachedOn = daily.find((d) => (losing ? d.grams <= m.targetWeightGrams! : d.grams >= m.targetWeightGrams!))?.date ?? null;
    }
    return { id: m.id, title: m.title, targetWeightGrams: m.targetWeightGrams, achievedOn: m.achievedOn ? fromDbDate(m.achievedOn) : null, reachedOn };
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
