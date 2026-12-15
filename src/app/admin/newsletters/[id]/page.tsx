import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermissionPage } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { db } from "@/lib/db";
import { isFeatureEnabled } from "@/lib/settings";
import { getBeehiiv } from "@/lib/integrations/beehiiv";
import { cleanBlocks } from "@/lib/newsletter/issues";
import { AdminHeader, Card, Flash } from "@/components/admin/ui";
import { Alert } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/ui/client";
import { NewsletterDesigner, type RefItem } from "@/components/admin/NewsletterDesigner";
import { fromDbDate } from "@/shared/dates";
import type { NewsletterBlock } from "@/shared/newsletter";
import { reopenIssueAction, planSendAction, confirmSentAction, archiveIssueAction, beehiivDraftAction, restoreIssueRevisionAction, duplicateIssueAction, deleteIssueAction } from "../actions";

export const metadata = { title: "Newsletter issue" };

export default async function IssuePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const u = await requirePermissionPage("newsletters.manage");
  const { id } = await params;
  const { msg } = await searchParams;
  const issue = await db.newsletterIssue.findUnique({ where: { id }, include: { revisions: { orderBy: { createdAt: "desc" }, take: 15, select: { id: true, note: true, createdAt: true } }, deliveries: { orderBy: { createdAt: "desc" }, take: 20 } } });
  if (!issue) notFound();
  const blocks = cleanBlocks(issue.blocks);
  const articleIds = blocks.flatMap((b) => (b.props.articleIds as string[] | undefined) ?? []);
  const videoIds = blocks.flatMap((b) => (b.props.videoIds as string[] | undefined) ?? []);
  const [arts, vids, reusable, postFlag, beehiiv] = await Promise.all([
    db.article.findMany({ where: { id: { in: articleIds } }, select: { id: true, title: true, status: true } }),
    db.video.findMany({ where: { id: { in: videoIds } }, select: { id: true, title: true, isPublished: true } }),
    db.reusableBlock.findMany({ where: { scope: "newsletter" }, orderBy: { name: "asc" } }),
    isFeatureEnabled("beehiiv_post_creation"),
    getBeehiiv(),
  ]);
  const refs: Record<string, RefItem> = Object.fromEntries([...arts.map((a) => [a.id, { id: a.id, title: a.title, status: a.status }]), ...vids.map((v) => [v.id, { id: v.id, title: v.title, status: v.isPublished ? "PUBLISHED" : "DRAFT" }])]);
  const canApprove = can(u, "newsletters.approve");
  const approved = issue.status === "APPROVED" || issue.status === "SCHEDULED";
  const n = String(issue.issueNumber).padStart(3, "0");

  return (
    <div className="space-y-6">
      <AdminHeader title={`Issue #${n}`} description={issue.subject} back={{ href: "/admin/newsletters", label: "All issues" }}
        actions={<><Link href={`/admin/social?issue=${issue.id}`} className="btn btn-outline btn-sm">Generate cover</Link><form action={duplicateIssueAction}><input type="hidden" name="id" value={issue.id} /><SubmitButton className="btn btn-outline btn-sm" pendingLabel="Copying…">Duplicate as new issue</SubmitButton></form></>} />
      <Flash msg={msg} />
      {issue.isDevSeed && <Alert tone="warning" title="Development seed">This issue is sample data and can never appear in the public archive.</Alert>}

      {approved && canApprove && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="1. Send it from your email platform">
            <p className="text-sm">The final email is locked. Use <strong>Preview → Export (final)</strong> to copy the HTML or plain text into Beehiiv (or your platform), then send or schedule it there.</p>
            {postFlag && beehiiv?.status === "connected" ? (
              <form action={beehiivDraftAction} className="mt-3"><input type="hidden" name="id" value={issue.id} /><SubmitButton className="btn btn-outline btn-sm" pendingLabel="Sending to Beehiiv…">Create Beehiiv draft post</SubmitButton><p className="hint mt-1">Creates a <em>draft</em> via the API. It never sends. Requires a Beehiiv plan with post creation.</p></form>
            ) : <p className="hint mt-2">Automatic Beehiiv drafts are off{postFlag ? " (Beehiiv not connected)" : ""}. Manual export always works.</p>}
            <form action={planSendAction} className="mt-4 flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={issue.id} />
              <div className="field"><label className="label" htmlFor="ps-when">Planned send time (for your calendar)</label><input id="ps-when" name="when" type="datetime-local" className="input" /></div>
              <SubmitButton className="btn btn-outline btn-sm">Save plan</SubmitButton>
            </form>
            {issue.scheduledFor && <p className="mt-1 text-sm">Planned: {issue.scheduledFor.toLocaleString()} — this is a reminder only; schedule the real send in your platform.</p>}
          </Card>
          <Card title="2. Confirm it was sent">
            <form action={confirmSentAction} className="space-y-3">
              <input type="hidden" name="id" value={issue.id} />
              <div className="field"><label className="label" htmlFor="cs-url">Web version link (optional)</label><input id="cs-url" name="externalUrl" type="url" className="input" placeholder="https://…" defaultValue={issue.externalUrl ?? ""} /></div>
              <div className="field"><label className="label" htmlFor="cs-at">Sent at (optional)</label><input id="cs-at" name="sentAt" type="datetime-local" className="input" /></div>
              <div className="field"><label className="label" htmlFor="cs-c">Type SENT to confirm it actually went out</label><input id="cs-c" name="confirmation" className="input" required autoComplete="off" /></div>
              <SubmitButton pendingLabel="Saving…">Mark as sent</SubmitButton>
            </form>
            <form action={reopenIssueAction} className="mt-4 border-t border-stone-200 pt-3"><input type="hidden" name="id" value={issue.id} /><ConfirmButton message="Reopen this issue? The approved version is unlocked and must be approved again.">Reopen for editing</ConfirmButton></form>
          </Card>
        </div>
      )}
      {(issue.status === "SENT" || issue.status === "ARCHIVED") && (
        <Card title={issue.status === "SENT" ? "Sent" : "Archived"}>
          <p className="text-sm">Sent {issue.sentAt?.toLocaleString()}. {issue.status === "SENT" && !issue.isDevSeed ? <Link className="underline" href={`/newsletter/issues/${issue.issueNumber}`}>View in the public archive</Link> : null}</p>
          {issue.externalUrl && <p className="text-sm">Web version: <a className="underline" href={issue.externalUrl} rel="noopener noreferrer" target="_blank">{issue.externalUrl}</a></p>}
          {canApprove && <form action={archiveIssueAction} className="mt-3"><input type="hidden" name="id" value={issue.id} /><input type="hidden" name="archived" value={issue.status === "SENT" ? "1" : "0"} /><SubmitButton className="btn btn-outline btn-sm">{issue.status === "SENT" ? "Archive (hide from public archive)" : "Restore to public archive"}</SubmitButton></form>}
        </Card>
      )}

      <NewsletterDesigner mode="issue" id={issue.id} issueNumber={issue.issueNumber} status={issue.status} canApprove={canApprove} refs={refs}
        reusable={reusable.map((r) => ({ id: r.id, name: r.name, block: r.block as unknown as NewsletterBlock }))}
        initial={{ title: issue.title, subject: issue.subject, previewText: issue.previewText, issueDate: fromDbDate(issue.issueDate), coverImageId: issue.coverImageId, blocks }} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Revision history">
          {issue.revisions.length === 0 ? <p className="text-sm text-stone-700">No saved versions yet. Use “Save version”.</p> : (
            <ul className="divide-y divide-stone-200 text-sm">{issue.revisions.map((r) => (
              <li key={r.id} className="flex items-center gap-2 py-2"><span className="flex-1">{r.createdAt.toLocaleString()} {r.note && <span className="text-stone-700">· {r.note}</span>}</span>
                {issue.status === "DRAFT" && <form action={restoreIssueRevisionAction}><input type="hidden" name="id" value={issue.id} /><input type="hidden" name="revisionId" value={r.id} /><ConfirmButton message="Restore this version? Current blocks are saved as a revision first.">Restore</ConfirmButton></form>}</li>
            ))}</ul>
          )}
        </Card>
        <Card title="Delivery log">
          {issue.deliveries.length === 0 ? <p className="text-sm text-stone-700">Nothing yet.</p> : (
            <ul className="divide-y divide-stone-200 text-sm">{issue.deliveries.map((d) => <li key={d.id} className="py-2">{d.createdAt.toLocaleString()} · {d.provider} · {d.action.replace(/_/g, " ")} · <span className={d.status === "ok" ? "text-mission" : "text-danger"}>{d.status}</span></li>)}</ul>
          )}
          {issue.status === "DRAFT" && <form action={deleteIssueAction} className="mt-3"><input type="hidden" name="id" value={issue.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete this draft? Only the newest never-approved draft can be deleted.">Delete draft</ConfirmButton></form>}
        </Card>
      </div>
    </div>
  );
}
