// Fasting log: start, end, notes, history. Deliberately no streaks, targets, badges or "longest fast"
// records, and no encouragement to extend a fast.
import { db } from "../db";
import { ValidationError } from "./fields";

const MAX_NOTES = 2000;

export async function activeFast(userId: string) {
  return db.fastingPeriod.findFirst({ where: { userId, endedAt: null }, orderBy: { startedAt: "desc" } });
}

export async function listFasts(userId: string, take = 30) {
  return db.fastingPeriod.findMany({ where: { userId }, orderBy: { startedAt: "desc" }, take });
}

function check(startedAt: Date, endedAt: Date | null, now = new Date()) {
  const errors: Record<string, string> = {};
  if (Number.isNaN(startedAt.getTime())) errors.start = "Enter a valid start time.";
  else if (startedAt.getTime() > now.getTime() + 60_000) errors.start = "The start can't be in the future.";
  if (endedAt) {
    if (Number.isNaN(endedAt.getTime())) errors.end = "Enter a valid end time.";
    else if (endedAt.getTime() > now.getTime() + 60_000) errors.end = "The end can't be in the future.";
    else if (endedAt <= startedAt) errors.end = "The end must be after the start.";
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

export async function startFast(userId: string, startedAt: Date, notes?: string | null) {
  check(startedAt, null);
  if (await activeFast(userId)) throw new ValidationError({ _: "A fast is already in progress. End it first." });
  return db.fastingPeriod.create({ data: { userId, startedAt, notes: notes?.slice(0, MAX_NOTES) || null } });
}

export async function endFast(userId: string, id: string, endedAt: Date, notes?: string | null) {
  const f = await db.fastingPeriod.findFirst({ where: { id, userId } });
  if (!f) throw new ValidationError({ _: "That fast wasn't found." });
  check(f.startedAt, endedAt);
  return db.fastingPeriod.update({ where: { id }, data: { endedAt, ...(notes != null ? { notes: notes.slice(0, MAX_NOTES) || null } : {}) } });
}

export async function updateFast(userId: string, id: string, data: { startedAt: Date; endedAt: Date | null; notes: string | null }) {
  const f = await db.fastingPeriod.findFirst({ where: { id, userId } });
  if (!f) throw new ValidationError({ _: "That fast wasn't found." });
  check(data.startedAt, data.endedAt);
  if (!data.endedAt) {
    const other = await db.fastingPeriod.findFirst({ where: { userId, endedAt: null, id: { not: id } } });
    if (other) throw new ValidationError({ end: "Another fast is in progress, so this one needs an end time." });
  }
  return db.fastingPeriod.update({ where: { id }, data: { startedAt: data.startedAt, endedAt: data.endedAt, notes: data.notes?.slice(0, MAX_NOTES) || null } });
}

export async function deleteFast(userId: string, id: string) {
  await db.fastingPeriod.deleteMany({ where: { id, userId } });
}

/** "14 h 05 min" — a plain duration, nothing more. */
export function formatDuration(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`;
}
