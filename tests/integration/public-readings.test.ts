// Public readings: nothing private becomes public without explicit approval, visibility is enforced on
// every public read, approvals recompute values server-side, and revoking/unpublishing removes them.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import { loadUser, type AuthUser } from "@/lib/auth/core";
import { saveOperation } from "@/lib/tracking/operations";
import { saveEntry } from "@/lib/tracking/entries";
import { saveCheckIn } from "@/lib/tracking/checkin";
import { approveReadings, revokePublicReading, shareCandidates } from "@/lib/tracking/public-readings";
import { publicLatest, publicSeries, getUnchunkDashboard } from "@/lib/public/readings";
import * as mission from "@/lib/mission";
import { addDays, todayIn } from "@/shared/dates";
import { readPublicMetrics, serializePublicMetrics } from "@/shared/metrics";
import { resetDb } from "./helpers";

let uid: string;
let user: AuthUser;
const today = todayIn("America/Chicago");
const start = addDays(today, -6);
let n = 0;
const cid = () => `pr-client-${Date.now()}-${++n}`;

async function setVis(patch: Record<string, Partial<{ public: boolean; chart: boolean; date: boolean }>>) {
  const p = await db.userPreference.findUnique({ where: { userId: uid }, select: { publicMetrics: true } });
  const v = readPublicMetrics(p?.publicMetrics);
  for (const [k, x] of Object.entries(patch)) Object.assign(v.metrics[k as keyof typeof v.metrics], x);
  const json = serializePublicMetrics(v) as object;
  await db.userPreference.upsert({ where: { userId: uid }, create: { userId: uid, publicMetrics: json }, update: { publicMetrics: json } });
}

beforeAll(async () => {
  uid = (await resetDb()).id;
  user = (await loadUser(uid))!;
  await db.userPreference.upsert({ where: { userId: uid }, create: { userId: uid, heightCm: 170.18, timezone: "America/Chicago" }, update: { heightCm: 170.18, timezone: "America/Chicago" } });
  await saveOperation(uid, { name: "Operation UnChunk", startDate: start, startWeight: "324", goalWeight: "180" });
  await saveCheckIn(uid, { clientId: cid(), date: addDays(start, 1), time: "07:00", values: { weight: "322", glucose: "104" }, confirmUnusual: false });
  await saveCheckIn(uid, { clientId: cid(), date: addDays(start, 3), time: "07:00", values: { weight: "320.5", systolic: "128", diastolic: "82" }, confirmUnusual: false });
});
afterAll(async () => { await db.$disconnect(); });

const keyOf = async (metric: string) => (await shareCandidates(uid)).find((c) => c.metric === metric)!.latest!.sourceKey;

describe("public readings", () => {
  it("nothing recorded privately is public before approval", async () => {
    const l = await publicLatest();
    expect(Object.values(l).every((v) => v == null)).toBe(true);
    expect(await publicSeries("weight")).toEqual([]);
  });

  it("refuses to publish a private metric (health metrics are private by default)", async () => {
    await expect(approveReadings(user, [await keyOf("glucose")])).rejects.toThrow(/private/);
    expect(await db.publicReading.count({ where: { userId: uid, metric: "glucose" } })).toBe(0);
  });

  it("approves the server-side value with its own date, and the dashboard calculates from it", async () => {
    expect(await approveReadings(user, [await keyOf("weight")])).toBe(1);
    const l = await publicLatest();
    expect(l.weight?.localDate).toBe(addDays(start, 3));
    expect(Math.round((l.weight!.value as number) / 453.59237 * 10) / 10).toBe(320.5);
    const d = (await getUnchunkDashboard())!;
    expect(Math.round(d.lostGrams! / 453.59237 * 10) / 10).toBe(3.5);
    expect(d.missionComplete).toBeCloseTo(3.5 / 144, 3);
    expect(d.readings.glucose).toBeNull(); // never approved
    expect(d.readings.bmi).toBeNull(); // BMI is private by default
  });

  it("ignores forged or foreign source keys", async () => {
    const other = await db.user.create({ data: { email: "other@example.test", name: "Other", passwordHash: "x" } });
    const e = await db.healthEntry.create({ data: { userId: other.id, kind: "BLOOD_GLUCOSE", localDate: new Date(`${today}T00:00:00Z`), occurredAt: new Date(), value: 99, unit: "mg/dL" } });
    await setVis({ glucose: { public: true, chart: true } });
    expect(await approveReadings(user, [`glucose:${e.id}`, "day:2026-01-01:weight", "nonsense"])).toBe(0);
  });

  it("visibility is enforced on every read: dates can be hidden, and private metrics vanish immediately", async () => {
    await approveReadings(user, [await keyOf("glucose")]);
    expect((await publicLatest()).glucose?.value).toBe(104);
    await setVis({ glucose: { date: false } });
    expect((await publicLatest()).glucose?.localDate).toBeNull();
    await setVis({ glucose: { public: false } });
    expect((await publicLatest()).glucose).toBeNull();
    expect(await publicSeries("glucose")).toEqual([]);
  });

  it("BMI is derived from public weight and never public while weight is private", async () => {
    await setVis({ bmi: { public: true, chart: true } });
    expect((await publicLatest()).bmi?.value).toBeCloseTo(50.2, 0);
    await setVis({ weight: { public: false } });
    const l = await publicLatest();
    expect(l.weight).toBeNull();
    expect(l.bmi).toBeNull();
    expect(await publicSeries("bmi")).toEqual([]);
    await setVis({ weight: { public: true } });
  });

  it("revoking removes a reading from the public dashboard", async () => {
    const r = await db.publicReading.findFirstOrThrow({ where: { userId: uid, metric: "weight", revokedAt: null } });
    expect(await revokePublicReading(user, r.id)).toBe(true);
    expect((await publicLatest()).weight).toBeNull();
  });

  it("mission approval publishes only the selected daily totals, and unpublishing revokes them", async () => {
    const date = addDays(start, 4);
    await saveEntry(uid, "weight", { date, time: "07:00", weight: "319" });
    await saveEntry(uid, "water", { date, time: "09:00", amount: "64" });
    await mission.completeDay(uid, date);
    await mission.saveDraft(uid, date, { stats: ["weight", "water"], log: { title: "Day five" } });
    await mission.generateMissionLog(user, date);
    await mission.approveDay(user, date, null);
    const keys = (await db.publicReading.findMany({ where: { userId: uid, summaryId: { not: null }, revokedAt: null } })).map((r) => r.sourceKey).sort();
    expect(keys).toEqual([`day:${date}:water`, `day:${date}:weight`]);
    expect((await publicLatest()).weight?.localDate).toBe(date);

    await mission.saveDraft(uid, date, { stats: ["weight"], log: { title: "Day five" } });
    await mission.approveDay(user, date, null);
    expect(await db.publicReading.count({ where: { userId: uid, sourceKey: `day:${date}:water`, revokedAt: null } })).toBe(0);

    await mission.unpublishDay(user, date);
    expect(await db.publicReading.count({ where: { userId: uid, summaryId: { not: null }, revokedAt: null } })).toBe(0);
  });

  it("charts contain only recorded days", async () => {
    await approveReadings(user, [await keyOf("weight")]);
    const pts = await publicSeries("weight");
    expect(pts.every((p) => typeof p.value === "number" && p.value > 0)).toBe(true);
    expect(new Set(pts.map((p) => p.localDate)).size).toBe(pts.length);
  });
});
