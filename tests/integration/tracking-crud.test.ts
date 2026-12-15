// Functional audit: every tracking type can be created, read, listed, edited and deleted through the
// same code paths the app's forms use. Values are generated from each type's field definitions.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import { deleteEntry, entryDefaults, getEntry, listEntries, saveEntry } from "@/lib/tracking/entries";
import { saveOperation } from "@/lib/tracking/operations";
import { saveHabit, toggleHabit, archiveHabit } from "@/lib/tracking/habits";
import { saveFoodEntry, deleteFoodEntry, saveFood } from "@/lib/tracking/nutrition";
import { saveWorkout, deleteWorkout, workoutHistory } from "@/lib/tracking/workouts";
import { gatherDay } from "@/lib/tracking/day";
import { ENTRY_TYPES, type EntryField, type EntryKind } from "@/shared/tracking";
import { resetDb } from "./helpers";

let uid: string;
const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

function valueFor(f: EntryField, variant: 0 | 1): string | null {
  switch (f.type) {
    case "select": return f.options?.[variant % (f.options?.length ?? 1)]?.value ?? null;
    case "toggle": return variant ? "on" : "";
    case "rating": return String(variant ? 4 : 3);
    case "text": case "textarea":
      if (/url|link/i.test(f.name)) return variant ? "https://example.com/edited" : "https://example.com/clip";
      return variant ? `Edited ${f.name}` : `Test ${f.name}`;
    case "date": return day;
    case "time": return "07:30";
    case "datetime": return null;
    default: {
      const min = f.min ?? 0, max = f.max ?? 1000;
      const v = Math.min(max, Math.max(min, min + (max - min) * (variant ? 0.02 : 0.01)));
      const decimals = f.step != null && f.step < 1 ? 1 : 0;
      return String(Math.max(min || 1, Number(v.toFixed(decimals))));
    }
  }
}

function rawFor(kind: EntryKind, variant: 0 | 1): Record<string, string> {
  const raw: Record<string, string> = { date: day, time: "07:30" };
  const fields = ENTRY_TYPES[kind].fields;
  for (const f of fields.filter((x) => !x.showIf)) {
    const v = valueFor(f, variant);
    if (v != null) raw[f.name] = v;
  }
  // Fill dependent fields the way the form would once their controlling field is set.
  for (const f of fields.filter((x) => x.showIf && x.showIf.in.includes(raw[x.showIf.field]))) {
    const v = valueFor(f, variant);
    if (v != null) raw[f.name] = v;
  }
  return raw;
}

beforeAll(async () => {
  uid = (await resetDb()).id;
  await saveOperation(uid, { name: "Test operation", startDate: day, startWeight: "280", goalWeight: "200" });
});
afterAll(async () => { await db.$disconnect(); });

describe("tracking CRUD for every entry type", () => {
  it.each(Object.keys(ENTRY_TYPES) as EntryKind[])("%s", async (kind) => {
    const id = await saveEntry(uid, kind, rawFor(kind, 0));
    expect(await getEntry(uid, kind, id)).not.toBeNull();
    expect((await listEntries(uid, kind)).map((r) => r.id)).toContain(id);
    const before = await entryDefaults(uid, kind, id);
    expect(before).not.toBeNull();
    await saveEntry(uid, kind, rawFor(kind, 1), id);
    const after = await entryDefaults(uid, kind, id);
    expect(after).not.toEqual(before);
    expect(await deleteEntry(uid, kind, id)).toBe(true);
    expect(await getEntry(uid, kind, id)).toBeNull();
  });
});

describe("other trackers", () => {
  it("foods: saved food, food entry create/edit/delete, totals in the day summary", async () => {
    const foodId = await saveFood(uid, { name: "Greek yogurt", servingSize: "1", servingUnit: "cup", calories: "150", proteinG: "20", carbsG: "8", fatG: "4" });
    expect(foodId).toBeTruthy();
    const id = await saveFoodEntry(uid, { date: day, mealCategory: "BREAKFAST", name: "Eggs", calories: "210", proteinG: "18" });
    await saveFoodEntry(uid, { date: day, mealCategory: "BREAKFAST", name: "Eggs", calories: "280", proteinG: "24" }, id);
    const d = await gatherDay(uid, day);
    expect(JSON.stringify(d)).toContain("280");
    expect(await deleteFoodEntry(uid, id)).toBe(true);
  });

  it("habits: create, check off, uncheck, archive", async () => {
    const id = await saveHabit(uid, { name: "Walk after dinner", frequency: "DAILY" });
    expect(await toggleHabit(uid, id, day)).toBe(true);
    expect(await toggleHabit(uid, id, day)).toBe(false);
    await archiveHabit(uid, id);
    expect((await db.habit.findUniqueOrThrow({ where: { id } })).archivedAt).not.toBeNull();
  });

  it("workouts: create with sets, edit, delete", async () => {
    const input = { date: day, name: "Upper body", workoutType: "STRENGTH", exercises: [{ name: "Push-ups", sets: [{ reps: 10 }, { reps: 8 }] }] };
    const id = await saveWorkout(uid, input);
    expect((await workoutHistory(uid)).map((w) => w.id)).toContain(id);
    await saveWorkout(uid, { ...input, name: "Upper body (edited)" }, id);
    expect((await db.workout.findUniqueOrThrow({ where: { id } })).name).toBe("Upper body (edited)");
    await deleteWorkout(uid, id);
    expect(await db.workout.count({ where: { id } })).toBe(0);
  });
});
