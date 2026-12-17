// "Today's Mission Report" newsletter block. The owner fills it from their OWN private tracking data
// for a chosen date, choosing exactly which stats, milestones, journal sections and (already public)
// photos go in. The values are recomputed here on the server and frozen into the block; nothing is
// pulled automatically and nobody else's data can be used. Metrics not recorded on that date are
// marked as such, never filled in from another day.
import { db } from "../db";
import { audit } from "../audit";
import { can, type AuthUser } from "../auth/core";
import { publicMediaUrl } from "../media";
import { getTrackerContext } from "../tracking/context";
import { latestWeight } from "../tracking/day";
import { readingsOn } from "../tracking/metrics";
import { METRICS, METRIC_KEYS, formatMetric, isMetricKey, type MetricKey } from "@/shared/metrics";
import { dbDate, fromDbDate, formatLongDate, formatShortDate, operationDay, isLocalDate, type LocalDate } from "@/shared/dates";
import { formatWeight } from "@/shared/units";
import type { MissionReport } from "@/shared/mission-report";

const REPORT_METRICS: MetricKey[] = METRIC_KEYS.filter((k) => k !== "weight");
export const DEFAULT_REPORT_METRICS: MetricKey[] = ["bloodPressure", "glucose", "ketones"];
const JOURNAL_TEXT = [["victories", "Victories"], ["challenges", "Challenges"], ["lessons", "Lessons learned"], ["faithReflection", "Faith reflection"], ["content", "Journal"]] as const;

export class ReportError extends Error {}

function assertOwner(user: AuthUser) {
  if (!can(user, "newsletters.manage")) throw new ReportError("You can't edit newsletters.");
  if (!can(user, "tracking.own")) throw new ReportError("Only the tracking account owner can fill this from tracking data.");
}

/** What can go into a report for a date (for the designer's checklists). */
export async function reportOptions(user: AuthUser, date: LocalDate) {
  assertOwner(user);
  if (!isLocalDate(date)) throw new ReportError("Choose a valid date.");
  const ctx = await getTrackerContext(user.id);
  const units = { weightUnit: ctx.prefs.weightUnit, lengthUnit: ctx.prefs.lengthUnit, volumeUnit: ctx.prefs.volumeUnit };
  const on = await readingsOn(user.id, date, ctx.prefs.heightCm);
  const [milestones, journals, photos] = await Promise.all([
    db.milestone.findMany({ where: { userId: user.id, achievedOn: { not: null, lte: dbDate(date) } }, orderBy: { achievedOn: "desc" }, take: 20, select: { id: true, title: true, achievedOn: true } }),
    db.journalEntry.findMany({ where: { userId: user.id, localDate: dbDate(date) }, orderBy: { createdAt: "asc" }, select: { id: true, title: true, victories: true, challenges: true, lessons: true, faithReflection: true, content: true } }),
    publicPhotosOn(user.id, date),
  ]);
  return {
    metrics: REPORT_METRICS.map((k) => ({ key: k, label: METRICS[k].label, value: on[k] ? formatMetric(k, on[k]!.value, units) : null, sensitive: METRICS[k].sensitive })),
    milestones: milestones.map((m) => ({ id: m.id, title: m.title, date: formatShortDate(fromDbDate(m.achievedOn!)) })),
    journals: journals.map((j) => ({ id: j.id, title: j.title || "Untitled entry", sections: JOURNAL_TEXT.filter(([k]) => j[k]).map(([k, l]) => ({ key: k, label: l })) })),
    photos: photos.map((p) => ({ id: p.id, caption: p.caption })),
  };
}

async function publicPhotosOn(userId: string, date: LocalDate) {
  const src = await db.progressPhoto.findMany({ where: { userId, localDate: dbDate(date) }, select: { mediaId: true, label: true, pose: true } });
  if (!src.length) return [];
  const copies = await db.mediaAsset.findMany({ where: { ownerId: userId, visibility: "PUBLIC", sourceId: { in: src.map((s) => s.mediaId) } }, select: { id: true, sourceId: true } });
  return copies.map((c) => { const s = src.find((x) => x.mediaId === c.sourceId)!; return { id: c.id, caption: s.label || `${s.pose.toLowerCase()} photo` }; });
}

export interface ReportSelection {
  metrics: string[];
  milestoneIds: string[];
  journal: { id: string; sections: string[] }[];
  photoIds: string[];
}

/** Build the frozen report for one date from the owner's own data and their explicit choices. */
export async function buildMissionReport(user: AuthUser, date: LocalDate, sel: ReportSelection): Promise<MissionReport> {
  assertOwner(user);
  if (!isLocalDate(date)) throw new ReportError("Choose a valid date.");
  const ctx = await getTrackerContext(user.id);
  if (date > ctx.today) throw new ReportError("Choose today or an earlier date.");
  const op = ctx.operation;
  const wu = ctx.prefs.weightUnit;
  const units = { weightUnit: wu, lengthUnit: ctx.prefs.lengthUnit, volumeUnit: ctx.prefs.volumeUnit };
  const on = await readingsOn(user.id, date, ctx.prefs.heightCm);
  const asOf = await latestWeight(user.id, date);
  const prev = asOf ? await latestWeight(user.id, fromDbDate(new Date(asOf.localDate.getTime() - 86_400_000))) : null;
  const curG = asOf?.weightGrams ?? null;
  const asOfDate = asOf ? fromDbDate(asOf.localDate) : null;
  const start = op?.startWeightGrams ?? null, goal = op?.goalWeightGrams ?? null;
  const lost = start != null && curG != null ? start - curG : null;
  const total = start != null && goal != null ? start - goal : null;
  const rows: MissionReport["headline"] = [];
  rows.push({ label: "Start", value: start != null ? formatWeight(start, wu) : null });
  rows.push({ label: "Current", value: curG != null ? formatWeight(curG, wu) : null, note: asOfDate && asOfDate !== date ? `Not weighed on this date; last weigh-in ${formatShortDate(asOfDate)}` : null });
  rows.push({ label: "Change", value: curG != null && prev ? `${curG - prev.weightGrams > 0 ? "+" : curG - prev.weightGrams < 0 ? "−" : ""}${formatWeight(Math.abs(curG - prev.weightGrams), wu)}` : null, note: prev ? `since ${formatShortDate(fromDbDate(prev.localDate))}` : null });
  rows.push({ label: "Total lost", value: lost != null ? formatWeight(lost, wu) : null });
  rows.push({ label: "Goal", value: goal != null ? formatWeight(goal, wu) : null });
  rows.push({ label: "Remaining", value: goal != null && curG != null ? formatWeight(Math.max(0, curG - goal), wu) : null });
  rows.push({ label: "Mission complete", value: lost != null && total && total > 0 ? `${Math.round(Math.min(1, Math.max(0, lost / total)) * 100)}%` : null });

  const metricKeys = [...new Set(sel.metrics)].filter((k): k is MetricKey => isMetricKey(k) && k !== "weight").slice(0, 12);
  const metrics = metricKeys.map((k) => ({ label: METRICS[k].label, value: on[k] ? formatMetric(k, on[k]!.value, units) : null }));

  const milestones = sel.milestoneIds.length
    ? (await db.milestone.findMany({ where: { id: { in: sel.milestoneIds.slice(0, 10) }, userId: user.id, achievedOn: { not: null, lte: dbDate(date) } }, orderBy: { achievedOn: "asc" } })).map((m) => ({ title: m.title, date: formatShortDate(fromDbDate(m.achievedOn!)) }))
    : [];

  const journal: MissionReport["journal"] = [];
  for (const j of sel.journal.slice(0, 5)) {
    const e = await db.journalEntry.findFirst({ where: { id: j.id, userId: user.id, localDate: dbDate(date) } });
    if (!e) continue;
    const sections = JOURNAL_TEXT.filter(([k]) => j.sections.includes(k) && e[k]).map(([k, l]) => ({ label: l, text: String(e[k]).slice(0, 4000) }));
    if (sections.length) journal.push({ title: e.title, sections });
  }

  const allowedPhotos = new Map((await publicPhotosOn(user.id, date)).map((p) => [p.id, p.caption]));
  const photos = sel.photoIds.filter((id) => allowedPhotos.has(id)).slice(0, 4).map((id) => ({ url: publicMediaUrl(id, true)!, caption: allowedPhotos.get(id)! }));

  const report: MissionReport = {
    date,
    dateLabel: formatLongDate(date),
    day: op ? operationDay(fromDbDate(op.startDate), date) : null,
    operationName: op?.name ?? null,
    headline: rows,
    metrics,
    milestones,
    journal,
    photos,
    builtAt: new Date().toISOString(),
  };
  await audit(user.id, "newsletter.mission_report_filled", "User", user.id, { date, metrics: metricKeys, milestones: milestones.length, journal: journal.length, photos: photos.length });
  return report;
}

