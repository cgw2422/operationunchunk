import { z } from "zod";
import { db } from "../db";
import { dbDate, instantFromLocal, isLocalDate, localTimeOf } from "@/shared/dates";
import { toGrams } from "@/shared/units";
import { getTrackerContext } from "./context";
import { ValidationError } from "./fields";

const n = z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().min(0).max(100000).nullable());
export const workoutSchema = z.object({
  date: z.string().refine(isLocalDate),
  time: z.string().optional(),
  name: z.string().trim().min(1, "Give the workout a name").max(120),
  workoutType: z.string().min(1).max(40),
  durationMin: n,
  notes: z.string().max(5000).optional().nullable(),
  saveAsTemplate: z.boolean().optional(),
  exercises: z.array(z.object({
    name: z.string().trim().min(1).max(120),
    notes: z.string().max(1000).optional().nullable(),
    sets: z.array(z.object({ reps: n, weight: n, distance: n, durationSec: n, restSec: n })).max(50),
  })).max(40),
});
export type WorkoutInput = z.infer<typeof workoutSchema>;

export async function saveWorkout(userId: string, input: unknown, id?: string | null) {
  const p = workoutSchema.safeParse(input);
  if (!p.success) throw new ValidationError({ [String(p.error.issues[0].path[0])]: p.error.issues[0].message });
  const v = p.data;
  const ctx = await getTrackerContext(userId);
  if (v.date > ctx.today) throw new ValidationError({ date: "Entries can't be dated in the future." });
  const u = ctx.prefs.weightUnit;
  const exercises = v.exercises.map((e, i) => ({
    name: e.name, notes: e.notes || null, sortOrder: i,
    sets: { create: e.sets.map((s, j) => ({ setNumber: j + 1, reps: s.reps == null ? null : Math.round(s.reps), weightGrams: s.weight == null ? null : toGrams(s.weight, u), distanceM: s.distance == null ? null : Math.round(u === "LB" ? s.distance * 1609.344 : s.distance * 1000), durationSec: s.durationSec, restSec: s.restSec })) },
  }));
  const data = {
    localDate: dbDate(v.date), occurredAt: instantFromLocal(v.date, v.time || localTimeOf(new Date(), ctx.prefs.timezone), ctx.prefs.timezone),
    name: v.name, workoutType: v.workoutType, durationMin: v.durationMin == null ? null : Math.round(v.durationMin), notes: v.notes || null,
  };
  let workoutId = id ?? null;
  await db.$transaction(async (tx) => {
    if (workoutId) {
      const w = await tx.workout.findFirst({ where: { id: workoutId, userId } });
      if (!w) throw new ValidationError({ _: "Workout not found." });
      await tx.workoutExercise.deleteMany({ where: { workoutId } });
      await tx.workout.update({ where: { id: workoutId }, data: { ...data, exercises: { create: exercises } } });
    } else {
      workoutId = (await tx.workout.create({ data: { ...data, userId, exercises: { create: exercises } } })).id;
    }
    if (v.saveAsTemplate) {
      await tx.workoutTemplate.create({ data: { userId, name: v.name, workoutType: v.workoutType, structure: v.exercises as never } });
    }
  });
  return workoutId!;
}

export async function deleteWorkout(userId: string, id: string) {
  return (await db.workout.deleteMany({ where: { id, userId } })).count > 0;
}

export async function workoutHistory(userId: string, take = 50) {
  return db.workout.findMany({ where: { userId }, orderBy: [{ localDate: "desc" }, { occurredAt: "desc" }], take, include: { exercises: { orderBy: { sortOrder: "asc" }, include: { sets: { orderBy: { setNumber: "asc" } } } } } });
}

export async function allSetsForPRs(userId: string) {
  const rows = await db.workoutSet.findMany({ where: { exercise: { workout: { userId } }, weightGrams: { not: null } }, select: { reps: true, weightGrams: true, exercise: { select: { name: true, workout: { select: { localDate: true } } } } } });
  return rows.map((r) => ({ exercise: r.exercise.name, weightGrams: r.weightGrams, reps: r.reps, date: r.exercise.workout.localDate.toISOString().slice(0, 10) }));
}
