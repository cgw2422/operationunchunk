// Daily check-in: one submission → individual timestamped entries in the normal tracking tables.
//
// * Every field is optional; only fields that were filled in are saved (nothing is zero-filled
//   or copied from earlier days).
// * Each submission carries a client-generated id. A SyncReceipt makes it idempotent, so an
//   offline replay, a double tap or a retried request never creates duplicate entries.
// * Validation blocks impossible values; values that are possible but unusual (a weight far
//   from the last weigh-in) only ask for confirmation.
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { audit } from "../audit";
import { getTrackerContext } from "./context";
import { dbDate, instantFromLocal, isLocalDate, addDays, fromDbDate } from "@/shared/dates";
import { toCm, toGrams, toMl, fromGrams, round } from "@/shared/units";

export const CHECKIN_FIELDS = ["weight", "waist", "systolic", "diastolic", "glucose", "ketones", "restingHeartRate", "sleepHours", "steps", "water", "calories", "protein", "energy", "mood", "feeling", "challenges", "victories", "notes"] as const;
export type CheckInField = (typeof CHECKIN_FIELDS)[number];
const TEXT_FIELDS: CheckInField[] = ["feeling", "challenges", "victories", "notes"];

export const checkInSchema = z.object({
  clientId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  date: z.string().refine(isLocalDate, "Choose a valid date."),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a valid time."),
  values: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).default({}),
  /** The owner confirmed unusual-but-possible values. */
  confirmUnusual: z.boolean().default(false),
});
export type CheckInInput = z.infer<typeof checkInSchema>;

export interface CheckInResult {
  ok: boolean;
  duplicate?: boolean;
  saved?: { field: string; kind: string; id: string }[];
  errors?: Record<string, string>;
  confirm?: Record<string, string>;
}

/** Display-unit limits. Wide enough for legitimate unusual readings; blocks typos like 3245 lb. */
function limits(weightUnit: "LB" | "KG", lengthUnit: "IN" | "CM", volumeUnit: "OZ" | "ML") {
  return {
    weight: weightUnit === "LB" ? [50, 1000] : [23, 455],
    waist: lengthUnit === "IN" ? [10, 120] : [25, 305],
    systolic: [50, 300], diastolic: [20, 200], glucose: [10, 1000], ketones: [0, 20], restingHeartRate: [20, 250],
    sleepHours: [0, 24], steps: [0, 200000], water: volumeUnit === "OZ" ? [1, 500] : [30, 15000],
    calories: [0, 20000], protein: [0, 1000], energy: [1, 5], mood: [1, 5],
  } as Record<string, [number, number]>;
}
const INTEGER: CheckInField[] = ["systolic", "diastolic", "restingHeartRate", "steps", "calories", "energy", "mood"];
const LABEL: Record<string, string> = { weight: "Weight", waist: "Waist", systolic: "Systolic", diastolic: "Diastolic", glucose: "Glucose", ketones: "Ketones", restingHeartRate: "Resting heart rate", sleepHours: "Sleep", steps: "Steps", water: "Water", calories: "Calories", protein: "Protein", energy: "Energy", mood: "Mood" };

export function parseCheckIn(values: Record<string, unknown>, units: { weightUnit: "LB" | "KG"; lengthUnit: "IN" | "CM"; volumeUnit: "OZ" | "ML" }) {
  const nums: Partial<Record<CheckInField, number>> = {};
  const texts: Partial<Record<CheckInField, string>> = {};
  const errors: Record<string, string> = {};
  const L = limits(units.weightUnit, units.lengthUnit, units.volumeUnit);
  for (const f of CHECKIN_FIELDS) {
    const raw = values[f];
    if (raw == null || String(raw).trim() === "") continue;
    if (TEXT_FIELDS.includes(f)) {
      const t = String(raw).trim();
      if (t.length > 5000) errors[f] = "That's too long (5,000 characters max).";
      else texts[f] = t;
      continue;
    }
    const n = Number(String(raw).replace(/,/g, "").trim());
    const [min, max] = L[f];
    if (!Number.isFinite(n)) errors[f] = `${LABEL[f]} must be a number.`;
    else if (n < min || n > max) errors[f] = `${LABEL[f]} must be between ${min.toLocaleString()} and ${max.toLocaleString()}.`;
    else if (INTEGER.includes(f) && !Number.isInteger(n)) errors[f] = `${LABEL[f]} must be a whole number.`;
    else nums[f] = n;
  }
  if ((nums.systolic != null) !== (nums.diastolic != null)) errors[nums.systolic != null ? "diastolic" : "systolic"] = "Enter both systolic and diastolic for a blood pressure reading.";
  else if (nums.systolic != null && nums.diastolic != null && nums.systolic <= nums.diastolic) errors.systolic = "Systolic (top number) should be higher than diastolic.";
  if (nums.protein != null && nums.calories == null) errors.calories = "Enter calories with protein (they're saved together as one food-log entry).";
  return { nums, texts, errors };
}

export async function saveCheckIn(userId: string, input: CheckInInput): Promise<CheckInResult> {
  const prior = await db.syncReceipt.findUnique({ where: { userId_clientId: { userId, clientId: input.clientId } } });
  if (prior) return { ...(prior.result as unknown as CheckInResult), duplicate: true };

  const ctx = await getTrackerContext(userId);
  const { prefs, today } = ctx;
  if (input.date > today) return { ok: false, errors: { date: "Check-ins can't be dated in the future." } };
  const { nums, texts, errors } = parseCheckIn(input.values, prefs);
  if (Object.keys(errors).length) return { ok: false, errors };
  if (!Object.keys(nums).length && !Object.keys(texts).length) return { ok: false, errors: { _: "Fill in at least one measurement or note." } };

  // Unusual but possible: ask once, never block.
  if (!input.confirmUnusual && nums.weight != null) {
    const last = await db.weightEntry.findFirst({ where: { userId, localDate: { gte: dbDate(addDays(input.date, -30)), lte: dbDate(input.date) } }, orderBy: { occurredAt: "desc" } });
    if (last) {
      const lastDisplay = round(fromGrams(last.weightGrams, prefs.weightUnit), 1);
      const diff = Math.abs(nums.weight - lastDisplay);
      const threshold = prefs.weightUnit === "LB" ? 15 : 7;
      if (diff >= threshold) return { ok: false, confirm: { weight: `That's ${round(diff, 1)} ${prefs.weightUnit === "LB" ? "lb" : "kg"} from your weigh-in on ${fromDbDate(last.localDate)} (${lastDisplay}). Save it anyway?` } };
    }
  }

  const localDate = dbDate(input.date);
  const occurredAt = instantFromLocal(input.date, input.time, prefs.timezone);
  const saved: { field: string; kind: string; id: string }[] = [];
  try {
    await db.$transaction(async (tx) => {
      // Claim the client id first: a concurrent duplicate fails here and creates nothing.
      const receipt = await tx.syncReceipt.create({ data: { userId, clientId: input.clientId, kind: "checkin" } });
      const add = (field: string, kind: string, id: string) => saved.push({ field, kind, id });
      if (nums.weight != null) add("weight", "weight", (await tx.weightEntry.create({ data: { userId, localDate, occurredAt, weightGrams: toGrams(nums.weight, prefs.weightUnit) } })).id);
      if (nums.waist != null) add("waist", "measurement", (await tx.measurementEntry.create({ data: { userId, localDate, occurredAt, type: "waist", value: round(toCm(nums.waist, prefs.lengthUnit), 2) } })).id);
      if (nums.systolic != null && nums.diastolic != null) add("bloodPressure", "health", (await tx.healthEntry.create({ data: { userId, localDate, occurredAt, kind: "BLOOD_PRESSURE", systolic: nums.systolic, diastolic: nums.diastolic } })).id);
      if (nums.glucose != null) add("glucose", "health", (await tx.healthEntry.create({ data: { userId, localDate, occurredAt, kind: "BLOOD_GLUCOSE", value: nums.glucose, unit: "mg/dL" } })).id);
      if (nums.ketones != null) add("ketones", "health", (await tx.healthEntry.create({ data: { userId, localDate, occurredAt, kind: "BLOOD_KETONES", value: nums.ketones, unit: "mmol/L" } })).id);
      if (nums.restingHeartRate != null) add("restingHeartRate", "health", (await tx.healthEntry.create({ data: { userId, localDate, occurredAt, kind: "RESTING_HEART_RATE", pulse: nums.restingHeartRate } })).id);
      if (nums.sleepHours != null) add("sleep", "sleep", (await tx.sleepEntry.create({ data: { userId, localDate, durationMin: Math.round(nums.sleepHours * 60) } })).id);
      if (nums.steps != null) add("steps", "activity", (await tx.activityEntry.create({ data: { userId, localDate, occurredAt, activityType: "steps", steps: nums.steps } })).id);
      if (nums.water != null) add("water", "water", (await tx.waterEntry.create({ data: { userId, localDate, occurredAt, amountMl: toMl(nums.water, prefs.volumeUnit) } })).id);
      if (nums.calories != null) add("calories", "food", (await tx.foodEntry.create({ data: { userId, localDate, occurredAt, mealCategory: "Daily check-in", name: "Check-in total", calories: nums.calories, proteinG: nums.protein ?? 0, notes: nums.protein == null ? "Calories only (protein not entered)" : null } })).id);
      if (nums.energy != null || nums.mood != null) add("mood", "mood", (await tx.moodEntry.create({ data: { userId, localDate, occurredAt, energy: nums.energy ?? null, mood: nums.mood ?? null } })).id);
      if (Object.keys(texts).length) {
        add("journal", "journal", (await tx.journalEntry.create({
          data: { userId, localDate, kind: "DAILY", title: "Daily check-in", content: "", feeling: texts.feeling ?? null, challenges: texts.challenges ?? null, victories: texts.victories ?? null, notes: texts.notes ?? null, mood: nums.mood ?? null, energy: nums.energy ?? null },
        })).id);
      }
      await tx.syncReceipt.update({ where: { id: receipt.id }, data: { result: { ok: true, saved } as unknown as Prisma.InputJsonValue } });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const r = await db.syncReceipt.findUnique({ where: { userId_clientId: { userId, clientId: input.clientId } } });
      return { ...((r?.result ?? { ok: true }) as unknown as CheckInResult), duplicate: true };
    }
    throw e;
  }
  // Fields only, never values: audit logs must not contain health data.
  await audit(userId, "tracking.checkin", "SyncReceipt", input.clientId, { fields: saved.map((s) => s.field), date: input.date });
  return { ok: true, saved };
}
