// Owner-scoped CRUD for simple tracking entries. Every query includes userId — there is no
// code path that reads or writes another user's private records.
import { db } from "../db";
import { ENTRY_TYPES, type EntryKind } from "@/shared/tracking";
import { parseFields, parseWhen, toData, toFormDefaults, ValidationError } from "./fields";
import { getTrackerContext } from "./context";
import { dbDate, type LocalDate } from "@/shared/dates";

type Delegate = {
  create(args: { data: Record<string, unknown> }): Promise<{ id: string }>;
  updateMany(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
  deleteMany(args: { where: Record<string, unknown> }): Promise<{ count: number }>;
  findFirst(args: { where: Record<string, unknown> }): Promise<Record<string, unknown> | null>;
  findMany(args: Record<string, unknown>): Promise<Record<string, unknown>[]>;
};

export function delegate(kind: EntryKind): Delegate {
  const m: Record<EntryKind, unknown> = {
    weight: db.weightEntry,
    measurement: db.measurementEntry,
    water: db.waterEntry,
    activity: db.activityEntry,
    sleep: db.sleepEntry,
    health: db.healthEntry,
    mood: db.moodEntry,
    gratitude: db.gratitudeEntry,
    prayer: db.prayerEntry,
    bible: db.bibleReading,
    journal: db.journalEntry,
    moment: db.moment,
    milestone: db.milestone,
  };
  return m[kind] as Delegate;
}

export function isEntryKind(k: string): k is EntryKind {
  return k in ENTRY_TYPES;
}

export async function saveEntry(userId: string, kind: EntryKind, raw: Record<string, string>, id?: string | null) {
  const ctx = await getTrackerContext(userId);
  const def = ENTRY_TYPES[kind];
  const values = parseFields(kind, raw, ctx.prefs);
  const when = parseWhen(raw, ctx.prefs, ctx.today, def.dated === "datetime");
  const data = toData(kind, values, when, ctx.prefs);
  if (kind === "milestone" && ctx.operation) data.operationId = ctx.operation.id;
  const d = delegate(kind);
  if (id) {
    const r = await d.updateMany({ where: { id, userId }, data });
    if (r.count === 0) throw new ValidationError({ _: "Entry not found." });
    return id;
  }
  const created = await d.create({ data: { ...data, userId } });
  return created.id;
}

export async function deleteEntry(userId: string, kind: EntryKind, id: string) {
  const r = await delegate(kind).deleteMany({ where: { id, userId } });
  return r.count > 0;
}

export async function getEntry(userId: string, kind: EntryKind, id: string) {
  return delegate(kind).findFirst({ where: { id, userId } });
}

export async function entryDefaults(userId: string, kind: EntryKind, id: string) {
  const ctx = await getTrackerContext(userId);
  const row = await getEntry(userId, kind, id);
  return row ? toFormDefaults(kind, row, ctx.prefs) : null;
}

export async function listEntries(userId: string, kind: EntryKind, opts: { from?: LocalDate; to?: LocalDate; take?: number; skip?: number } = {}) {
  const dateField = kind === "milestone" ? "createdAt" : "localDate";
  const where: Record<string, unknown> = { userId };
  if (kind !== "milestone" && (opts.from || opts.to)) where.localDate = { ...(opts.from ? { gte: dbDate(opts.from) } : {}), ...(opts.to ? { lte: dbDate(opts.to) } : {}) };
  const hasOccurred = ENTRY_TYPES[kind].dated === "datetime";
  return delegate(kind).findMany({
    where,
    orderBy: hasOccurred ? [{ localDate: "desc" }, { occurredAt: "desc" }] : [{ [dateField]: "desc" }, { createdAt: "desc" }],
    take: opts.take ?? 100,
    skip: opts.skip ?? 0,
  });
}
