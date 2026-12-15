// Newsletter issue lifecycle: create (sequential issue numbers), edit, revisions, preview,
// approve (immutable snapshot + final HTML/text), reopen, schedule (planning only), confirm SENT
// (never automatic), archive, optional Beehiiv draft post (flag-gated, plan-restricted).
import sharp from "sharp";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { audit } from "../audit";
import { storeImage } from "../media";
import { siteUrl } from "../env";
import { isFeatureEnabled } from "../settings";
import { getBeehiiv, beehiivCreateDraftPost, ProviderError } from "../integrations/beehiiv";
import { resolveBlocks, type Problem } from "./resolve";
import { renderEmail } from "./render";
import { defaultDailyUnchunkTemplate } from "./template";
import { BLOCK_MAP, issueCampaign, makeBlock, type NewsletterBlock } from "@/shared/newsletter";
import { weightChartSvg } from "@/shared/chart-svg";
import { dbDate, fromDbDate, isLocalDate, todayIn, type LocalDate } from "@/shared/dates";
import type { WeightPoint } from "@/shared/calculations";
import type { WeightUnit } from "@/shared/units";
import type { ArticleBlock } from "@/shared/blocks";

export class IssueError extends Error {}

const blockSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.string().refine((t) => !!BLOCK_MAP[t], "Unknown block type"),
  props: z.record(z.string(), z.unknown()),
  style: z.record(z.string(), z.unknown()).default({}),
  data: z.unknown().optional(),
});
export const blocksSchema = z.array(blockSchema).max(80);

export const issueInput = z.object({
  title: z.string().trim().min(1, "Add an internal title.").max(200),
  subject: z.string().trim().min(1, "Add a subject line.").max(200),
  previewText: z.string().trim().max(300).nullable().optional(),
  issueDate: z.string().refine(isLocalDate, "Pick a valid issue date."),
  coverImageId: z.string().nullable().optional(),
  blocks: blocksSchema,
});
export type IssueInput = z.infer<typeof issueInput>;

/** Blocks as stored for editing: resolved data is never persisted on drafts. */
export function cleanBlocks(raw: unknown): NewsletterBlock[] {
  const parsed = blocksSchema.safeParse(raw);
  if (!parsed.success) return [];
  return parsed.data.map((b) => ({ id: b.id, type: b.type, props: b.props, style: b.style as NewsletterBlock["style"], data: null }));
}

async function founderTimezone() {
  const f = await db.user.findFirst({ where: { isFounder: true }, select: { preferences: { select: { timezone: true } } } });
  return f?.preferences?.timezone ?? "America/Chicago";
}

// ── Import from a mission log article ──
const ROLE_MAP: Record<string, string[]> = {
  biggestWin: ["biggestWin"], struggles: ["struggles"], lesson: ["lesson"], family: ["familyMoment"], gratitude: ["gratitude"],
  tomorrow: ["nextMission"], faith: ["prayerFocus"], nsv: ["victories"], milestone: [],
};

export function importFromMissionLog(blocks: NewsletterBlock[], article: { id: string; body: unknown; missionDate: Date | null }): NewsletterBlock[] {
  const body = (Array.isArray(article.body) ? article.body : []) as ArticleBlock[];
  const date = article.missionDate ? fromDbDate(article.missionDate) : null;
  const textFor = (roles: string[]) => body.filter((b) => b.type === "text" && b.role && roles.includes(b.role)).map((b) => String(b.props.html ?? "")).join("");
  const scripture = body.find((b) => b.type === "scripture" && b.role === "scripture");
  return blocks.map((b) => {
    const def = BLOCK_MAP[b.type];
    const props = { ...b.props };
    if (b.type === "missionLog" || (b.type === "featuredArticle" && !(props.articleIds as string[] | undefined)?.length)) props.articleIds = [article.id];
    if (def?.importRole && ROLE_MAP[def.importRole]?.length) {
      const html = textFor(ROLE_MAP[def.importRole]);
      if (html) props.html = html;
    }
    if (b.type === "scripture" && scripture) { props.reference = scripture.props.reference; props.text = scripture.props.text; }
    if (date && def && (def.source === "day" || def.source === "glance") && "date" in props) props.date = date;
    return { ...b, props };
  });
}

// ── Create ──
export async function createIssue(userId: string, opts: { templateId?: string | null; missionLogId?: string | null; issueDate?: LocalDate } = {}) {
  const tpl = opts.templateId
    ? await db.newsletterTemplate.findFirst({ where: { id: opts.templateId, kind: "issue" } })
    : await db.newsletterTemplate.findFirst({ where: { kind: "issue", isDefault: true } });
  let blocks = cleanBlocks(tpl?.blocks ?? defaultDailyUnchunkTemplate());
  // fresh ids so templates and issues never share block ids
  blocks = blocks.map((b) => ({ ...makeBlock(b.type), props: b.props, style: b.style }));
  let title = "The Daily Unchunk";
  let subject = tpl?.subject || "The Daily Unchunk";
  let previewText = tpl?.previewText ?? null;
  let missionLogId: string | null = null;
  if (opts.missionLogId) {
    const a = await db.article.findUnique({ where: { id: opts.missionLogId }, select: { id: true, title: true, excerpt: true, body: true, missionDate: true, type: true, isDevSeed: true } });
    if (!a) throw new IssueError("That mission log wasn't found.");
    if (a.isDevSeed) throw new IssueError("Development seed content can't be used in a real issue.");
    blocks = importFromMissionLog(blocks, a);
    title = a.title;
    subject = `The Daily Unchunk: ${a.title}`;
    previewText = a.excerpt ?? previewText;
    missionLogId = a.id;
  }
  const issueDate = opts.issueDate ?? todayIn(await founderTimezone());
  for (let attempt = 0; attempt < 5; attempt++) {
    const max = await db.newsletterIssue.aggregate({ _max: { issueNumber: true } });
    const issueNumber = (max._max.issueNumber ?? 0) + 1;
    try {
      const issue = await db.newsletterIssue.create({
        data: {
          issueNumber, title, subject: subject.replace("The Daily Unchunk", `The Daily Unchunk #${String(issueNumber).padStart(3, "0")}`), previewText,
          issueDate: dbDate(issueDate), templateId: tpl?.id ?? null, blocks: blocks as never, utmCampaign: issueCampaign(issueNumber), missionLogId,
        },
      });
      await audit(userId, "newsletter.create", "NewsletterIssue", issue.id, { issueNumber });
      return issue;
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") continue; // number taken concurrently — retry
      throw e;
    }
  }
  throw new IssueError("Couldn't reserve an issue number. Try again.");
}

// ── Edit ──
async function getEditable(id: string) {
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue) throw new IssueError("Issue not found.");
  if (issue.status !== "DRAFT") throw new IssueError("This issue is approved and locked. Reopen it to make changes.");
  return issue;
}

export async function saveIssue(userId: string, id: string, raw: unknown, opts: { revision?: boolean; note?: string } = {}) {
  const parsed = issueInput.safeParse(raw);
  if (!parsed.success) throw new IssueError(parsed.error.issues[0]?.message ?? "Invalid issue.");
  await getEditable(id);
  const v = parsed.data;
  if (v.coverImageId) {
    const ok = await db.mediaAsset.findFirst({ where: { id: v.coverImageId, visibility: "PUBLIC" } });
    if (!ok) throw new IssueError("The cover image must be from the public media library.");
  }
  const blocks = cleanBlocks(v.blocks);
  const issue = await db.newsletterIssue.update({
    where: { id },
    data: { title: v.title, subject: v.subject, previewText: v.previewText || null, issueDate: dbDate(v.issueDate), coverImageId: v.coverImageId || null, blocks: blocks as never },
  });
  if (opts.revision) await createRevision(id, blocks, opts.note);
  return issue;
}

export async function createRevision(issueId: string, blocks: NewsletterBlock[], note?: string) {
  const last = await db.newsletterRevision.findFirst({ where: { issueId }, orderBy: { createdAt: "desc" } });
  if (last && JSON.stringify(last.blocks) === JSON.stringify(blocks)) return last;
  const rev = await db.newsletterRevision.create({ data: { issueId, blocks: blocks as never, note: note ?? null } });
  // keep the 50 most recent
  const old = await db.newsletterRevision.findMany({ where: { issueId }, orderBy: { createdAt: "desc" }, skip: 50, select: { id: true } });
  if (old.length) await db.newsletterRevision.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
  return rev;
}

export async function restoreRevision(userId: string, issueId: string, revisionId: string) {
  const issue = await getEditable(issueId);
  const rev = await db.newsletterRevision.findFirst({ where: { id: revisionId, issueId } });
  if (!rev) throw new IssueError("Revision not found.");
  await createRevision(issueId, cleanBlocks(issue.blocks), "Before restore");
  await db.newsletterIssue.update({ where: { id: issueId }, data: { blocks: rev.blocks as never } });
  await audit(userId, "newsletter.restore_revision", "NewsletterIssue", issueId, { revisionId });
}

// ── Preview ──
export async function previewIssue(issue: { issueNumber: number; issueDate: Date | LocalDate; subject: string; previewText: string | null; utmCampaign: string; blocks: unknown; isDevSeed?: boolean }) {
  const issueDate = typeof issue.issueDate === "string" ? issue.issueDate : fromDbDate(issue.issueDate);
  const { blocks, problems } = await resolveBlocks(cleanBlocks(issue.blocks), { issueNumber: issue.issueNumber, issueDate, campaign: issue.utmCampaign, devSample: issue.isDevSeed });
  const out = renderEmail(blocks, { issueNumber: issue.issueNumber, issueDate, subject: issue.subject, previewText: issue.previewText, mode: "preview" });
  return { ...out, problems };
}

export type IssueProblem = Problem;

export function blockers(problems: Problem[]) {
  return problems.filter((p) => p.level === "blocker");
}

// ── Approve ──
async function chartImages(userId: string, issueNumber: number, blocks: NewsletterBlock[]) {
  for (const b of blocks) {
    if (BLOCK_MAP[b.type]?.renderer !== "chart" || !b.data) continue;
    const d = b.data as { points: WeightPoint[]; avg: WeightPoint[]; unit: WeightUnit; goalGrams: number | null; imageUrl?: string | null };
    const svg = weightChartSvg(d.points, d.avg, d.unit, d.goalGrams);
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    const asset = await storeImage(png, "image/png", { ownerId: userId, visibility: "PUBLIC", kind: "newsletter_chart", alt: "Chart of published weigh-ins and the 7-day average", folder: "Newsletter", tags: [`issue-${issueNumber}`], skipProcessing: true, mimeType: "image/png" });
    b.data = { ...d, imageUrl: siteUrl(`/media/${asset.id}`), mediaId: asset.id };
  }
}

export async function approveIssue(userId: string, id: string, opts: { confirmReviewed: boolean }) {
  if (!opts.confirmReviewed) throw new IssueError("Confirm you've reviewed the preview, links and every number before approving.");
  const issue = await getEditable(id);
  const issueDate = fromDbDate(issue.issueDate);
  const { blocks, problems } = await resolveBlocks(cleanBlocks(issue.blocks), { issueNumber: issue.issueNumber, issueDate, campaign: issue.utmCampaign, devSample: issue.isDevSeed });
  const bl = blockers(problems);
  if (bl.length) throw new IssueError(`Fix before approving: ${bl.map((b) => b.message).join(" ")}`);
  await chartImages(userId, issue.issueNumber, blocks);
  const { html, text } = renderEmail(blocks, { issueNumber: issue.issueNumber, issueDate, subject: issue.subject, previewText: issue.previewText, mode: "email" });
  const approvedAt = new Date();
  const snapshot = { version: 1, approvedAt: approvedAt.toISOString(), approvedById: userId, issueNumber: issue.issueNumber, issueDate, subject: issue.subject, previewText: issue.previewText, utmCampaign: issue.utmCampaign, blocks, warnings: problems };
  // Conditional update: only a DRAFT can become APPROVED (guards double-clicks / concurrent edits).
  const r = await db.newsletterIssue.updateMany({ where: { id, status: "DRAFT", updatedAt: issue.updatedAt }, data: { status: "APPROVED", snapshot: snapshot as never, html, text, approvedAt, approvedById: userId } });
  if (!r.count) throw new IssueError("The issue changed while approving. Reload and try again.");
  await createRevision(id, cleanBlocks(issue.blocks), `Approved issue #${issue.issueNumber}`);
  await db.newsletterDelivery.create({ data: { issueId: id, provider: "internal", action: "approve", status: "ok", detail: { warnings: problems.length } } });
  await audit(userId, "newsletter.approve", "NewsletterIssue", id, { issueNumber: issue.issueNumber });
  return { warnings: problems };
}

export async function reopenIssue(userId: string, id: string) {
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue) throw new IssueError("Issue not found.");
  if (issue.status !== "APPROVED" && issue.status !== "SCHEDULED") throw new IssueError(issue.status === "SENT" ? "Sent issues can't be reopened — they're a permanent record." : "Only approved issues can be reopened.");
  await db.newsletterDelivery.create({ data: { issueId: id, provider: "internal", action: "reopen", status: "ok", detail: { previousApprovedAt: issue.approvedAt?.toISOString() ?? null } } });
  await db.newsletterIssue.update({ where: { id }, data: { status: "DRAFT", snapshot: Prisma.DbNull, html: null, text: null, approvedAt: null, approvedById: null, scheduledFor: null } });
  await audit(userId, "newsletter.reopen", "NewsletterIssue", id);
}

/** Planning only: records when you intend to send it in Beehiiv. It does NOT send anything. */
export async function setPlannedSend(userId: string, id: string, when: Date | null) {
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue || (issue.status !== "APPROVED" && issue.status !== "SCHEDULED")) throw new IssueError("Approve the issue first.");
  await db.newsletterIssue.update({ where: { id }, data: { scheduledFor: when, status: when ? "SCHEDULED" : "APPROVED" } });
  await audit(userId, "newsletter.plan_send", "NewsletterIssue", id, { when: when?.toISOString() ?? null });
}

/** Marks SENT only after explicit human confirmation that it actually went out. */
export async function confirmSent(userId: string, id: string, input: { confirmation: string; externalUrl?: string | null; sentAt?: Date | null }) {
  if (input.confirmation.trim().toUpperCase() !== "SENT") throw new IssueError('Type SENT to confirm the issue was actually sent from your email platform.');
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue || (issue.status !== "APPROVED" && issue.status !== "SCHEDULED")) throw new IssueError("Only an approved issue can be marked as sent.");
  if (issue.isDevSeed && process.env.NODE_ENV === "production") throw new IssueError("This is a development sample issue; it can't be marked as sent in production.");
  const url = input.externalUrl?.trim() || null;
  if (url && !/^https:\/\//.test(url)) throw new IssueError("The web version link must start with https://");
  await db.newsletterIssue.update({ where: { id }, data: { status: "SENT", sentAt: input.sentAt ?? new Date(), sentConfirmedBy: userId, externalUrl: url ?? issue.externalUrl } });
  await db.newsletterDelivery.create({ data: { issueId: id, provider: "manual", action: "confirm_sent", status: "ok", detail: { externalUrl: url } } });
  await audit(userId, "newsletter.confirm_sent", "NewsletterIssue", id, { issueNumber: issue.issueNumber });
}

export async function setArchived(userId: string, id: string, archived: boolean) {
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue) throw new IssueError("Issue not found.");
  if (archived && issue.status !== "SENT") throw new IssueError("Only sent issues can be archived.");
  if (!archived && issue.status !== "ARCHIVED") throw new IssueError("This issue isn't archived.");
  await db.newsletterIssue.update({ where: { id }, data: { status: archived ? "ARCHIVED" : "SENT" } });
  await audit(userId, archived ? "newsletter.archive" : "newsletter.unarchive", "NewsletterIssue", id);
}

/** Delete is only allowed for a never-approved draft that is the newest issue (keeps numbers sequential). */
export async function deleteIssue(userId: string, id: string) {
  const issue = await db.newsletterIssue.findUnique({ where: { id }, include: { deliveries: { where: { action: "approve" }, take: 1 } } });
  if (!issue) throw new IssueError("Issue not found.");
  if (issue.status !== "DRAFT" || issue.deliveries.length) throw new IssueError("Only a draft that was never approved can be deleted.");
  const max = await db.newsletterIssue.aggregate({ _max: { issueNumber: true } });
  if (max._max.issueNumber !== issue.issueNumber) throw new IssueError("Only the newest issue can be deleted, so issue numbers stay sequential. Reuse this draft instead.");
  await db.newsletterIssue.delete({ where: { id } });
  await audit(userId, "newsletter.delete", "NewsletterIssue", id, { issueNumber: issue.issueNumber });
}

export async function duplicateIssue(userId: string, id: string) {
  const src = await db.newsletterIssue.findUnique({ where: { id } });
  if (!src) throw new IssueError("Issue not found.");
  const created = await createIssue(userId, { templateId: null });
  const blocks = cleanBlocks(src.blocks).map((b) => ({ ...makeBlock(b.type), props: b.props, style: b.style }));
  return db.newsletterIssue.update({ where: { id: created.id }, data: { title: `${src.title} (copy)`, previewText: src.previewText, blocks: blocks as never, templateId: src.templateId } });
}

// ── Beehiiv (optional, flag-gated) ──
export async function sendDraftToBeehiiv(userId: string, id: string) {
  if (!(await isFeatureEnabled("beehiiv_post_creation"))) throw new IssueError("Beehiiv post creation is turned off. Use the manual export (copy HTML) instead.");
  const b = await getBeehiiv();
  if (!b || b.status !== "connected") throw new IssueError("Connect and test Beehiiv in Admin → Integrations first.");
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue || !issue.html || (issue.status !== "APPROVED" && issue.status !== "SCHEDULED")) throw new IssueError("Approve the issue first.");
  if (issue.isDevSeed) throw new IssueError("Development sample issues are never sent to Beehiiv.");
  try {
    const r = await beehiivCreateDraftPost({ title: issue.subject, subtitle: issue.previewText, html: issue.html });
    await db.newsletterIssue.update({ where: { id }, data: { externalId: r.id ?? issue.externalId, externalUrl: r.url ?? issue.externalUrl } });
    await db.newsletterDelivery.create({ data: { issueId: id, provider: "beehiiv", action: "create_draft_post", status: "ok", detail: { id: r.id, status: r.status } } });
    await audit(userId, "newsletter.beehiiv_draft", "NewsletterIssue", id);
    return r;
  } catch (e) {
    const msg = e instanceof ProviderError ? e.message : "Beehiiv request failed.";
    await db.newsletterDelivery.create({ data: { issueId: id, provider: "beehiiv", action: "create_draft_post", status: "error", detail: { message: msg.slice(0, 300), status: (e as ProviderError).status ?? null } } });
    throw new IssueError(`${msg} The issue was not changed — you can still export it manually.`);
  }
}
