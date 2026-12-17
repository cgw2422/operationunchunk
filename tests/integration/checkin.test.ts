// Daily check-in + metric reads: optional fields, multiple readings a day, missing data stays
// missing (never zero, never carried forward), duplicate-proof replays, and validation.
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { db } from "@/lib/db";
import { saveCheckIn, parseCheckIn } from "@/lib/tracking/checkin";
import { latestReadings, metricSeries, readingsOn } from "@/lib/tracking/metrics";
import { saveEntry } from "@/lib/tracking/entries";
import { todayIn, addDays } from "@/shared/dates";
import { formatMetric } from "@/shared/metrics";
import { resetDb } from "./helpers";

let uid: string;
let today: string;
const units = { weightUnit: "LB" as const, lengthUnit: "IN" as const, volumeUnit: "OZ" as const };
let n = 0;
const cid = () => `test-client-${Date.now()}-${++n}`;

beforeAll(async () => {
  uid = (await resetDb()).id;
  today = todayIn("America/Chicago");
});
beforeEach(async () => {
  for (const t of ["weightEntry", "healthEntry", "measurementEntry", "waterEntry", "activityEntry", "sleepEntry", "foodEntry", "moodEntry", "journalEntry", "syncReceipt"] as const) await (db[t] as { deleteMany: (a: object) => Promise<unknown> }).deleteMany({ where: { userId: uid } });
});

describe("daily check-in", () => {
  it("saves only the fields that were filled in, each as its own entry", async () => {
    const r = await saveCheckIn(uid, { clientId: cid(), date: today, time: "07:05", values: { weight: "318.4", systolic: "128", diastolic: "82", water: "16", victories: "Walked the creek" }, confirmUnusual: false });
    expect(r.ok).toBe(true);
    expect(r.saved!.map((s) => s.field).sort()).toEqual(["bloodPressure", "journal", "water", "weight"]);
    expect(await db.healthEntry.count({ where: { userId: uid } })).toBe(1);
    expect(await db.sleepEntry.count({ where: { userId: uid } })).toBe(0);
    expect(await db.foodEntry.count({ where: { userId: uid } })).toBe(0);
    const w = await db.weightEntry.findFirstOrThrow({ where: { userId: uid } });
    expect(Math.round(w.weightGrams / 453.59237 * 10) / 10).toBe(318.4);
  });

  it("replaying the same client id never creates duplicates", async () => {
    const id = cid();
    const input = { clientId: id, date: today, time: "07:05", values: { glucose: "104", ketones: "1.2" }, confirmUnusual: false };
    const a = await saveCheckIn(uid, input);
    const b = await saveCheckIn(uid, input);
    const [c, d] = await Promise.all([saveCheckIn(uid, input), saveCheckIn(uid, input)]);
    expect(a.ok).toBe(true);
    for (const x of [b, c, d]) expect(x.duplicate).toBe(true);
    expect(await db.healthEntry.count({ where: { userId: uid } })).toBe(2);
  });

  it("requires both blood pressure numbers and blocks impossible values without blocking unusual ones", () => {
    expect(parseCheckIn({ systolic: "130" }, units).errors.diastolic).toMatch(/both/);
    expect(parseCheckIn({ systolic: "80", diastolic: "90" }, units).errors.systolic).toMatch(/higher/);
    expect(parseCheckIn({ weight: "3184" }, units).errors.weight).toMatch(/between/);
    expect(parseCheckIn({ glucose: "abc" }, units).errors.glucose).toMatch(/number/);
    expect(parseCheckIn({ glucose: "45", ketones: "6.5", restingHeartRate: "41" }, units).errors).toEqual({});
    expect(parseCheckIn({ protein: "120" }, units).errors.calories).toBeTruthy();
  });

  it("asks to confirm a weight far from the last weigh-in, then saves it", async () => {
    await saveCheckIn(uid, { clientId: cid(), date: addDays(today, -1), time: "07:00", values: { weight: "320" }, confirmUnusual: false });
    const r = await saveCheckIn(uid, { clientId: cid(), date: today, time: "07:00", values: { weight: "290" }, confirmUnusual: false });
    expect(r.ok).toBe(false);
    expect(r.confirm?.weight).toMatch(/30 lb/);
    expect(await db.weightEntry.count({ where: { userId: uid } })).toBe(1);
    const ok = await saveCheckIn(uid, { clientId: cid(), date: today, time: "07:00", values: { weight: "290" }, confirmUnusual: true });
    expect(ok.ok).toBe(true);
  });

  it("rejects future dates and empty submissions", async () => {
    expect((await saveCheckIn(uid, { clientId: cid(), date: addDays(today, 1), time: "07:00", values: { weight: "300" }, confirmUnusual: false })).errors?.date).toBeTruthy();
    expect((await saveCheckIn(uid, { clientId: cid(), date: today, time: "07:00", values: {}, confirmUnusual: false })).ok).toBe(false);
  });
});

describe("metric reads", () => {
  it("each metric keeps its own latest date; never-recorded metrics are null", async () => {
    const d3 = addDays(today, -3);
    await saveCheckIn(uid, { clientId: cid(), date: d3, time: "07:00", values: { ketones: "0.8" }, confirmUnusual: false });
    await saveCheckIn(uid, { clientId: cid(), date: today, time: "07:00", values: { weight: "318", systolic: "126", diastolic: "80" }, confirmUnusual: false });
    const r = await latestReadings(uid, 170.18);
    expect(r.weight?.localDate).toBe(today);
    expect(r.bloodPressure?.localDate).toBe(today);
    expect(r.ketones?.localDate).toBe(d3);
    expect(r.ketones?.value).toBe(0.8);
    expect(r.glucose).toBeNull();
    expect(r.sleep).toBeNull();
    expect(r.bmi?.value).toBeCloseTo(49.8, 1);
    expect(formatMetric("bloodPressure", r.bloodPressure!.value, units)).toBe("126/80");
    // Nothing was carried into today's record for ketones.
    const on = await readingsOn(uid, today, 170.18);
    expect(on.ketones).toBeNull();
    expect(on.weight).not.toBeNull();
  });

  it("keeps multiple readings of the same metric on one day, and only real days in daily series", async () => {
    await saveCheckIn(uid, { clientId: cid(), date: today, time: "07:00", values: { systolic: "140", diastolic: "90" }, confirmUnusual: false });
    await saveCheckIn(uid, { clientId: cid(), date: today, time: "19:00", values: { systolic: "124", diastolic: "79" }, confirmUnusual: false });
    const bp = await metricSeries(uid, "bloodPressure");
    expect(bp).toHaveLength(2);
    expect((await latestReadings(uid)).bloodPressure?.value).toEqual({ systolic: 124, diastolic: 79, pulse: null });
    await saveCheckIn(uid, { clientId: cid(), date: addDays(today, -5), time: "08:00", values: { water: "16" }, confirmUnusual: false });
    await saveCheckIn(uid, { clientId: cid(), date: today, time: "08:00", values: { water: "16" }, confirmUnusual: false });
    await saveCheckIn(uid, { clientId: cid(), date: today, time: "12:00", values: { water: "20" }, confirmUnusual: false });
    const water = await metricSeries(uid, "water", { from: addDays(today, -6), to: today });
    expect(water.map((w) => w.localDate)).toEqual([addDays(today, -5), today]);
    expect(Math.round(water[1].value as number / 29.5735)).toBe(36);
  });

  it("glucose entered in mmol/L is shown in mg/dL; ketones from the normal entry form are read too", async () => {
    await saveEntry(uid, "health", { kind: "BLOOD_GLUCOSE", value: "5.5", unit: "mmol/L", date: today, time: "06:00" });
    await saveEntry(uid, "health", { kind: "BLOOD_KETONES", ketones: "1.4", date: today, time: "06:05" });
    const r = await latestReadings(uid);
    expect(r.glucose?.value).toBe(99);
    expect(r.ketones?.value).toBe(1.4);
  });
});
