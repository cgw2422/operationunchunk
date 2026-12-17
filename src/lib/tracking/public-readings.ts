// Owner approval of individual readings for the public UnChunk Dashboard ("Share on public
// dashboard"). Values are always re-read from the owner's own private entries on the server (a
// client never supplies a value), only for metrics the owner has made public, and only by an
// account that is allowed to publish its own content. Revoking removes the value immediately.
import { db } from "../db";
import { audit } from "../audit";
import { canApprove, MissionError, syncPublicOperation } from "../mission";
import type { AuthUser } from "../auth/core";
import { getPrefs, getActiveOperation } from "./context";
import { latestReadings, metricSeries, type Reading } from "./metrics";
import { readPublicMetrics, isMetricKey, METRICS, type MetricKey, type MetricValue } from "@/shared/metrics";
import { dbDate, fromDbDate, isLocalDate } from "@/shared/dates";

export function readingJson(v: MetricValue) {
  return typeof v === "number" ? { v } : { systolic: v.systolic, diastolic: v.diastolic, pulse: v.pulse ?? null };
}

/** Resolve a source key to the owner's current private reading (null if it no longer exists). */
export async function readingBySourceKey(userId: string, key: string, heightCm?: number | null): Promise<Reading | null> {
  const day = /^day:(\d{4}-\d{2}-\d{2}):(\w+)$/.exec(key);
  if (day && isLocalDate(day[1]) && isMetricKey(day[2])) {
    return (await metricSeries(userId, day[2], { from: day[1], to: day[1] }, heightCm)).find((r) => r.sourceKey === key) ?? null;
  }
  const pt = /^(\w+):([A-Za-z0-9_-]{8,40})$/.exec(key);
  if (!pt || !isMetricKey(pt[1])) return null;
  const metric = pt[1];
  const row = metric === "waist"
    ? await db.measurementEntry.findFirst({ where: { id: pt[2], userId }, select: { localDate: true } })
    : await db.healthEntry.findFirst({ where: { id: pt[2], userId }, select: { localDate: true } });
  if (!row) return null;
  const d = fromDbDate(row.localDate);
  return (await metricSeries(userId, metric, { from: d, to: d })).find((r) => r.sourceKey === key) ?? null;
}

export interface ShareCandidate {
  metric: MetricKey;
  label: string;
  isPublicMetric: boolean;
  latest: Reading | null;
  /** The approved public value for this same source, if any. */
  published: { id: string; value: MetricValue; localDate: string } | null;
  upToDate: boolean;
  /** The most recent approved public reading of this metric (may be older than `latest`). */
  currentPublic: { id: string; value: MetricValue; localDate: string } | null;
}

function parseValue(metric: MetricKey, raw: unknown): MetricValue {
  const o = raw as Record<string, number>;
  return metric === "bloodPressure" ? { systolic: o.systolic, diastolic: o.diastolic, pulse: o.pulse ?? null } : Number(o.v);
}

/** What could be shared now: the latest private reading of every metric, and whether it's already public. */
export async function shareCandidates(userId: string): Promise<ShareCandidate[]> {
  const prefs = await getPrefs(userId);
  const p = await db.userPreference.findUnique({ where: { userId }, select: { publicMetrics: true } });
  const vis = readPublicMetrics(p?.publicMetrics);
  const latest = await latestReadings(userId, prefs.heightCm);
  const out: ShareCandidate[] = [];
  for (const k of Object.keys(latest) as MetricKey[]) {
    if (k === "bmi") continue; // derived from public weight + height, never approved separately
    const r = latest[k];
    const pub = r ? await db.publicReading.findUnique({ where: { userId_sourceKey: { userId, sourceKey: r.sourceKey } } }) : null;
    const cur = await db.publicReading.findFirst({ where: { userId, metric: k, revokedAt: null }, orderBy: [{ localDate: "desc" }, { approvedAt: "desc" }] });
    const published = pub && !pub.revokedAt ? { id: pub.id, value: parseValue(k, pub.value), localDate: fromDbDate(pub.localDate) } : null;
    out.push({
      metric: k, label: METRICS[k].label, isPublicMetric: vis.metrics[k].public, latest: r, published,
      upToDate: !!(published && r && JSON.stringify(readingJson(published.value)) === JSON.stringify(readingJson(r.value))),
      currentPublic: cur ? { id: cur.id, value: parseValue(k, cur.value), localDate: fromDbDate(cur.localDate) } : null,
    });
  }
  return out;
}

/** Approve the given readings for the public dashboard. Returns how many were published. */
export async function approveReadings(user: AuthUser, sourceKeys: string[], opts: { publishMission?: boolean } = {}) {
  if (!canApprove(user)) throw new MissionError("Your account can't publish.");
  const prefs = await getPrefs(user.id);
  const p = await db.userPreference.findUnique({ where: { userId: user.id }, select: { publicMetrics: true } });
  const vis = readPublicMetrics(p?.publicMetrics);
  const op = await getActiveOperation(user.id);
  if (!op) throw new MissionError("Set up your operation first.");
  const hasPublicOp = await db.publishedOperation.findUnique({ where: { operationId: op.id } });
  if (opts.publishMission || !hasPublicOp) await syncPublicOperation(user, op.id);
  let count = 0;
  const metrics: string[] = [];
  for (const key of [...new Set(sourceKeys)].slice(0, 50)) {
    const r = await readingBySourceKey(user.id, key, prefs.heightCm);
    if (!r || r.metric === "bmi") continue;
    if (!vis.metrics[r.metric].public) throw new MissionError(`${METRICS[r.metric].label} is private. Make it public in Privacy & Public Dashboard first.`);
    const data = { metric: r.metric, localDate: dbDate(r.localDate), measuredAt: r.measuredAt, value: readingJson(r.value), approvedById: user.id, approvedAt: new Date(), revokedAt: null };
    await db.publicReading.upsert({ where: { userId_sourceKey: { userId: user.id, sourceKey: r.sourceKey } }, create: { userId: user.id, sourceKey: r.sourceKey, ...data }, update: data });
    count++;
    metrics.push(r.metric);
  }
  if (count) {
    await db.publishingApproval.create({ data: { entityType: "PublicReading", entityId: user.id, action: "publish", approvedById: user.id, summary: { metrics } } });
    await audit(user.id, "public_readings.approved", "PublicReading", undefined, { metrics });
  }
  return count;
}

export async function revokePublicReading(user: AuthUser, id: string) {
  const r = await db.publicReading.updateMany({ where: { id, userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (r.count) await audit(user.id, "public_readings.revoked", "PublicReading", id);
  return r.count > 0;
}
