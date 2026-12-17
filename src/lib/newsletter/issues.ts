// Newsletter issue lifecycle: create (sequential issue numbers), edit, revisions, preview,
// approve / publish to website (immutable snapshot + final HTML/text), reopen, archive, and Beehiiv
// drafts (Beehiiv handles ads, final edits, testing and sending).
import sharp from "sharp";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { audit } from "../audit";
import { storeImage } from "../media";
import { siteUrl } from "../env";
import { getBeehiiv, beehiivCreateDraftPost, beehiivDeleteDraft, beehiivGetPost, editorUrlFor, learnEditorTemplate, saveEditorUrlTemplate, ProviderError } from "../integrations/beehiiv";
import { resolveBlocks, type Problem } from "./resolve";
import { renderEmail, renderEmailSections } from "./render";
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
  let title = "The Daily UnChunk";
  let subject = tpl?.subject || "The Daily UnChunk";
  let previewText = tpl?.previewText ?? null;
  let missionLogId: string | null = null;
  if (opts.missionLogId) {
    const a = await db.article.findUnique({ where: { id: opts.missionLogId }, select: { id: true, title: true, excerpt: true, body: true, missionDate: true, type: true, isDevSeed: true } });
    if (!a) throw new IssueError("That mission log wasn't found.");
    if (a.isDevSeed) throw new IssueError("Development seed content can't be used in a real issue.");
    blocks = importFromMissionLog(blocks, a);
    title = a.title;
    subject = `The Daily UnChunk: ${a.title}`;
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
          issueNumber, title, subject: subject.replace("The Daily UnChunk", `The Daily UnChunk #${String(issueNumber).padStart(3, "0")}`), previewText,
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
  if (issue.webPublishedAt) throw new IssueError("This issue is on the website. Unpublish it from the website first, then reopen it.");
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

// ── Beehiiv drafts ──
// Beehiiv is the delivery platform: Unchunk HQ only ever creates DRAFTS there. Ads, final edits,
// test emails, scheduling and sending all happen in Beehiiv.

/** Fully resolved content for an issue: the frozen snapshot once published, otherwise the saved draft. */
async function contentFor(userId: string, issue: NonNullable<Awaited<ReturnType<typeof db.newsletterIssue.findUnique>>>) {
  const issueDate = fromDbDate(issue.issueDate);
  const snap = issue.snapshot as { blocks?: NewsletterBlock[] } | null;
  if (issue.status !== "DRAFT" && snap?.blocks) return { blocks: snap.blocks, issueDate };
  const { blocks, problems } = await resolveBlocks(cleanBlocks(issue.blocks), { issueNumber: issue.issueNumber, issueDate, campaign: issue.utmCampaign, devSample: issue.isDevSeed });
  const bl = blockers(problems);
  if (bl.length) throw new IssueError(`Fix these first: ${bl.map((b) => b.message).join(" ")}`);
  await chartImages(userId, issue.issueNumber, blocks);
  return { blocks, issueDate };
}

export function issueArchiveUrl(issueNumber: number) {
  return siteUrl(`/newsletter/issues/${issueNumber}`);
}

/**
 * Save Draft to Beehiiv (first time) or Update Beehiiv Draft (replace: true).
 * Beehiiv's API can't edit an existing post, so an update creates a fresh draft and then deletes the
 * old one — only after the founder confirms, and only if Beehiiv says the old post is still a draft.
 * Nothing is ever scheduled or sent.
 */
export async function syncBeehiivDraft(userId: string, id: string, opts: { replace?: boolean; confirmOverwrite?: boolean } = {}) {
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue) throw new IssueError("Issue not found.");
  if (issue.isDevSeed) throw new IssueError("Development sample issues are never sent to Beehiiv.");
  if (!(await getBeehiiv())) throw new IssueError("Beehiiv isn't set up. Add BEEHIIV_API_KEY and BEEHIIV_PUBLICATION_ID in Railway, then test the connection in System → Integrations.");
  let old = issue.beehiivPostId;
  if (old) {
    const cur = await beehiivGetPost(old).catch((e: unknown) => { throw new IssueError(`Couldn't check the existing Beehiiv draft: ${(e as Error).message}`); });
    if (!cur) old = null; // deleted in Beehiiv: a new draft is simply created
    else {
      if (!opts.replace) throw new IssueError("This issue already has a Beehiiv draft. Use “Update Beehiiv Draft”.");
      if (!opts.confirmOverwrite) throw new IssueError("Confirm that updating replaces the Beehiiv draft, including any ads or edits you made in Beehiiv.");
      if (cur.status !== "draft") throw new IssueError(`The Beehiiv post is already ${cur.status === "confirmed" ? "scheduled or sent" : cur.status}, so it can't be replaced. Make any changes in Beehiiv.`);
    }
  } else if (opts.replace) throw new IssueError("There's no Beehiiv draft to update yet.");

  const { blocks, issueDate } = await contentFor(userId, issue);
  const meta = { issueNumber: issue.issueNumber, issueDate, subject: issue.subject, previewText: issue.previewText, mode: "email" as const };
  const sections = renderEmailSections(blocks, meta);
  if (!sections.length) throw new IssueError("The newsletter is empty.");
  const input = {
    title: issue.title || issue.subject,
    subtitle: issue.previewText,
    subject: issue.subject,
    previewText: issue.previewText,
    sections,
    thumbnailUrl: issue.coverImageId ? siteUrl(`/media/${issue.coverImageId}`) : null,
    liveUrl: issue.webPublishedAt ? issueArchiveUrl(issue.issueNumber) : siteUrl("/newsletter"),
  };
  const action = old ? "replace_draft" : "create_draft";
  let created: { id: string; status: string };
  try {
    created = await beehiivCreateDraftPost(input);
  } catch (e) {
    const msg = e instanceof ProviderError ? e.message : "Beehiiv request failed.";
    await db.newsletterDelivery.create({ data: { issueId: id, provider: "beehiiv", action, status: "error", detail: { message: msg.slice(0, 300), status: (e as ProviderError).status ?? null } } });
    throw new IssueError(`${msg} Nothing was changed. You can still use Export → Copy HTML as a backup.`);
  }
  if (created.status !== "draft") {
    await db.newsletterDelivery.create({ data: { issueId: id, provider: "beehiiv", action, status: "error", detail: { postId: created.id, status: created.status } } });
    throw new IssueError(`Beehiiv reports the new post as “${created.status}”, not a draft. Check it in Beehiiv right away.`);
  }
  let note: string | null = null;
  if (old) {
    try { await beehiivDeleteDraft(old); } catch (e) { note = `The previous Beehiiv draft couldn't be removed (${(e as Error).message}). Delete the older copy in Beehiiv.`; }
  }
  const cfg = (await getBeehiiv())?.config;
  const now = new Date();
  await db.newsletterIssue.update({ where: { id }, data: { beehiivPostId: created.id, beehiivEditorUrl: editorUrlFor(cfg?.editorUrlTemplate, created.id), beehiivSyncedAt: now } });
  await db.newsletterDelivery.create({ data: { issueId: id, provider: "beehiiv", action, status: note ? "warning" : "ok", detail: { postId: created.id, replaced: old, sections: sections.length, note } } });
  await audit(userId, `newsletter.beehiiv_${action}`, "NewsletterIssue", id, { postId: created.id });
  return { postId: created.id, replaced: !!old, note };
}

/** Saves the editor address of this issue's draft, and learns the pattern for future drafts. */
export async function setBeehiivEditorUrl(userId: string, id: string, pasted: string) {
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue?.beehiivPostId) throw new IssueError("Save a draft to Beehiiv first.");
  const learned = learnEditorTemplate(pasted, issue.beehiivPostId);
  if (!learned) throw new IssueError("Paste the address of this draft from your browser while it's open in Beehiiv's editor (it starts with https:// and contains this draft's ID).");
  await saveEditorUrlTemplate(learned.template);
  await db.newsletterIssue.update({ where: { id }, data: { beehiivEditorUrl: learned.url } });
  await audit(userId, "newsletter.beehiiv_editor_link", "NewsletterIssue", id);
}

// ── Website archive (independent of Beehiiv) ──

/** Publish to Website: freezes the content (approval) and adds it to the public archive. */
export async function publishToWebsite(userId: string, id: string, opts: { confirmReviewed: boolean }) {
  if (!opts.confirmReviewed) throw new IssueError("Confirm you've reviewed the preview, links and every number first.");
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue) throw new IssueError("Issue not found.");
  if (issue.isDevSeed) throw new IssueError("Development sample issues can never appear in the public archive.");
  if (issue.status === "ARCHIVED") throw new IssueError("Restore this issue first.");
  if (issue.status === "DRAFT") await approveIssue(userId, id, opts);
  await db.newsletterIssue.update({ where: { id }, data: { webPublishedAt: issue.webPublishedAt ?? new Date() } });
  await db.newsletterDelivery.create({ data: { issueId: id, provider: "website", action: "publish", status: "ok" } });
  await audit(userId, "newsletter.publish_web", "NewsletterIssue", id, { issueNumber: issue.issueNumber });
}

export async function unpublishFromWebsite(userId: string, id: string) {
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue?.webPublishedAt) throw new IssueError("This issue isn't on the website.");
  await db.newsletterIssue.update({ where: { id }, data: { webPublishedAt: null } });
  await db.newsletterDelivery.create({ data: { issueId: id, provider: "website", action: "unpublish", status: "ok" } });
  await audit(userId, "newsletter.unpublish_web", "NewsletterIssue", id);
}
