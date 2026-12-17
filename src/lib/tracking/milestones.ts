// Weight milestones detected only from weigh-ins that were actually recorded (earliest weigh-in of
// each day). Built-in rules come from weightMilestoneRules; they are pounds-lost and "under N"
// milestones only, never ketones, glucose, calorie restriction or fasting length.
import { db } from "../db";
import { audit } from "../audit";
import { canApprove } from "../mission";
import type { AuthUser } from "../auth/core";
import { getActiveOperation } from "./context";
import { weightHistory } from "./day";
import { weightMilestoneRules } from "@/shared/metrics";
import { dbDate, fromDbDate, type LocalDate } from "@/shared/dates";

const LB = 453.59237;

/** Create/refresh the built-in weight milestones for the active operation. Safe to run often. */
export async function detectWeightMilestones(userId: string) {
  const op = await getActiveOperation(userId);
  if (!op?.startWeightGrams) return { achieved: 0 };
  const startLb = op.startWeightGrams / LB;
  const goalLb = op.goalWeightGrams ? op.goalWeightGrams / LB : null;
  const daily = await weightHistory(userId, fromDbDate(op.startDate));
  const rules = weightMilestoneRules(startLb, goalLb);
  const existing = await db.milestone.findMany({ where: { userId, operationId: op.id, ruleKey: { not: null } } });
  const byKey = new Map(existing.map((m) => [m.ruleKey!, m]));
  let achieved = 0;
  for (const r of rules) {
    const hit = daily.find((d) => r.test({ startLb, currentLb: d.grams / LB, goalLb }))?.date ?? null;
    if (hit) achieved++;
    const m = byKey.get(r.key);
    const achievedOn = hit ? dbDate(hit) : null;
    if (!m) {
      await db.milestone.create({ data: { userId, operationId: op.id, ruleKey: r.key, kind: "WEIGHT", title: r.title, achievedOn } }).catch(() => {}); // concurrent create: unique key
    } else if ((m.achievedOn ? fromDbDate(m.achievedOn) : null) !== hit) {
      // Follows corrections: a deleted or edited weigh-in moves or clears the date.
      await db.milestone.update({ where: { id: m.id }, data: { achievedOn } });
    }
  }
  // Rules that no longer apply (e.g. the goal changed) are removed unless already shared publicly.
  const valid = new Set(rules.map((r) => r.key));
  for (const m of existing) {
    if (valid.has(m.ruleKey!)) continue;
    const shared = await db.publicMilestone.findFirst({ where: { sourceId: m.id, revokedAt: null } });
    if (!shared) await db.milestone.delete({ where: { id: m.id } });
  }
  // Personal weight targets not yet marked achieved: date them from the first recorded weigh-in that reached them.
  const targets = await db.milestone.findMany({ where: { userId, operationId: op.id, ruleKey: null, kind: "WEIGHT", targetWeightGrams: { not: null }, achievedOn: null } });
  for (const t of targets) {
    const losing = t.targetWeightGrams! <= op.startWeightGrams;
    const hit = daily.find((d) => (losing ? d.grams <= t.targetWeightGrams! : d.grams >= t.targetWeightGrams!));
    if (hit) await db.milestone.update({ where: { id: t.id }, data: { achievedOn: dbDate(hit.date) } });
  }
  return { achieved };
}

export async function savePersonalMilestone(userId: string, input: { id?: string | null; title: string; description?: string | null; achievedOn?: LocalDate | null; targetWeightGrams?: number | null }) {
  const op = await getActiveOperation(userId);
  const data = {
    title: input.title.trim().slice(0, 120),
    description: input.description?.trim().slice(0, 500) || null,
    achievedOn: input.achievedOn ? dbDate(input.achievedOn) : null,
    targetWeightGrams: input.targetWeightGrams ?? null,
    kind: (input.targetWeightGrams != null ? "WEIGHT" : "CUSTOM") as "WEIGHT" | "CUSTOM",
  };
  if (input.id) return db.milestone.updateMany({ where: { id: input.id, userId, ruleKey: null }, data });
  return db.milestone.create({ data: { ...data, userId, operationId: op?.id ?? null } });
}

/** Share or stop sharing one achieved milestone on the public site. */
export async function setMilestonePublic(user: AuthUser, id: string, makePublic: boolean) {
  const m = await db.milestone.findFirst({ where: { id, userId: user.id } });
  if (!m) return false;
  const ex = await db.publicMilestone.findFirst({ where: { sourceId: m.id } });
  if (!makePublic) {
    if (ex && !ex.revokedAt) await db.publicMilestone.update({ where: { id: ex.id }, data: { revokedAt: new Date() } });
    await audit(user.id, "milestone.public_revoked", "Milestone", m.id);
    return true;
  }
  if (!canApprove(user) || !m.achievedOn) return false;
  const d = { title: m.title, description: m.description, achievedOn: m.achievedOn, revokedAt: null };
  if (ex) await db.publicMilestone.update({ where: { id: ex.id }, data: d });
  else await db.publicMilestone.create({ data: { ...d, sourceId: m.id } });
  await db.publishingApproval.create({ data: { entityType: "Milestone", entityId: m.id, action: "publish", approvedById: user.id, summary: { title: m.title } } });
  await audit(user.id, "milestone.made_public", "Milestone", m.id);
  return true;
}
