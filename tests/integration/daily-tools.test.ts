// Fasting, journal, milestones and progress photos: privacy by default, real data only.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import sharp from "sharp";
import { db } from "@/lib/db";
import { loadUser, type AuthUser } from "@/lib/auth/core";
import { saveOperation } from "@/lib/tracking/operations";
import { saveEntry } from "@/lib/tracking/entries";
import { startFast, endFast, activeFast, updateFast } from "@/lib/tracking/fasting";
import { saveJournal, journalToArticleDraft } from "@/lib/tracking/journal";
import { detectWeightMilestones, setMilestonePublic } from "@/lib/tracking/milestones";
import { processImage } from "@/lib/media";
import { weightMilestoneRules } from "@/shared/metrics";
import { addDays, todayIn } from "@/shared/dates";
import { resetDb } from "./helpers";

let uid: string;
let user: AuthUser;
const today = todayIn("America/Chicago");
const start = addDays(today, -20);

beforeAll(async () => {
  uid = (await resetDb()).id;
  user = (await loadUser(uid))!;
  await saveOperation(uid, { name: "Operation UnChunk", startDate: start, startWeight: "324", goalWeight: "180" });
});
afterAll(async () => { await db.$disconnect(); });

describe("fasting", () => {
  it("logs start/end, allows one active fast, and rejects impossible times", async () => {
    const t0 = new Date(Date.now() - 14 * 3600_000);
    const f = await startFast(uid, t0, "water only");
    await expect(startFast(uid, new Date())).rejects.toThrow(/already in progress/);
    await expect(endFast(uid, f.id, new Date(t0.getTime() - 1000))).rejects.toThrow(/after the start/);
    await expect(endFast(uid, f.id, new Date(Date.now() + 3600_000))).rejects.toThrow(/future/);
    await endFast(uid, f.id, new Date());
    expect(await activeFast(uid)).toBeNull();
    await updateFast(uid, f.id, { startedAt: t0, endedAt: new Date(t0.getTime() + 12 * 3600_000), notes: "edited" });
    expect((await db.fastingPeriod.findUniqueOrThrow({ where: { id: f.id } })).notes).toBe("edited");
  });
});

describe("journal", () => {
  it("is private; an article is only ever a draft with the chosen sections", async () => {
    const id = await saveJournal(uid, { date: today, energy: "4", mood: "3", victories: "Walked with the kids", notes: "Private: talk to doctor about knee", faithReflection: "Philippians 4:13" });
    await expect(saveJournal(uid, { date: addDays(today, 1), victories: "x" })).rejects.toThrow(/future/);
    await expect(saveJournal(uid, { date: today, mood: "9" })).rejects.toThrow();
    expect(await db.article.count()).toBe(0);
    const articleId = await journalToArticleDraft(user, id, ["victories", "faithReflection"]);
    const a = await db.article.findUniqueOrThrow({ where: { id: articleId } });
    expect(a.status).toBe("DRAFT");
    const body = JSON.stringify(a.body);
    expect(body).toContain("Walked with the kids");
    expect(body).not.toContain("knee");
    // Refreshing while a draft updates the same article.
    expect(await journalToArticleDraft(user, id, ["victories"])).toBe(articleId);
  });
});

describe("milestones", () => {
  it("default rules match the plan and never include health-metric or fasting goals", () => {
    const keys = weightMilestoneRules(324, 180).map((r) => r.key);
    expect(keys).toEqual(expect.arrayContaining(["lost:5", "lost:10", "under:300", "lost:25", "lost:50", "under:250", "lost:75", "lost:100", "under:200", "goal"]));
    expect(keys.some((k) => /keto|gluc|fast|calor/i.test(k))).toBe(false);
  });

  it("dates milestones from recorded weigh-ins and follows corrections", async () => {
    await saveEntry(uid, "weight", { date: addDays(start, 1), time: "07:00", weight: "321" });
    const w2 = await saveEntry(uid, "weight", { date: addDays(start, 5), time: "07:00", weight: "318.5" });
    await detectWeightMilestones(uid);
    const five = await db.milestone.findFirstOrThrow({ where: { userId: uid, ruleKey: "lost:5" } });
    expect(five.achievedOn?.toISOString().slice(0, 10)).toBe(addDays(start, 5));
    expect((await db.milestone.findFirstOrThrow({ where: { userId: uid, ruleKey: "lost:10" } })).achievedOn).toBeNull();
    // Correct the weigh-in: the milestone is no longer reached.
    await saveEntry(uid, "weight", { date: addDays(start, 5), time: "07:00", weight: "320" }, w2);
    await detectWeightMilestones(uid);
    expect((await db.milestone.findFirstOrThrow({ where: { userId: uid, ruleKey: "lost:5" } })).achievedOn).toBeNull();
    // Running again never duplicates.
    await detectWeightMilestones(uid);
    expect(await db.milestone.count({ where: { userId: uid, ruleKey: "lost:5" } })).toBe(1);
  });

  it("is private until explicitly shared, and only achieved milestones can be shared", async () => {
    const pending = await db.milestone.findFirstOrThrow({ where: { userId: uid, ruleKey: "goal" } });
    expect(await setMilestonePublic(user, pending.id, true)).toBe(false);
    const m = await db.milestone.create({ data: { userId: uid, kind: "CUSTOM", title: "Hiked with the kids", achievedOn: new Date(`${today}T00:00:00Z`) } });
    expect(await db.publicMilestone.count({ where: { sourceId: m.id } })).toBe(0);
    expect(await setMilestonePublic(user, m.id, true)).toBe(true);
    expect(await db.publicMilestone.count({ where: { sourceId: m.id, revokedAt: null } })).toBe(1);
    await setMilestonePublic(user, m.id, false);
    expect(await db.publicMilestone.count({ where: { sourceId: m.id, revokedAt: null } })).toBe(0);
  });
});

describe("photos", () => {
  it("strips EXIF and GPS location metadata on upload", async () => {
    const withGps = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#888" } })
      .jpeg()
      .withExif({ IFD0: { Make: "TestCam", Model: "X" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "36/1 10/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "86/1 47/1 0/1" } })
      .toBuffer();
    expect((await sharp(withGps).metadata()).exif).toBeTruthy();
    const out = await processImage(withGps);
    const meta = await sharp(out.buffer).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
  });
});
