"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertPermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import * as issues from "@/lib/newsletter/issues";
import { cleanBlocks } from "@/lib/newsletter/issues";
import { fromDbDate } from "@/shared/dates";

type R = { ok: boolean; error?: string; savedAt?: string; message?: string };

function fail(e: unknown): R {
  if (e instanceof issues.IssueError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Something went wrong. Your changes are still in the designer — try again." };
}

export async function newIssueAction(fd: FormData) {
  const u = await assertPermission("newsletters.manage");
  let id: string;
  try {
    const issue = await issues.createIssue(u.id, { templateId: (fd.get("templateId") as string) || null, missionLogId: (fd.get("missionLogId") as string) || null });
    id = issue.id;
  } catch (e) {
    if (e instanceof issues.IssueError) redirect(`/admin/newsletters?msg=${encodeURIComponent("⚠️ " + e.message)}`);
    throw e;
  }
  redirect(`/admin/newsletters/${id}`);
}

export async function saveIssueAction(id: string, data: unknown, opts: { revision?: boolean } = {}): Promise<R> {
  const u = await assertPermission("newsletters.manage");
  try {
    await issues.saveIssue(u.id, id, data, { revision: opts.revision, note: opts.revision ? "Manual save" : undefined });
    return { ok: true, savedAt: new Date().toISOString() };
  } catch (e) { return fail(e); }
}

export async function previewIssueAction(id: string, data: unknown): Promise<{ ok: boolean; html?: string; text?: string; problems?: issues.IssueProblem[]; error?: string }> {
  await assertPermission("newsletters.manage");
  const issue = await db.newsletterIssue.findUnique({ where: { id } });
  if (!issue) return { ok: false, error: "Issue not found." };
  const parsed = issues.issueInput.safeParse(data);
  // Approved issues always preview their frozen HTML.
  if (issue.status !== "DRAFT" && issue.html) return { ok: true, html: issue.html, text: issue.text ?? "", problems: [] };
  try {
    const src = parsed.success
      ? { ...issue, subject: parsed.data.subject, previewText: parsed.data.previewText ?? null, issueDate: parsed.data.issueDate, blocks: parsed.data.blocks }
      : { ...issue, issueDate: fromDbDate(issue.issueDate) };
    const r = await issues.previewIssue(src);
    return { ok: true, html: r.html, text: r.text, problems: r.problems };
  } catch (e) {
    const f = fail(e);
    return { ok: false, error: f.error };
  }
}

export async function approveIssueAction(id: string, confirmReviewed: boolean): Promise<R> {
  const u = await assertPermission("newsletters.approve");
  try {
    const r = await issues.approveIssue(u.id, id, { confirmReviewed });
    revalidatePath(`/admin/newsletters/${id}`);
    return { ok: true, message: r.warnings.length ? `Approved with ${r.warnings.length} note(s): skipped blocks won't appear.` : "Approved. The final email is locked." };
  } catch (e) { return fail(e); }
}

async function back(id: string, fn: () => Promise<unknown>, ok: string) {
  try {
    await fn();
  } catch (e) {
    if (e instanceof issues.IssueError) redirect(`/admin/newsletters/${id}?msg=${encodeURIComponent("⚠️ " + e.message)}`);
    throw e;
  }
  revalidatePath("/admin/newsletters");
  revalidatePath("/newsletter");
  redirect(`/admin/newsletters/${id}?msg=${encodeURIComponent(ok)}`);
}

export async function reopenIssueAction(fd: FormData) {
  const u = await assertPermission("newsletters.approve");
  const id = String(fd.get("id"));
  await back(id, () => issues.reopenIssue(u.id, id), "Reopened for editing. Approve again when ready.");
}

export async function planSendAction(fd: FormData) {
  const u = await assertPermission("newsletters.approve");
  const id = String(fd.get("id"));
  const raw = String(fd.get("when") || "");
  const when = raw ? new Date(raw) : null;
  if (when && Number.isNaN(when.getTime())) redirect(`/admin/newsletters/${id}?msg=${encodeURIComponent("⚠️ Pick a valid date and time.")}`);
  await back(id, () => issues.setPlannedSend(u.id, id, when), when ? "Planned send time saved. Remember to schedule it in your email platform too." : "Planned send time cleared.");
}

export async function confirmSentAction(fd: FormData) {
  const u = await assertPermission("newsletters.approve");
  const id = String(fd.get("id"));
  const sentAtRaw = String(fd.get("sentAt") || "");
  await back(id, () => issues.confirmSent(u.id, id, { confirmation: String(fd.get("confirmation") || ""), externalUrl: String(fd.get("externalUrl") || ""), sentAt: sentAtRaw ? new Date(sentAtRaw) : null }), "Marked as sent. It now appears in the public archive.");
}

export async function archiveIssueAction(fd: FormData) {
  const u = await assertPermission("newsletters.approve");
  const id = String(fd.get("id"));
  const archived = fd.get("archived") === "1";
  await back(id, () => issues.setArchived(u.id, id, archived), archived ? "Archived." : "Restored to sent.");
}

/** Save Draft to Beehiiv / Update Beehiiv Draft. Only ever creates drafts; never schedules or sends. */
export async function beehiivSyncAction(id: string, opts: { replace?: boolean; confirmOverwrite?: boolean } = {}): Promise<R> {
  const u = await assertPermission("newsletters.approve");
  try {
    const r = await issues.syncBeehiivDraft(u.id, id, opts);
    revalidatePath(`/admin/newsletters/${id}`);
    const base = r.replaced ? "Beehiiv draft updated. Open it in Beehiiv to add ads and send." : "Draft saved to Beehiiv. Open it in Beehiiv to add ads, test and send.";
    return { ok: true, message: r.note ? `${base} ⚠️ ${r.note}` : base };
  } catch (e) { return fail(e); }
}

export async function beehiivEditorLinkAction(fd: FormData) {
  const u = await assertPermission("newsletters.approve");
  const id = String(fd.get("id"));
  await back(id, () => issues.setBeehiivEditorUrl(u.id, id, String(fd.get("editorUrl") || "")), "Saved. “Open in Beehiiv” now goes straight to this draft, and future drafts too.");
}

/** Publish to Website: locks the content and adds it to the public archive. Independent of Beehiiv. */
export async function publishWebAction(id: string, confirmReviewed: boolean): Promise<R> {
  const u = await assertPermission("newsletters.approve");
  try {
    await issues.publishToWebsite(u.id, id, { confirmReviewed });
    revalidatePath(`/admin/newsletters/${id}`);
    revalidatePath("/newsletter");
    revalidatePath("/newsletter/issues/[number]", "page");
    return { ok: true, message: "Published to OperationUnchunk.com. It's now in the public newsletter archive." };
  } catch (e) { return fail(e); }
}

export async function unpublishWebAction(fd: FormData) {
  const u = await assertPermission("newsletters.approve");
  const id = String(fd.get("id"));
  revalidatePath("/newsletter/issues/[number]", "page");
  await back(id, () => issues.unpublishFromWebsite(u.id, id), "Removed from the website archive. Reopen it to make changes.");
}

export async function restoreIssueRevisionAction(fd: FormData) {
  const u = await assertPermission("newsletters.manage");
  const id = String(fd.get("id"));
  await back(id, () => issues.restoreRevision(u.id, id, String(fd.get("revisionId"))), "Revision restored.");
}

export async function duplicateIssueAction(fd: FormData) {
  const u = await assertPermission("newsletters.manage");
  const issue = await issues.duplicateIssue(u.id, String(fd.get("id")));
  redirect(`/admin/newsletters/${issue.id}`);
}

export async function deleteIssueAction(fd: FormData) {
  const u = await assertPermission("newsletters.manage");
  const id = String(fd.get("id"));
  try {
    await issues.deleteIssue(u.id, id);
  } catch (e) {
    if (e instanceof issues.IssueError) redirect(`/admin/newsletters/${id}?msg=${encodeURIComponent("⚠️ " + e.message)}`);
    throw e;
  }
  redirect(`/admin/newsletters?msg=${encodeURIComponent("Draft deleted.")}`);
}

// ── Templates, reusable blocks, welcome email ──
const templateInput = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).nullable().optional(),
  subject: z.string().trim().max(200).nullable().optional(),
  previewText: z.string().trim().max(300).nullable().optional(),
  blocks: issues.blocksSchema,
});

export async function saveTemplateFromIssueAction(issueId: string, name: string): Promise<R> {
  const u = await assertPermission("newsletters.manage");
  const issue = await db.newsletterIssue.findUnique({ where: { id: issueId } });
  if (!issue) return { ok: false, error: "Issue not found." };
  const nm = name.trim().slice(0, 120);
  if (!nm) return { ok: false, error: "Name the template." };
  const t = await db.newsletterTemplate.create({ data: { kind: "issue", name: nm, blocks: cleanBlocks(issue.blocks) as never } });
  await audit(u.id, "newsletter.template_create", "NewsletterTemplate", t.id);
  return { ok: true, message: `Template “${nm}” saved.` };
}

export async function saveTemplateAction(id: string, data: unknown): Promise<R> {
  const u = await assertPermission("newsletters.manage");
  const p = templateInput.safeParse(data);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Invalid template." };
  const t = await db.newsletterTemplate.findUnique({ where: { id } });
  if (!t) return { ok: false, error: "Template not found." };
  await db.newsletterTemplate.update({ where: { id }, data: { name: p.data.name, description: p.data.description || null, subject: p.data.subject || null, previewText: p.data.previewText || null, blocks: cleanBlocks(p.data.blocks) as never } });
  await audit(u.id, "newsletter.template_save", "NewsletterTemplate", id);
  revalidatePath("/admin/newsletters/templates");
  return { ok: true, savedAt: new Date().toISOString() };
}

export async function templateAdminAction(fd: FormData) {
  const u = await assertPermission("newsletters.manage");
  const id = String(fd.get("id"));
  const op = String(fd.get("op"));
  const t = await db.newsletterTemplate.findUnique({ where: { id } });
  if (!t) redirect("/admin/newsletters/templates?msg=" + encodeURIComponent("⚠️ Template not found."));
  if (op === "default" && t.kind === "issue") {
    await db.$transaction([db.newsletterTemplate.updateMany({ where: { kind: "issue" }, data: { isDefault: false } }), db.newsletterTemplate.update({ where: { id }, data: { isDefault: true } })]);
  } else if (op === "delete") {
    if (t.kind === "welcome" || t.isDefault) redirect("/admin/newsletters/templates?msg=" + encodeURIComponent("⚠️ The default template and the welcome email can't be deleted."));
    await db.newsletterTemplate.delete({ where: { id } });
  } else if (op === "duplicate") {
    await db.newsletterTemplate.create({ data: { kind: "issue", name: `${t.name} (copy)`, description: t.description, subject: t.subject, previewText: t.previewText, blocks: t.blocks as never } });
  }
  await audit(u.id, `newsletter.template_${op}`, "NewsletterTemplate", id);
  revalidatePath("/admin/newsletters/templates");
  redirect("/admin/newsletters/templates?msg=" + encodeURIComponent("Done."));
}

export async function saveReusableBlockAction(name: string, block: unknown): Promise<R> {
  const u = await assertPermission("newsletters.manage");
  const b = cleanBlocks([block]);
  const nm = name.trim().slice(0, 120);
  if (!b.length || !nm) return { ok: false, error: "Name the block." };
  const row = await db.reusableBlock.create({ data: { name: nm, scope: "newsletter", block: b[0] as never } });
  await audit(u.id, "newsletter.reusable_create", "ReusableBlock", row.id);
  return { ok: true, message: `Saved “${nm}” to reusable blocks.` };
}

export async function deleteReusableBlockAction(fd: FormData) {
  const u = await assertPermission("newsletters.manage");
  const id = String(fd.get("id"));
  await db.reusableBlock.deleteMany({ where: { id, scope: "newsletter" } });
  await audit(u.id, "newsletter.reusable_delete", "ReusableBlock", id);
  revalidatePath("/admin/newsletters/templates");
  redirect("/admin/newsletters/templates?msg=" + encodeURIComponent("Reusable block deleted."));
}

export async function previewTemplateAction(data: { subject: string; previewText: string | null; blocks: unknown; kind?: string }): Promise<{ ok: boolean; html?: string; text?: string; problems?: issues.IssueProblem[]; error?: string }> {
  await assertPermission("newsletters.manage");
  try {
    const r = await issues.previewIssue({ issueNumber: 0, issueDate: new Date(), subject: data.subject || "(no subject)", previewText: data.previewText, utmCampaign: data.kind === "welcome" ? "welcome-email" : "template-preview", blocks: data.blocks });
    return { ok: true, html: r.html, text: r.text, problems: r.problems };
  } catch (e) {
    return { ok: false, error: fail(e).error };
  }
}

// ── Today's Mission Report block (owner's own tracking data only) ──
export async function missionReportOptionsAction(date: string) {
  const u = await assertPermission("newsletters.manage");
  const { reportOptions, ReportError } = await import("@/lib/newsletter/mission-report");
  try {
    return { ok: true as const, options: await reportOptions(u, date) };
  } catch (e) {
    if (e instanceof ReportError) return { ok: false as const, error: e.message };
    throw e;
  }
}

const reportSel = z.object({
  metrics: z.array(z.string().max(40)).max(20).default([]),
  milestoneIds: z.array(z.string().max(40)).max(20).default([]),
  journal: z.array(z.object({ id: z.string().max(40), sections: z.array(z.string().max(40)).max(10) })).max(10).default([]),
  photoIds: z.array(z.string().max(40)).max(10).default([]),
});

export async function fillMissionReportAction(date: string, selection: unknown) {
  const u = await assertPermission("newsletters.manage");
  const { buildMissionReport, ReportError } = await import("@/lib/newsletter/mission-report");
  const sel = reportSel.safeParse(selection);
  if (!sel.success) return { ok: false as const, error: "Invalid selection." };
  try {
    return { ok: true as const, report: await buildMissionReport(u, date, sel.data) };
  } catch (e) {
    if (e instanceof ReportError) return { ok: false as const, error: e.message };
    throw e;
  }
}
