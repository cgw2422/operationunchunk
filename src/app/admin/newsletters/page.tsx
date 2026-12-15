import Link from "next/link";
import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Card, Flash, STATUS_TONE, Table } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { fromDbDate, formatShortDate } from "@/shared/dates";
import { newIssueAction } from "./actions";

export const metadata = { title: "Newsletter issues" };

export default async function NewslettersAdmin({ searchParams }: { searchParams: Promise<{ msg?: string; missionLog?: string; status?: string }> }) {
  await requirePermissionPage("newsletters.manage");
  const { msg, missionLog, status } = await searchParams;
  const [list, templates, logs] = await Promise.all([
    db.newsletterIssue.findMany({ where: status ? { status: status as never } : {}, orderBy: { issueNumber: "desc" }, take: 100, select: { id: true, issueNumber: true, title: true, subject: true, status: true, issueDate: true, sentAt: true, scheduledFor: true, isDevSeed: true } }),
    db.newsletterTemplate.findMany({ where: { kind: "issue" }, orderBy: [{ isDefault: "desc" }, { name: "asc" }], select: { id: true, name: true, isDefault: true } }),
    db.article.findMany({ where: { type: "MISSION_LOG", status: { in: ["PUBLISHED", "SCHEDULED"] }, isDevSeed: false }, orderBy: { missionDate: "desc" }, take: 20, select: { id: true, title: true, dayNumber: true, status: true } }),
  ]);
  return (
    <div className="space-y-6">
      <AdminHeader title="The Daily Unchunk" description="Design, approve and export newsletter issues. Issue numbers are sequential and separate from operation day numbers. Nothing is ever marked sent until you confirm it." />
      <Flash msg={msg} />
      <Card title="Start a new issue">
        <form action={newIssueAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="field"><label className="label" htmlFor="ni-t">Template</label>
            <select id="ni-t" name="templateId" className="input">{templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.isDefault ? " (default)" : ""}</option>)}</select></div>
          <div className="field"><label className="label" htmlFor="ni-m">Import a mission log (optional)</label>
            <select id="ni-m" name="missionLogId" defaultValue={missionLog ?? ""} className="input"><option value="">— None —</option>{logs.map((l) => <option key={l.id} value={l.id}>{l.dayNumber ? `Day ${l.dayNumber}: ` : ""}{l.title}{l.status === "SCHEDULED" ? " (scheduled)" : ""}</option>)}</select></div>
          <SubmitButton pendingLabel="Creating…">Create issue</SubmitButton>
        </form>
        <p className="hint mt-2">Importing fills in the featured mission log, the day&apos;s approved numbers, and the matching sections (biggest win, struggles, gratitude…). Everything stays editable.</p>
      </Card>
      <nav aria-label="Filter by status" className="flex flex-wrap gap-2 text-sm">
        {["", "DRAFT", "APPROVED", "SCHEDULED", "SENT", "ARCHIVED"].map((s) => <Link key={s} href={s ? `/admin/newsletters?status=${s}` : "/admin/newsletters"} className={`btn btn-sm ${status === s || (!status && !s) ? "btn-primary" : "btn-outline"}`}>{s ? s.toLowerCase() : "all"}</Link>)}
      </nav>
      <Table head={["#", "Issue", "Date", "Status"]} empty={list.length ? undefined : "No issues yet."}>
        {list.map((i) => (
          <tr key={i.id}>
            <td className="px-3 py-2 font-mono">{String(i.issueNumber).padStart(3, "0")}</td>
            <td className="px-3 py-2"><Link href={`/admin/newsletters/${i.id}`} className="font-semibold hover:underline">{i.subject}</Link><div className="text-xs text-stone-700">{i.title}{i.isDevSeed ? " · dev seed" : ""}</div></td>
            <td className="px-3 py-2 whitespace-nowrap">{formatShortDate(fromDbDate(i.issueDate))}</td>
            <td className="px-3 py-2"><Badge tone={STATUS_TONE[i.status]}>{i.status.toLowerCase()}</Badge>{i.status === "SCHEDULED" && i.scheduledFor && <div className="text-xs">planned {i.scheduledFor.toLocaleString()}</div>}{i.sentAt && <div className="text-xs">sent {i.sentAt.toLocaleDateString()}</div>}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
