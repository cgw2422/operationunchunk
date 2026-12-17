// Complete Today's Mission: the ONLY path by which private tracking data becomes public.
//
//   gather day → complete (private stats snapshot) → choose public fields → write mission log →
//   generate draft article → preview → APPROVE (freezes a public-safe payload) →
//   execute now or at a scheduled time → PublishedDay / PublicMilestone / public photo copies / article.
//
// Completion is separate from publication. Approval always requires an explicit human action by
// the data owner, and the approved payload contains only the values the owner chose.
import { z } from "zod";
import { db } from "./db";
import { audit } from "./audit";
import { gatherDay, type DayStats, type GatheredDay } from "./tracking/day";
import { dbDate, fromDbDate, operationDay, type LocalDate, formatLongDate } from "@/shared/dates";
import { newBlockId, type ArticleBlock } from "@/shared/blocks";
import { publishPrivateMedia, revokePublicCopies } from "./media";
import { uniqueArticleSlug } from "./articles";
import type { AuthUser } from "./auth/core";
import { can } from "./auth/core";
import type { PublicMeal } from "./public/progress";

export class MissionError extends Error {}

// ── Draft selections ──
export const PUBLIC_STAT_KEYS = ["weight", "calories", "macros", "water", "steps", "exercise", "sleep", "habits"] as const;
export type PublicStatKey = (typeof PUBLIC_STAT_KEYS)[number];
export const PUBLIC_STAT_LABELS: Record<PublicStatKey, string> = {
  weight: "Weight", calories: "Calories", macros: "Protein / carbs / fat", water: "Water", steps: "Steps",
  exercise: "Exercise minutes & workout names", sleep: "Sleep duration", habits: "Habits completed (count only)",
};
/** Defaults: common, low-sensitivity stats on; sleep off; nothing else. */
export const DEFAULT_PUBLIC_STATS: PublicStatKey[] = ["weight", "calories", "macros", "water", "steps", "exercise"];

export const LOG_FIELDS = [
  ["title", "Headline for today", "e.g. Rain Can't Stop the Mission"],
  ["biggestWin", "Biggest win", ""],
  ["struggles", "What was hard", ""],
  ["lesson", "Lesson learned", ""],
  ["familyMoment", "Family moment", "Only what your family is comfortable sharing."],
  ["gratitude", "Gratitude", ""],
  ["scriptureRef", "Scripture reference (KJV)", "e.g. Philippians 4:13"],
  ["scriptureText", "Scripture text (KJV)", ""],
  ["prayerFocus", "Prayer focus", "Optional — share only what you want public."],
  ["nextMission", "Tomorrow's mission", ""],
] as const;
export type LogKey = (typeof LOG_FIELDS)[number][0];

export const draftSchema = z.object({
  stats: z.array(z.enum(PUBLIC_STAT_KEYS)).default(DEFAULT_PUBLIC_STATS),
  mealIds: z.array(z.string()).default([]),
  photoMediaIds: z.array(z.string()).default([]),
  momentIds: z.array(z.string()).default([]),
  milestoneIds: z.array(z.string()).default([]),
  log: z.record(z.string(), z.string().max(5000)).default({}),
});
export type MissionDraft = z.infer<typeof draftSchema>;

/** Public-safe payload frozen at approval. Only this is ever written to public tables. */
export interface ApprovedPayload {
  date: LocalDate;
  dayNumber: number;
  weightGrams: number | null;
  stats: Record<string, unknown>;
  meals: PublicMeal[];
  photoSourceIds: string[];
  highlights: { kind: string; title: string }[];
  milestoneIds: string[];
}
interface StoredDraft { draft?: MissionDraft; approved?: ApprovedPayload & { approvedAt: string; approvedById: string; runAt: string; log?: Record<string, string> } }

function readStored(j: unknown): StoredDraft {
  return (j && typeof j === "object" ? j : {}) as StoredDraft;
}
export function readDraft(j: unknown): MissionDraft {
  return draftSchema.parse(readStored(j).draft ?? {});
}
export function readApproved(j: unknown) {
  return readStored(j).approved ?? null;
}

// ── Summary lifecycle ──
async function operationFor(userId: string, date: LocalDate) {
  const op = await db.operation.findFirst({ where: { userId, startDate: { lte: dbDate(date) }, OR: [{ endDate: null }, { endDate: { gte: dbDate(date) } }] }, orderBy: { startDate: "desc" } });
  if (!op) throw new MissionError("There's no operation covering this date. Set up your operation first.");
  return op;
}

export async function getSummary(userId: string, date: LocalDate) {
  return db.dailySummary.findUnique({ where: { userId_localDate: { userId, localDate: dbDate(date) } }, include: { article: { select: { id: true, slug: true, status: true, title: true, publishedAt: true, scheduledAt: true } } } });
}

export async function ensureSummary(userId: string, date: LocalDate) {
  const existing = await getSummary(userId, date);
  if (existing) return existing;
  const op = await operationFor(userId, date);
  await db.dailySummary.upsert({
    where: { userId_localDate: { userId, localDate: dbDate(date) } },
    create: { userId, operationId: op.id, localDate: dbDate(date), dayNumber: operationDay(fromDbDate(op.startDate), date), publishDraft: { draft: draftSchema.parse({}) } },
    update: {},
  });
  return (await getSummary(userId, date))!;
}

export async function completeDay(userId: string, date: LocalDate) {
  const s = await ensureSummary(userId, date);
  const day = await gatherDay(userId, date);
  await db.dailySummary.update({ where: { id: s.id }, data: { status: "COMPLETED", completedAt: new Date(), stats: JSON.parse(JSON.stringify(day.stats)) } });
  await audit(userId, "mission.completed", "DailySummary", s.id, { date });
}

export async function reopenDay(userId: string, date: LocalDate) {
  const s = await getSummary(userId, date);
  if (!s) return;
  await db.dailySummary.update({ where: { id: s.id }, data: { status: "OPEN", reopenedAt: new Date() } });
  await audit(userId, "mission.reopened", "DailySummary", s.id, { date });
}

export async function saveDraft(userId: string, date: LocalDate, raw: unknown) {
  const s = await ensureSummary(userId, date);
  const p = draftSchema.safeParse(raw);
  if (!p.success) throw new MissionError("Some selections were invalid.");
  const day = await gatherDay(userId, date);
  // Selections may only reference this owner's entries for this day.
  const own = <T extends { id: string }>(ids: string[], rows: T[]) => ids.filter((id) => rows.some((r) => r.id === id));
  const draft: MissionDraft = {
    ...p.data,
    mealIds: own(p.data.mealIds, day.foods),
    photoMediaIds: p.data.photoMediaIds.filter((id) => day.photos.some((ph) => ph.mediaId === id)),
    momentIds: own(p.data.momentIds, day.moments),
    milestoneIds: own(p.data.milestoneIds, day.milestones),
    log: Object.fromEntries(LOG_FIELDS.map(([k]) => [k, (p.data.log[k] ?? "").trim()])),
  };
  const stored = readStored(s.publishDraft);
  await db.dailySummary.update({ where: { id: s.id }, data: { publishDraft: JSON.parse(JSON.stringify({ ...stored, draft })) } });
  return draft;
}

// ── Payload: compute the public-safe snapshot from the owner's selections ──
export function buildPayload(day: GatheredDay, dayNumber: number, draft: MissionDraft): ApprovedPayload {
  const st: DayStats = day.stats;
  const on = (k: PublicStatKey) => draft.stats.includes(k);
  const stats: Record<string, unknown> = {};
  if (on("calories") && st.foodEntries) { stats.calories = Math.round(st.calories); stats.caloriesEstimated = st.hasEstimates; }
  if (on("macros") && st.foodEntries) { stats.proteinG = Math.round(st.proteinG); stats.carbsG = Math.round(st.carbsG); stats.fatG = Math.round(st.fatG); }
  if (on("water") && st.waterMl) stats.waterMl = st.waterMl;
  if (on("steps") && st.steps) stats.steps = st.steps;
  if (on("exercise")) {
    if (st.exerciseMinutes) stats.exerciseMinutes = st.exerciseMinutes;
    const names = [...day.workouts.map((w) => w.name || w.workoutType), ...day.activities.filter((a) => a.activityType !== "steps").map((a) => a.title || a.activityType)];
    if (names.length) stats.exercise = names;
  }
  if (on("sleep") && st.sleepMinutes) stats.sleepMinutes = st.sleepMinutes;
  if (on("habits") && st.habitsDue) { stats.habitsDone = st.habitsDone; stats.habitsDue = st.habitsDue; }
  const meals: PublicMeal[] = day.foods.filter((f) => draft.mealIds.includes(f.id)).map((f) => ({
    category: f.mealCategory, name: f.name,
    calories: on("calories") ? f.calories : null,
    proteinG: on("macros") && f.proteinG != null ? Number(f.proteinG) : null,
    carbsG: on("macros") && f.carbsG != null ? Number(f.carbsG) : null,
    fatG: on("macros") && f.fatG != null ? Number(f.fatG) : null,
    isEstimate: f.source !== "MANUAL",
  }));
  return {
    date: day.date,
    dayNumber,
    weightGrams: on("weight") ? st.weightGrams : null,
    stats,
    meals,
    photoSourceIds: draft.photoMediaIds,
    highlights: [
      ...day.moments.filter((m) => draft.momentIds.includes(m.id)).map((m) => ({ kind: m.kind, title: m.title })),
      ...day.milestones.filter((m) => draft.milestoneIds.includes(m.id)).map((m) => ({ kind: "MILESTONE", title: m.title })),
    ],
    milestoneIds: draft.milestoneIds,
  };
}

// ── Mission log article ──
function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function paragraphs(s: string) {
  return s.split(/\n{2,}|\r\n\r\n/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
}

export function missionLogBlocks(date: LocalDate, draft: MissionDraft, payload: ApprovedPayload): ArticleBlock[] {
  const L = draft.log;
  const b: ArticleBlock[] = [];
  const section = (role: string, heading: string, text?: string) => {
    if (!text) return;
    b.push({ id: newBlockId(), type: "heading", role, props: { level: 2, text: heading } });
    b.push({ id: newBlockId(), type: "text", role, props: { html: paragraphs(text) } });
  };
  b.push({ id: newBlockId(), type: "progressStats", role: "stats", props: { date, fields: ["day", "current", "lost", "goalProgress", "calories", "protein", "water", "steps", "exercise", "sleep"] } });
  section("biggestWin", "Biggest Win", L.biggestWin);
  section("struggles", "What Was Hard", L.struggles);
  section("lesson", "Lesson Learned", L.lesson);
  if (payload.meals.length) {
    b.push({ id: newBlockId(), type: "heading", role: "meals", props: { level: 2, text: "What I Ate" } });
    b.push({ id: newBlockId(), type: "foodDiary", role: "meals", props: { date } });
  }
  if (payload.photoSourceIds.length) b.push({ id: newBlockId(), type: "gallery", role: "photos", props: { fromDay: date, images: [] } });
  section("familyMoment", "Family Moment", L.familyMoment);
  if (payload.highlights.length) {
    b.push({ id: newBlockId(), type: "heading", role: "victories", props: { level: 2, text: "Wins Beyond the Scale" } });
    b.push({ id: newBlockId(), type: "text", role: "victories", props: { html: `<ul>${payload.highlights.map((h) => `<li>${esc(h.title)}</li>`).join("")}</ul>` } });
  }
  section("gratitude", "Gratitude", L.gratitude);
  if (L.scriptureRef && L.scriptureText) b.push({ id: newBlockId(), type: "scripture", role: "scripture", props: { reference: L.scriptureRef, text: L.scriptureText } });
  section("prayerFocus", "Prayer Focus", L.prayerFocus);
  section("nextMission", "Tomorrow's Mission", L.nextMission);
  b.push({ id: newBlockId(), type: "callout", role: "closing", props: { tone: "info", title: "Less Chunk. More Life.", html: "<p>Thanks for following the mission. See you tomorrow.</p>" } });
  return b;
}

/** Create or refresh the mission-log draft article from the current selections and log text. */
export async function generateMissionLog(user: AuthUser, date: LocalDate) {
  const s = await ensureSummary(user.id, date);
  if (s.status !== "COMPLETED") throw new MissionError("Complete the day first. Your stats are captured when you complete it.");
  const draft = readDraft(s.publishDraft);
  const day = await gatherDay(user.id, date);
  const payload = buildPayload(day, s.dayNumber, draft);
  const headline = draft.log.title || formatLongDate(date);
  const title = `Day ${s.dayNumber}: ${headline}`;
  const body = missionLogBlocks(date, draft, payload);
  const excerpt = (draft.log.biggestWin || draft.log.lesson || `Mission log for day ${s.dayNumber} of Operation Unchunk.`).slice(0, 280);
  if (s.article) {
    if (s.article.status === "PUBLISHED" || s.article.status === "SCHEDULED") {
      throw new MissionError("This mission log is already published or scheduled. Edit it in the article editor, or unpublish it first to regenerate.");
    }
    const prev = await db.article.findUniqueOrThrow({ where: { id: s.article.id } });
    await db.articleRevision.create({ data: { articleId: prev.id, snapshot: { title: prev.title, body: prev.body, excerpt: prev.excerpt } as object, note: "Before regenerating from Today's Mission", createdById: user.id } });
    await db.article.update({ where: { id: prev.id }, data: { title, body: body as object[], excerpt, dayNumber: s.dayNumber, missionDate: dbDate(date), scriptureRef: draft.log.scriptureRef || null, scriptureText: draft.log.scriptureText || null } });
    return prev.id;
  }
  const cat = await db.category.findFirst({ where: { slug: "daily-mission-logs" } });
  const a = await db.article.create({
    data: {
      type: "MISSION_LOG", title, slug: await uniqueArticleSlug(`day-${s.dayNumber}-${headline}`), excerpt, body: body as object[], authorId: user.id, status: "DRAFT",
      dayNumber: s.dayNumber, missionDate: dbDate(date), scriptureRef: draft.log.scriptureRef || null, scriptureText: draft.log.scriptureText || null,
      ...(cat ? { categories: { create: [{ categoryId: cat.id }] } } : {}),
    },
  });
  await db.dailySummary.update({ where: { id: s.id }, data: { articleId: a.id } });
  await audit(user.id, "mission.log_generated", "Article", a.id, { date });
  return a.id;
}

// ── Approval & execution ──
export function canApprove(user: AuthUser) {
  return can(user, "content.approve_own") && can(user, "articles.publish");
}

/**
 * The owner approves the CURRENT selections. The public-safe payload is frozen now; the actual
 * publish runs immediately or at `runAt` via a PublishingJob (idempotent).
 */
export async function approveDay(user: AuthUser, date: LocalDate, runAt: Date | null) {
  if (!canApprove(user)) throw new MissionError("Your account can't publish.");
  const s = await getSummary(user.id, date);
  if (!s || s.userId !== user.id) throw new MissionError("Nothing to approve for this day.");
  if (s.status !== "COMPLETED") throw new MissionError("Complete the day before publishing.");
  if (!s.article) throw new MissionError("Generate the mission log draft first.");
  if (runAt && runAt.getTime() < Date.now() - 60_000) throw new MissionError("Scheduled time is in the past.");
  const draft = readDraft(s.publishDraft);
  const day = await gatherDay(user.id, date);
  const payload = buildPayload(day, s.dayNumber, draft);
  const when = runAt ?? new Date();
  const approved = { ...payload, log: draft.log, approvedAt: new Date().toISOString(), approvedById: user.id, runAt: when.toISOString() };
  await db.$transaction([
    db.dailySummary.update({ where: { id: s.id }, data: { publishDraft: JSON.parse(JSON.stringify({ draft, approved })), stats: JSON.parse(JSON.stringify(day.stats)) } }),
    db.publishingApproval.create({
      data: {
        entityType: "DailySummary", entityId: s.id, action: runAt ? "schedule" : "publish", approvedById: user.id,
        // Record WHAT was approved (field names, counts) — not private values.
        summary: { date, stats: draft.stats, meals: payload.meals.length, photos: payload.photoSourceIds.length, highlights: payload.highlights.length, articleId: s.article.id, runAt: when.toISOString() },
      },
    }),
    db.publishingJob.updateMany({ where: { entityType: "DailySummary", entityId: s.id, status: "PENDING" }, data: { status: "CANCELLED" } }),
    db.publishingJob.create({ data: { entityType: "DailySummary", entityId: s.id, action: "publish", runAt: when } }),
    ...(runAt ? [db.article.update({ where: { id: s.article.id }, data: { status: "SCHEDULED", scheduledAt: runAt } })] : []),
  ]);
  await audit(user.id, runAt ? "mission.scheduled" : "mission.approved", "DailySummary", s.id, { date, runAt: when.toISOString() });
  if (!runAt) await runDueJobs({ entityId: s.id });
}

/** Write the approved payload to public tables. Safe to run more than once. */
export async function executePublish(summaryId: string) {
  const s = await db.dailySummary.findUnique({ where: { id: summaryId } });
  if (!s) throw new MissionError("Summary not found.");
  const ap = readApproved(s.publishDraft);
  if (!ap) throw new MissionError("Nothing approved.");
  const op = await db.operation.findUniqueOrThrow({ where: { id: s.operationId } });
  const prior = await db.publishedDay.findUnique({ where: { userId_localDate: { userId: s.userId, localDate: s.localDate } } });
  // The mission date was corrected: retire the snapshot left at the old date (its photo copies are
  // re-created below for the approved selection).
  if (s.articleId) {
    const moved = await db.publishedDay.findMany({ where: { userId: s.userId, articleId: s.articleId, localDate: { not: s.localDate } } });
    for (const m of moved) {
      const old = await db.mediaAsset.findMany({ where: { id: { in: m.photoIds } }, select: { sourceId: true } });
      for (const o of old) if (o.sourceId && !ap.photoSourceIds.includes(o.sourceId)) await revokePublicCopies(o.sourceId, s.userId);
      await db.publishedDay.delete({ where: { id: m.id } });
    }
  }

  // Photos: public copies for approved sources; revoke copies that were un-selected.
  const copies: string[] = [];
  for (const src of ap.photoSourceIds) copies.push((await publishPrivateMedia(src, s.userId)).id);
  if (prior) {
    const old = await db.mediaAsset.findMany({ where: { id: { in: prior.photoIds } }, select: { sourceId: true } });
    for (const o of old) if (o.sourceId && !ap.photoSourceIds.includes(o.sourceId)) await revokePublicCopies(o.sourceId, s.userId);
  }

  const data = {
    operationId: op.id, dayNumber: ap.dayNumber, weightGrams: ap.weightGrams, stats: ap.stats as object, meals: ap.meals as object[],
    photoIds: copies, highlights: ap.highlights as object[], articleId: s.articleId, approvedAt: new Date(ap.approvedAt), approvedById: ap.approvedById, revokedAt: null,
  };
  const ops = [
    db.publishedDay.upsert({ where: { userId_localDate: { userId: s.userId, localDate: s.localDate } }, create: { userId: s.userId, localDate: s.localDate, ...data }, update: data }),
    db.publishedOperation.upsert({
      where: { operationId: op.id },
      create: { operationId: op.id, userId: s.userId, name: op.name, startDate: op.startDate, startWeightGrams: op.startWeightGrams, goalWeightGrams: op.goalWeightGrams },
      update: { name: op.name, startDate: op.startDate, startWeightGrams: op.startWeightGrams, goalWeightGrams: op.goalWeightGrams },
    }),
  ];
  await db.$transaction(ops);
  await syncDayReadings(s.id, s.userId, ap);

  for (const mid of ap.milestoneIds) {
    const m = await db.milestone.findFirst({ where: { id: mid, userId: s.userId } });
    if (!m?.achievedOn) continue;
    const ex = await db.publicMilestone.findFirst({ where: { sourceId: m.id } });
    const d = { title: m.title, description: m.description, achievedOn: m.achievedOn, articleId: s.articleId, revokedAt: null };
    if (ex) await db.publicMilestone.update({ where: { id: ex.id }, data: d });
    else await db.publicMilestone.create({ data: { ...d, sourceId: m.id } });
  }

  if (s.articleId) {
    const a = await db.article.findUnique({ where: { id: s.articleId }, select: { publishedAt: true, featuredImageId: true } });
    await db.article.update({
      where: { id: s.articleId },
      data: {
        status: "PUBLISHED", scheduledAt: null, dayNumber: ap.dayNumber, missionDate: s.localDate,
        // Keep the original publish date on republish so URLs and ordering stay stable.
        publishedAt: a?.publishedAt ?? new Date(),
        ...(!a?.featuredImageId && copies[0] ? { featuredImageId: copies[0] } : {}),
      },
    });
  }
  await audit(ap.approvedById, "mission.published", "DailySummary", s.id, { date: ap.date });
}

/** Approved daily totals become public dashboard readings (linked to the summary so unpublishing revokes them). */
async function syncDayReadings(summaryId: string, userId: string, ap: ApprovedPayload & { approvedAt: string; approvedById: string }) {
  const st = ap.stats as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const vals: [string, number | null][] = [
    ["weight", ap.weightGrams], ["calories", num(st.calories)], ["protein", num(st.proteinG)],
    ["water", num(st.waterMl)], ["steps", num(st.steps)], ["sleep", num(st.sleepMinutes)],
  ];
  const keys: string[] = [];
  for (const [metric, v] of vals) {
    if (v == null) continue;
    const sourceKey = `day:${ap.date}:${metric}`;
    keys.push(sourceKey);
    const data = { metric, localDate: dbDate(ap.date), measuredAt: null, value: { v }, summaryId, approvedAt: new Date(ap.approvedAt), approvedById: ap.approvedById, revokedAt: null };
    await db.publicReading.upsert({ where: { userId_sourceKey: { userId, sourceKey } }, create: { userId, sourceKey, ...data }, update: data });
  }
  // Stats the owner un-selected (or left at an old, corrected date) stop being public.
  await db.publicReading.updateMany({ where: { userId, summaryId, revokedAt: null, sourceKey: { notIn: keys } }, data: { revokedAt: new Date() } });
}

/** Unpublish a day: revoke the public snapshot, photo copies, milestones and the article. */
export async function unpublishDay(user: AuthUser, date: LocalDate) {
  const s = await getSummary(user.id, date);
  if (!s) return;
  const pd = await db.publishedDay.findFirst({ where: { userId: user.id, OR: [{ localDate: s.localDate }, ...(s.articleId ? [{ articleId: s.articleId }] : [])], revokedAt: null } });
  if (pd) {
    const old = await db.mediaAsset.findMany({ where: { id: { in: pd.photoIds } }, select: { sourceId: true } });
    for (const o of old) if (o.sourceId) await revokePublicCopies(o.sourceId, user.id);
    await db.publishedDay.update({ where: { id: pd.id }, data: { revokedAt: new Date(), photoIds: [] } });
  }
  const ap = readApproved(s.publishDraft);
  await db.publicReading.updateMany({ where: { userId: user.id, summaryId: s.id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (ap?.milestoneIds.length) await db.publicMilestone.updateMany({ where: { sourceId: { in: ap.milestoneIds } }, data: { revokedAt: new Date() } });
  await db.publishingJob.updateMany({ where: { entityType: "DailySummary", entityId: s.id, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (s.articleId) await db.article.update({ where: { id: s.articleId }, data: { status: "UNPUBLISHED", scheduledAt: null } });
  await audit(user.id, "mission.unpublished", "DailySummary", s.id, { date });
}

// ── Editing past and published missions ──

/** The public snapshot currently associated with a mission (found by article, so a corrected date still matches). */
export async function publicSnapshotFor(userId: string, s: { localDate: Date; articleId: string | null }) {
  return db.publishedDay.findFirst({ where: { userId, OR: [{ localDate: s.localDate }, ...(s.articleId ? [{ articleId: s.articleId }] : [])] }, orderBy: { updatedAt: "desc" } });
}

export interface PublicChange { label: string; before: string; after: string }

/**
 * What would change on the public site if the current private data and selections were approved
 * now, compared with what was last approved. Values are only ever the public-safe ones.
 */
export function publicChanges(
  approved: ReturnType<typeof readApproved>,
  next: ApprovedPayload,
  draft: MissionDraft,
  fmt: { weight: (g: number | null) => string; volume: (ml: number) => string },
): PublicChange[] {
  if (!approved) return [];
  const out: PublicChange[] = [];
  const show = (v: unknown) => (v == null || v === "" ? "—" : Array.isArray(v) ? (v.length ? v.join(", ") : "—") : String(v));
  const cmp = (label: string, a: unknown, b: unknown) => { if (show(a) !== show(b)) out.push({ label, before: show(a), after: show(b) }); };
  cmp("Date", approved.date, next.date);
  cmp("Day number", approved.dayNumber, next.dayNumber);
  cmp("Weight", approved.weightGrams != null ? fmt.weight(approved.weightGrams) : null, next.weightGrams != null ? fmt.weight(next.weightGrams) : null);
  const S = (x: Record<string, unknown>, k: string) => x[k];
  cmp("Calories", S(approved.stats, "calories"), S(next.stats, "calories"));
  cmp("Protein (g)", S(approved.stats, "proteinG"), S(next.stats, "proteinG"));
  cmp("Carbs (g)", S(approved.stats, "carbsG"), S(next.stats, "carbsG"));
  cmp("Fat (g)", S(approved.stats, "fatG"), S(next.stats, "fatG"));
  cmp("Water", S(approved.stats, "waterMl") != null ? fmt.volume(Number(S(approved.stats, "waterMl"))) : null, S(next.stats, "waterMl") != null ? fmt.volume(Number(S(next.stats, "waterMl"))) : null);
  cmp("Steps", S(approved.stats, "steps"), S(next.stats, "steps"));
  cmp("Exercise minutes", S(approved.stats, "exerciseMinutes"), S(next.stats, "exerciseMinutes"));
  cmp("Exercise", S(approved.stats, "exercise"), S(next.stats, "exercise"));
  cmp("Sleep minutes", S(approved.stats, "sleepMinutes"), S(next.stats, "sleepMinutes"));
  cmp("Habits", S(approved.stats, "habitsDue") != null ? `${S(approved.stats, "habitsDone")}/${S(approved.stats, "habitsDue")}` : null, S(next.stats, "habitsDue") != null ? `${S(next.stats, "habitsDone")}/${S(next.stats, "habitsDue")}` : null);
  const meal = (m: PublicMeal) => `${m.name}${m.calories != null ? ` (${m.calories} cal)` : ""}`;
  cmp("Meals", approved.meals.map(meal), next.meals.map(meal));
  cmp("Photos", approved.photoSourceIds.length, next.photoSourceIds.length);
  cmp("Wins & milestones", approved.highlights.map((h) => h.title), next.highlights.map((h) => h.title));
  for (const [k, label] of LOG_FIELDS) cmp(label.replace(/ \(KJV\)$/, ""), approved.log?.[k] ?? "", draft.log[k] ?? "");
  return out;
}

/**
 * Re-write a mission log article from the current log and selections, keeping its URL (slug),
 * status and original publish date. The previous version is saved to the revision history first.
 */
export async function refreshMissionArticle(user: AuthUser, date: LocalDate, note: string) {
  const s = await getSummary(user.id, date);
  if (!s?.article) throw new MissionError("There's no mission log article for this day yet.");
  const draft = readDraft(s.publishDraft);
  const day = await gatherDay(user.id, date);
  const payload = buildPayload(day, s.dayNumber, draft);
  const prev = await db.article.findUniqueOrThrow({ where: { id: s.article.id } });
  await db.articleRevision.create({ data: { articleId: prev.id, snapshot: { title: prev.title, body: prev.body, excerpt: prev.excerpt } as object, note, createdById: user.id } });
  const headline = draft.log.title || formatLongDate(date);
  await db.article.update({
    where: { id: prev.id },
    data: {
      title: `Day ${s.dayNumber}: ${headline}`, body: missionLogBlocks(date, draft, payload) as object[],
      excerpt: (draft.log.biggestWin || draft.log.lesson || `Mission log for day ${s.dayNumber} of Operation Unchunk.`).slice(0, 280),
      dayNumber: s.dayNumber, missionDate: dbDate(date), scriptureRef: draft.log.scriptureRef || null, scriptureText: draft.log.scriptureText || null,
    },
  });
}

/**
 * Update an already-published mission: optionally refresh the article text (revision kept), then
 * approve the current selections again. The article keeps its URL and original publish date; sent
 * newsletters are untouched because approved issues store their own frozen copy.
 */
export async function updatePublishedMission(user: AuthUser, date: LocalDate, opts: { refreshArticle: boolean }) {
  const s = await getSummary(user.id, date);
  if (!s?.article) throw new MissionError("This mission hasn't been published.");
  if (s.status !== "COMPLETED") throw new MissionError("Complete the day again before updating the published mission.");
  if (opts.refreshArticle) await refreshMissionArticle(user, date, "Before updating the published mission");
  await approveDay(user, date, null);
  await audit(user.id, "mission.republished", "DailySummary", s.id, { date, refreshedArticle: opts.refreshArticle });
}

/** True when a stored stats snapshot no longer matches the day's entries (key order ignored). */
export function statsDiffer(stored: unknown, live: DayStats) {
  const s = (stored ?? {}) as Record<string, unknown>;
  return (Object.keys(live) as (keyof DayStats)[]).some((k) => JSON.stringify(s[k] ?? null) !== JSON.stringify(live[k] ?? null));
}

/** Re-capture the private stats snapshot of a completed day after corrections (stays private). */
export async function recaptureStats(userId: string, date: LocalDate) {
  const s = await getSummary(userId, date);
  if (!s) return;
  const day = await gatherDay(userId, date);
  await db.dailySummary.update({ where: { id: s.id }, data: { stats: JSON.parse(JSON.stringify(day.stats)) } });
}

const DATED_TABLES = ["WeightEntry", "MeasurementEntry", "FoodEntry", "WaterEntry", "ActivityEntry", "Workout", "SleepEntry", "HealthEntry", "MoodEntry", "ProgressPhoto", "Moment", "JournalEntry", "PrayerEntry", "BibleReading", "GratitudeEntry"] as const;

/**
 * Correct a mission's date: the daily mission and every entry logged on `from` move to `to`
 * (times shift by the same number of days). Nothing is deleted. A published mission keeps its
 * public version until "Update published mission" is approved; then the public snapshot moves
 * and the article keeps its URL.
 */
export async function moveMissionDate(userId: string, from: LocalDate, to: LocalDate, today: LocalDate) {
  if (from === to) throw new MissionError("Pick a different date.");
  if (to > today) throw new MissionError("A mission can't be moved to a future date.");
  const s = await getSummary(userId, from);
  const target = await getSummary(userId, to);
  if (target) throw new MissionError(`There's already a daily mission on ${formatLongDate(to)}. Open that day instead, or move it first.`);
  const op = await operationFor(userId, to);
  const shiftMs = (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime());
  const f = dbDate(from), t2 = dbDate(to);
  await db.$transaction(async (tx) => {
    for (const table of DATED_TABLES) {
      const hasOccurred = !["ProgressPhoto", "Moment", "JournalEntry", "PrayerEntry", "BibleReading", "GratitudeEntry", "SleepEntry"].includes(table);
      if (hasOccurred) {
        await tx.$executeRawUnsafe(`UPDATE "${table}" SET "localDate" = $1, "occurredAt" = "occurredAt" + ($2::bigint * interval '1 millisecond') WHERE "userId" = $3 AND "localDate" = $4`, t2, shiftMs, userId, f);
      } else if (table === "SleepEntry") {
        await tx.$executeRawUnsafe(`UPDATE "SleepEntry" SET "localDate" = $1, "bedtime" = "bedtime" + ($2::bigint * interval '1 millisecond'), "wakeTime" = "wakeTime" + ($2::bigint * interval '1 millisecond') WHERE "userId" = $3 AND "localDate" = $4`, t2, shiftMs, userId, f);
      } else {
        await tx.$executeRawUnsafe(`UPDATE "${table}" SET "localDate" = $1 WHERE "userId" = $2 AND "localDate" = $3`, t2, userId, f);
      }
    }
    // Habit check-offs move too, unless the habit was already checked off on the new date.
    await tx.$executeRaw`UPDATE "HabitCompletion" hc SET "localDate" = ${t2} FROM "Habit" h WHERE hc."habitId" = h.id AND h."userId" = ${userId} AND hc."localDate" = ${f} AND NOT EXISTS (SELECT 1 FROM "HabitCompletion" x WHERE x."habitId" = hc."habitId" AND x."localDate" = ${t2})`;
    await tx.$executeRaw`UPDATE "Milestone" SET "achievedOn" = ${t2} WHERE "userId" = ${userId} AND "achievedOn" = ${f}`;
    if (s) await tx.dailySummary.update({ where: { id: s.id }, data: { localDate: t2, operationId: op.id, dayNumber: operationDay(fromDbDate(op.startDate), to) } });
  });
  await audit(userId, "mission.date_corrected", "DailySummary", s?.id, { from, to });
}

/** Public headline numbers and day numbers that differ from the operation's current settings. */
export async function publicOperationDrift(operationId: string) {
  const [op, pub, days] = await Promise.all([
    db.operation.findUnique({ where: { id: operationId } }),
    db.publishedOperation.findUnique({ where: { operationId } }),
    db.publishedDay.findMany({ where: { operationId, revokedAt: null }, select: { id: true, localDate: true, dayNumber: true } }),
  ]);
  if (!op || !pub) return null;
  const start = fromDbDate(op.startDate);
  const staleDays = days.filter((d) => d.dayNumber !== operationDay(start, fromDbDate(d.localDate))).length;
  const headline = pub.name !== op.name || pub.startDate.getTime() !== op.startDate.getTime() || pub.startWeightGrams !== op.startWeightGrams || pub.goalWeightGrams !== op.goalWeightGrams;
  return { headline, staleDays, published: pub, any: headline || staleDays > 0 };
}

/**
 * Owner-approved: bring the public progress page in line with the operation's current name,
 * start date, starting weight and goal, and renumber published days. Mission-log titles that
 * start with "Day N:" get the new number (previous version kept in revisions); URLs never change.
 */
export async function syncPublicOperation(user: AuthUser, operationId: string) {
  if (!canApprove(user)) throw new MissionError("Your account can't publish.");
  const op = await db.operation.findFirst({ where: { id: operationId, userId: user.id } });
  if (!op) throw new MissionError("Operation not found.");
  const start = fromDbDate(op.startDate);
  const days = await db.publishedDay.findMany({ where: { operationId, revokedAt: null } });
  let renumbered = 0;
  for (const d of days) {
    const n = operationDay(start, fromDbDate(d.localDate));
    if (n === d.dayNumber) continue;
    renumbered++;
    await db.publishedDay.update({ where: { id: d.id }, data: { dayNumber: n } });
    if (d.articleId) {
      const a = await db.article.findUnique({ where: { id: d.articleId } });
      if (a) {
        const title = /^Day \d+:/.test(a.title) ? a.title.replace(/^Day \d+:/, `Day ${n}:`) : a.title;
        if (title !== a.title) await db.articleRevision.create({ data: { articleId: a.id, snapshot: { title: a.title, body: a.body, excerpt: a.excerpt } as object, note: "Before renumbering after an operation start-date change", createdById: user.id } });
        await db.article.update({ where: { id: a.id }, data: { title, dayNumber: n } });
      }
    }
  }
  await db.publishedOperation.upsert({
    where: { operationId },
    create: { operationId, userId: user.id, name: op.name, startDate: op.startDate, startWeightGrams: op.startWeightGrams, goalWeightGrams: op.goalWeightGrams },
    update: { name: op.name, startDate: op.startDate, startWeightGrams: op.startWeightGrams, goalWeightGrams: op.goalWeightGrams },
  });
  await db.publishingApproval.create({ data: { entityType: "Operation", entityId: operationId, action: "sync_public_progress", approvedById: user.id, summary: { renumberedDays: renumbered } } });
  await audit(user.id, "operation.public_synced", "Operation", operationId, { renumbered });
  return { renumbered };
}

// ── Job runner (cron + immediate) ──
const MAX_ATTEMPTS = 5;

/** Run due publishing jobs. Each job is claimed atomically, so concurrent runners never double-run. */
export async function runDueJobs(filter: { entityId?: string } = {}) {
  const now = new Date();
  // Recover jobs stuck RUNNING for >10 minutes (crashed runner).
  await db.publishingJob.updateMany({ where: { status: "RUNNING", lockedAt: { lt: new Date(now.getTime() - 10 * 60_000) } }, data: { status: "PENDING", lockedAt: null } });
  const due = await db.publishingJob.findMany({ where: { status: "PENDING", runAt: { lte: now }, ...(filter.entityId ? { entityId: filter.entityId } : {}) }, orderBy: { runAt: "asc" }, take: 50 });
  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const job of due) {
    const claim = await db.publishingJob.updateMany({ where: { id: job.id, status: "PENDING" }, data: { status: "RUNNING", lockedAt: new Date(), attempts: { increment: 1 } } });
    if (claim.count !== 1) continue; // someone else got it
    try {
      await runJob(job.entityType, job.entityId, job.action);
      await db.publishingJob.update({ where: { id: job.id }, data: { status: "DONE", completedAt: new Date(), lastError: null } });
      results.push({ id: job.id, ok: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message.slice(0, 500) : "Unknown error";
      const failed = job.attempts + 1 >= MAX_ATTEMPTS;
      await db.publishingJob.update({ where: { id: job.id }, data: { status: failed ? "FAILED" : "PENDING", lockedAt: null, lastError: msg, runAt: new Date(Date.now() + 5 * 60_000) } });
      results.push({ id: job.id, ok: false, error: msg });
    }
  }
  return results;
}

async function runJob(entityType: string, entityId: string, action: string) {
  if (entityType === "DailySummary" && action === "publish") return executePublish(entityId);
  if (entityType === "Article" && action === "publish") {
    const a = await db.article.findUnique({ where: { id: entityId } });
    if (!a || a.status !== "SCHEDULED") return; // cancelled or already handled
    await db.article.update({ where: { id: a.id }, data: { status: "PUBLISHED", publishedAt: a.publishedAt ?? new Date(), scheduledAt: null } });
    await audit(null, "article.published_scheduled", "Article", a.id);
    return;
  }
  throw new Error(`Unknown job ${entityType}/${action}`);
}

// ── Social captions (plain text the owner copies; nothing is posted automatically) ──
export function socialCaptions(dayNumber: number, draft: MissionDraft, url: string) {
  const L = draft.log;
  const head = `Day ${dayNumber}${L.title ? `: ${L.title}` : ""}`;
  return [
    { label: "Short (TikTok / Instagram)", text: `${head} 🫡\n${L.biggestWin ? `${L.biggestWin}\n` : ""}Less Chunk. More Life.\n#OperationUnchunk #FaithFamilyFitness` },
    { label: "Facebook", text: `${head}\n\n${[L.biggestWin, L.lesson].filter(Boolean).join("\n\n")}\n\nFull mission log: ${url}` },
    { label: "With scripture", text: `${head}\n\n${L.scriptureText ? `"${L.scriptureText}" — ${L.scriptureRef} (KJV)\n\n` : ""}Read today's log: ${url}` },
  ];
}
