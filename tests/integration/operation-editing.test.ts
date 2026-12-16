// Editing operations and past/published daily missions: history preservation, recalculation,
// approval-gated public updates, stable article URLs and untouched sent newsletters.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import { loadUser, type AuthUser } from "@/lib/auth/core";
import { saveOperation, changeOperationStatus, deleteOperation } from "@/lib/tracking/operations";
import { operationProgress } from "@/lib/tracking/operation-view";
import { getActiveOperation } from "@/lib/tracking/context";
import { saveEntry } from "@/lib/tracking/entries";
import * as mission from "@/lib/mission";
import * as issues from "@/lib/newsletter/issues";
import { makeBlock } from "@/shared/newsletter";
import { addDays, dbDate, todayIn } from "@/shared/dates";
import { resetDb } from "./helpers";

let uid: string;
let user: AuthUser;
let opId: string;
const today = todayIn("America/Chicago");
const start = addDays(today, -10);
const d3 = addDays(start, 2); // day 3
const opRaw = (o: Record<string, string> = {}) => ({ name: "Operation Unchunk", startDate: start, startWeight: "280", goalWeight: "200", ...o });

beforeAll(async () => {
  uid = (await resetDb()).id;
  user = (await loadUser(uid))!;
  opId = (await saveOperation(uid, opRaw())).id;
  for (const [i, w] of [[0, "280"], [2, "276"], [5, "272"], [8, "269.5"]] as const) await saveEntry(uid, "weight", { date: addDays(start, i), time: "07:00", weight: w });
});
afterAll(async () => { await db.$disconnect(); });

async function publish(date: string, title: string) {
  await saveEntry(uid, "water", { date, time: "09:00", amount: "64" });
  await mission.completeDay(uid, date);
  await mission.saveDraft(uid, date, { stats: ["weight", "water"], log: { title, biggestWin: "Walked with Eli" } });
  await mission.generateMissionLog(user, date);
  await mission.approveDay(user, date, null);
  return (await mission.getSummary(uid, date))!;
}

describe("editing an operation", () => {
  it("persists every field and records goal adjustments", async () => {
    const r = await saveOperation(uid, opRaw({
      name: "Operation Unchunk 2027", description: "Year one", motivation: "Be present for my family", goalWeight: "190", targetDate: addDays(start, 365),
      goalCalories: "2200", goalProteinG: "180", goalCarbsG: "150", goalFatG: "70", goalFiberG: "30", goalWater: "100", goalSteps: "8000",
      goalSleepHours: "7.5", goalActiveMinutes: "45", goalExerciseMinutes: "30", goalWorkoutsPerWeek: "4", faithGoals: "Read a chapter a day", familyGoals: "Saturday hikes", changeNote: "Raising the bar",
    }), opId);
    expect(r.changed).toEqual(expect.arrayContaining(["name", "goalWeightGrams", "targetDate", "goalCalories", "faithGoals"]));
    const op = await db.operation.findUniqueOrThrow({ where: { id: opId } });
    expect(op).toMatchObject({ name: "Operation Unchunk 2027", description: "Year one", motivation: "Be present for my family", goalCarbsG: 150, goalWorkoutsPerWeek: 4, goalSleepMinutes: 450, familyGoals: "Saturday hikes" });
    const hist = await db.operationChange.findMany({ where: { operationId: opId, field: "goalWeightGrams" } });
    expect(hist).toHaveLength(1);
    expect(hist[0].note).toBe("Raising the bar");
    expect(Number(hist[0].fromValue)).toBeGreaterThan(Number(hist[0].toValue));
  });

  it("recalculates progress from new settings without touching weigh-ins", async () => {
    const before = await db.weightEntry.findMany({ where: { userId: uid }, orderBy: { localDate: "asc" } });
    const op = await db.operation.findUniqueOrThrow({ where: { id: opId } });
    const a = await operationProgress(uid, op, today);
    await saveOperation(uid, opRaw({ name: op.name, startWeight: "290", goalWeight: "250" }), opId);
    const b = await operationProgress(uid, (await db.operation.findUniqueOrThrow({ where: { id: opId } })), today);
    expect(b.lostGrams).toBeGreaterThan(a.lostGrams!);
    expect(b.goalProgress).not.toBe(a.goalProgress);
    expect(b.remainingGrams).toBeLessThan(a.remainingGrams!);
    const after = await db.weightEntry.findMany({ where: { userId: uid }, orderBy: { localDate: "asc" } });
    expect(after.map((w) => [w.id, w.weightGrams, w.localDate.toISOString()])).toEqual(before.map((w) => [w.id, w.weightGrams, w.localDate.toISOString()]));
  });

  it("derives weight-milestone status from weigh-ins", async () => {
    await db.milestone.create({ data: { userId: uid, operationId: opId, kind: "WEIGHT", title: "Under 275", targetWeightGrams: 124738 } });
    await db.milestone.create({ data: { userId: uid, operationId: opId, kind: "WEIGHT", title: "Under 250", targetWeightGrams: 113398 } });
    const p = await operationProgress(uid, (await db.operation.findUniqueOrThrow({ where: { id: opId } })), today);
    expect(p.milestones.find((m) => m.title === "Under 275")!.reachedOn).toBe(addDays(start, 5));
    expect(p.milestones.find((m) => m.title === "Under 250")!.reachedOn).toBeNull();
  });
});

describe("editing a published mission", () => {
  let slug: string;
  let publishedAt: Date;
  let issueHtml: string;

  it("publishes day 3 and a newsletter is approved from it", async () => {
    const s = await publish(d3, "Rain can't stop the mission");
    const art = await db.article.findUniqueOrThrow({ where: { id: s.articleId! } });
    expect(art.status).toBe("PUBLISHED");
    slug = art.slug; publishedAt = art.publishedAt!;
    const pd = await db.publishedDay.findUniqueOrThrow({ where: { userId_localDate: { userId: uid, localDate: dbDate(d3) } } });
    expect(pd.dayNumber).toBe(3);
    const issue = await issues.createIssue(uid, { missionLogId: art.id });
    await issues.saveIssue(uid, issue.id, { title: "Issue", subject: "Day 3", previewText: null, issueDate: d3, coverImageId: null, blocks: [makeBlock("header"), makeBlock("missionLog", { articleIds: [art.id] })] });
    await issues.approveIssue(uid, issue.id, { confirmReviewed: true });
    await issues.confirmSent(uid, issue.id, { confirmation: "SENT" });
    issueHtml = (await db.newsletterIssue.findUniqueOrThrow({ where: { id: issue.id } })).html!;
    expect(issueHtml).toContain("Rain can");
  });

  it("keeps private corrections private until the update is approved", async () => {
    const w = await db.weightEntry.findFirstOrThrow({ where: { userId: uid, localDate: dbDate(d3) } });
    await saveEntry(uid, "weight", { date: d3, time: "07:00", weight: "275.5" }, w.id);
    await mission.saveDraft(uid, d3, { stats: ["weight", "water"], log: { title: "Rain can't stop the mission", biggestWin: "Walked two miles with Eli" } });
    const pd = await db.publishedDay.findUniqueOrThrow({ where: { userId_localDate: { userId: uid, localDate: dbDate(d3) } } });
    expect(pd.weightGrams).toBe(w.weightGrams); // still the approved value
    const s = (await mission.getSummary(uid, d3))!;
    const { gatherDay } = await import("@/lib/tracking/day");
    const day = await gatherDay(uid, d3);
    const changes = mission.publicChanges(mission.readApproved(s.publishDraft), mission.buildPayload(day, s.dayNumber, mission.readDraft(s.publishDraft)), mission.readDraft(s.publishDraft), { weight: (g) => String(g), volume: (m) => String(m) });
    expect(changes.map((c) => c.label)).toEqual(expect.arrayContaining(["Weight", "Biggest win"]));
    expect(mission.statsDiffer(s.stats, day.stats)).toBe(true);
  });

  it("updates the published mission in place: same URL, revision kept, newsletter unchanged", async () => {
    const s = (await mission.getSummary(uid, d3))!;
    const revs = await db.articleRevision.count({ where: { articleId: s.articleId! } });
    await mission.updatePublishedMission(user, d3, { refreshArticle: true });
    const art = await db.article.findUniqueOrThrow({ where: { id: s.articleId! } });
    expect(art.slug).toBe(slug);
    expect(art.publishedAt!.getTime()).toBe(publishedAt.getTime());
    expect(art.status).toBe("PUBLISHED");
    expect(JSON.stringify(art.body)).toContain("Walked two miles with Eli");
    expect(await db.articleRevision.count({ where: { articleId: art.id } })).toBe(revs + 1);
    const pd = await db.publishedDay.findUniqueOrThrow({ where: { userId_localDate: { userId: uid, localDate: dbDate(d3) } } });
    expect(pd.weightGrams).toBe((await db.weightEntry.findFirstOrThrow({ where: { userId: uid, localDate: dbDate(d3) } })).weightGrams);
    expect(JSON.stringify(pd)).not.toMatch(/prayer|journal|mood/i);
    expect((await db.newsletterIssue.findFirstOrThrow({ where: { status: "SENT" } })).html).toBe(issueHtml);
    expect(await db.publishingApproval.count({ where: { entityType: "DailySummary", entityId: s.id } })).toBe(2);
  });

  it("corrects the mission date; the public snapshot moves only when the update is approved", async () => {
    const to = addDays(d3, 1);
    await saveEntry(uid, "sleep", { date: d3, duration: "420" }).catch(() => null);
    await saveEntry(uid, "gratitude", { date: d3, content: "Family dinner" });
    await mission.moveMissionDate(uid, d3, to, today);
    expect(await db.gratitudeEntry.count({ where: { userId: uid, localDate: dbDate(to) } })).toBe(1);
    expect(await db.sleepEntry.count({ where: { userId: uid, localDate: dbDate(d3) } })).toBe(0);
    expect(await db.weightEntry.count({ where: { userId: uid, localDate: dbDate(d3) } })).toBe(0);
    expect(await db.weightEntry.count({ where: { userId: uid, localDate: dbDate(to) } })).toBe(1);
    const s = (await mission.getSummary(uid, to))!;
    expect(s.dayNumber).toBe(4);
    // Public version unchanged until approval
    expect(await db.publishedDay.count({ where: { userId: uid, localDate: dbDate(d3), revokedAt: null } })).toBe(1);
    await expect(mission.moveMissionDate(uid, to, addDays(today, 1), today)).rejects.toThrow(/future/);
    await mission.updatePublishedMission(user, to, { refreshArticle: false });
    expect(await db.publishedDay.count({ where: { userId: uid, localDate: dbDate(d3) } })).toBe(0);
    const pd = await db.publishedDay.findUniqueOrThrow({ where: { userId_localDate: { userId: uid, localDate: dbDate(to) } } });
    expect(pd.dayNumber).toBe(4);
    const art = await db.article.findUniqueOrThrow({ where: { id: s.articleId! } });
    expect(art.slug).toBe(slug);
    expect(art.dayNumber).toBe(4);
  });

  it("start-date changes renumber private missions now and public days only after approval", async () => {
    const to = addDays(d3, 1);
    const earlier = addDays(start, -2);
    await expect(saveOperation(uid, opRaw({ startDate: addDays(to, 1), startWeight: "290", goalWeight: "250" }), opId)).rejects.toThrow(/daily mission/);
    const r = await saveOperation(uid, opRaw({ name: "Operation Unchunk 2027", startDate: earlier, startWeight: "290", goalWeight: "250" }), opId);
    expect(r.renumbered).toBeGreaterThan(0);
    expect((await mission.getSummary(uid, to))!.dayNumber).toBe(6);
    const pdBefore = await db.publishedDay.findUniqueOrThrow({ where: { userId_localDate: { userId: uid, localDate: dbDate(to) } } });
    expect(pdBefore.dayNumber).toBe(4);
    const pubOp = await db.publishedOperation.findUniqueOrThrow({ where: { operationId: opId } });
    expect(pubOp.startDate.toISOString().slice(0, 10)).toBe(start);
    const drift = await mission.publicOperationDrift(opId);
    expect(drift).toMatchObject({ headline: true, staleDays: 1, any: true });

    await mission.syncPublicOperation(user, opId);
    const pd = await db.publishedDay.findUniqueOrThrow({ where: { userId_localDate: { userId: uid, localDate: dbDate(to) } } });
    expect(pd.dayNumber).toBe(6);
    const art = await db.article.findUniqueOrThrow({ where: { id: pd.articleId! } });
    expect(art.title).toMatch(/^Day 6:/);
    expect(art.slug).toBe(slug);
    expect((await db.publishedOperation.findUniqueOrThrow({ where: { operationId: opId } })).startDate.toISOString().slice(0, 10)).toBe(earlier);
    expect((await mission.publicOperationDrift(opId))!.any).toBe(false);
  });

  it("can unpublish a mission whose date was corrected", async () => {
    const to = addDays(d3, 1);
    await mission.unpublishDay(user, to);
    expect(await db.publishedDay.count({ where: { userId: uid, revokedAt: null } })).toBe(0);
    const s = (await mission.getSummary(uid, to))!;
    expect((await db.article.findUniqueOrThrow({ where: { id: s.articleId! } })).status).toBe("UNPUBLISHED");
    await mission.updatePublishedMission(user, to, { refreshArticle: false });
    expect((await db.article.findUniqueOrThrow({ where: { id: s.articleId! } })).slug).toBe(slug);
  });
});

describe("operation lifecycle", () => {
  it("pauses, resumes, completes, reopens and archives without losing anything", async () => {
    const t = { today };
    await changeOperationStatus(uid, opId, "pause", t);
    expect((await getActiveOperation(uid))?.status).toBe("PAUSED");
    await expect(changeOperationStatus(uid, opId, "archive", t)).rejects.toThrow();
    await changeOperationStatus(uid, opId, "resume", t);
    await changeOperationStatus(uid, opId, "complete", { today, endDate: addDays(today, -1) });
    expect(await getActiveOperation(uid)).toBeNull();
    await changeOperationStatus(uid, opId, "archive", t);
    await changeOperationStatus(uid, opId, "reopen", t);
    const op = await db.operation.findUniqueOrThrow({ where: { id: opId } });
    expect(op).toMatchObject({ status: "ACTIVE", endDate: null });
    const statuses = (await db.operationChange.findMany({ where: { operationId: opId, field: "status" }, orderBy: { createdAt: "asc" } })).map((c) => c.toValue);
    expect(statuses).toEqual(["ACTIVE", "PAUSED", "ACTIVE", "COMPLETED", "ARCHIVED", "ACTIVE"]);
    expect(await db.dailySummary.count({ where: { operationId: opId } })).toBeGreaterThan(0);
  });

  it("starting a new operation completes the current one and keeps its history", async () => {
    const before = await db.weightEntry.count({ where: { userId: uid } });
    const second = await saveOperation(uid, { name: "Operation Unchunk Round 2", startDate: today, startWeight: "268" });
    const first = await db.operation.findUniqueOrThrow({ where: { id: opId } });
    expect(first.status).toBe("COMPLETED");
    expect(first.endDate!.toISOString().slice(0, 10)).toBe(addDays(today, -1));
    expect((await getActiveOperation(uid))!.id).toBe(second.id);
    expect(await db.weightEntry.count({ where: { userId: uid } })).toBe(before);
    expect(await db.dailySummary.count({ where: { operationId: opId } })).toBeGreaterThan(0);
  });

  it("requires the exact name to delete, and keeps tracking entries", async () => {
    const entries = await db.weightEntry.count({ where: { userId: uid } });
    await expect(deleteOperation(uid, opId, "wrong name")).rejects.toThrow(/Type the operation name/);
    expect(await db.operation.count({ where: { id: opId } })).toBe(1);
    const articleIds = (await db.dailySummary.findMany({ where: { operationId: opId }, select: { articleId: true } })).map((s) => s.articleId!).filter(Boolean);
    await deleteOperation(uid, opId, "Operation Unchunk 2027");
    expect(await db.operation.count({ where: { id: opId } })).toBe(0);
    expect(await db.dailySummary.count({ where: { operationId: opId } })).toBe(0);
    expect(await db.publishedDay.count({ where: { operationId: opId } })).toBe(0);
    expect(await db.weightEntry.count({ where: { userId: uid } })).toBe(entries);
    for (const id of articleIds) expect((await db.article.findUniqueOrThrow({ where: { id } })).status).not.toBe("PUBLISHED");
  });

  it("can't edit or delete someone else's operation", async () => {
    const other = await db.user.create({ data: { email: "other@example.test", name: "Other" } });
    await db.userPreference.create({ data: { userId: other.id } });
    const theirs = await saveOperation(other.id, { name: "Theirs", startDate: today, startWeight: "200" });
    await expect(saveOperation(uid, opRaw({ name: "Hijack" }), theirs.id)).rejects.toThrow(/not found/);
    await expect(changeOperationStatus(uid, theirs.id, "pause", { today })).rejects.toThrow(/not found/);
    await expect(deleteOperation(uid, theirs.id, "Theirs")).rejects.toThrow(/not found/);
  });
});
