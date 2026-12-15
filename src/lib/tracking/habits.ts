import { z } from "zod";
import { db } from "../db";
import { dbDate, isLocalDate, addDays, type LocalDate } from "@/shared/dates";
import { habitDueOn } from "@/shared/calculations";
import { ValidationError } from "./fields";
import { getTrackerContext } from "./context";

export const DEFAULT_HABITS = [
  ["Morning weigh-in", "health"], ["Log meals", "health"], ["Drink water", "health"], ["Intentional movement", "health"],
  ["Daily prayer", "faith"], ["Bible reading", "faith"], ["Gratitude", "faith"], ["Intentional family time", "family"], ["Daily reflection", "growth"],
] as const;

const habitSchema = z.object({
  name: z.string().trim().min(1, "Name your habit").max(80),
  category: z.string().max(30).default("general"),
  frequency: z.enum(["DAILY", "WEEKLY", "CUSTOM"]),
  daysOfWeek: z.array(z.coerce.number().int().min(0).max(6)).default([]),
  timesPerWeek: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(1).max(7).nullable()),
  reminderTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
});

export async function saveHabit(userId: string, raw: unknown, id?: string | null) {
  const p = habitSchema.safeParse(raw);
  if (!p.success) throw new ValidationError({ [String(p.error.issues[0].path[0])]: p.error.issues[0].message });
  const v = p.data;
  if (v.frequency === "CUSTOM" && !v.daysOfWeek.length) throw new ValidationError({ daysOfWeek: "Pick at least one day." });
  const data = { ...v, reminderTime: v.reminderTime || null };
  if (id) {
    if (!(await db.habit.updateMany({ where: { id, userId }, data })).count) throw new ValidationError({ _: "Habit not found." });
    return id;
  }
  const max = await db.habit.aggregate({ where: { userId }, _max: { sortOrder: true } });
  return (await db.habit.create({ data: { ...data, userId, sortOrder: (max._max.sortOrder ?? 0) + 1 } })).id;
}

export async function toggleHabit(userId: string, habitId: string, date: LocalDate) {
  if (!isLocalDate(date)) throw new ValidationError({ date: "Invalid date" });
  const ctx = await getTrackerContext(userId);
  if (date > ctx.today) throw new ValidationError({ date: "Can't complete future days." });
  const h = await db.habit.findFirst({ where: { id: habitId, userId } });
  if (!h) throw new ValidationError({ _: "Habit not found." });
  const existing = await db.habitCompletion.findUnique({ where: { habitId_localDate: { habitId, localDate: dbDate(date) } } });
  if (existing) await db.habitCompletion.delete({ where: { id: existing.id } });
  else await db.habitCompletion.create({ data: { habitId, localDate: dbDate(date) } });
  return !existing;
}

export async function archiveHabit(userId: string, id: string, archived = true) {
  await db.habit.updateMany({ where: { id, userId }, data: { archivedAt: archived ? new Date() : null } });
}

export async function addDefaultHabits(userId: string) {
  const existing = await db.habit.count({ where: { userId } });
  if (existing) return 0;
  await db.habit.createMany({ data: DEFAULT_HABITS.map(([name, category], i) => ({ userId, name, category, sortOrder: i })) });
  return DEFAULT_HABITS.length;
}

/** Completion history for the last N days — reported neutrally (no streaks, no "failed" days). */
export async function habitHistory(userId: string, today: LocalDate, days = 28) {
  const from = addDays(today, -(days - 1));
  const habits = await db.habit.findMany({ where: { userId, archivedAt: null }, orderBy: { sortOrder: "asc" }, include: { completions: { where: { localDate: { gte: dbDate(from) } } } } });
  return habits.map((h) => {
    const done = new Set(h.completions.map((c) => c.localDate.toISOString().slice(0, 10)));
    const grid: { date: LocalDate; due: boolean; done: boolean }[] = [];
    for (let d = from; d <= today; d = addDays(d, 1)) grid.push({ date: d, due: habitDueOn(h, d), done: done.has(d) });
    return { habit: h, grid, completed: grid.filter((g) => g.done).length };
  });
}
