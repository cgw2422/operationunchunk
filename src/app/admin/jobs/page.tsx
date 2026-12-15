import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Flash, Table, STATUS_TONE } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { jobAction } from "../actions";

export const metadata = { title: "Scheduled jobs" };
export default async function Jobs({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("articles.publish");
  const { msg } = await searchParams;
  const jobs = await db.publishingJob.findMany({ orderBy: { runAt: "desc" }, take: 100 });
  return (
    <div>
      <AdminHeader title="Scheduled jobs" description="Scheduled publishing runs every few minutes via the cron endpoint. Jobs are claimed atomically, so a job never runs twice." actions={<form action={jobAction}><input type="hidden" name="action" value="run" /><SubmitButton className="btn btn-outline btn-sm">Run due jobs now</SubmitButton></form>} />
      <Flash msg={msg} />
      <Table head={["What", "Run at", "Status", "Attempts", "Error", ""]} empty={jobs.length ? undefined : "No jobs."}>
        {jobs.map((j) => (
          <tr key={j.id}><td className="px-3 py-2">{j.entityType} · {j.action}</td><td className="whitespace-nowrap px-3 py-2">{j.runAt.toLocaleString()}</td><td className="px-3 py-2"><Badge tone={STATUS_TONE[j.status]}>{j.status.toLowerCase()}</Badge></td><td className="px-3 py-2">{j.attempts}</td><td className="max-w-xs truncate px-3 py-2 text-xs" title={j.lastError ?? ""}>{j.lastError}</td>
            <td className="px-3 py-2">{(j.status === "FAILED" || j.status === "PENDING") && <div className="flex gap-1">{j.status === "FAILED" && <form action={jobAction}><input type="hidden" name="id" value={j.id} /><input type="hidden" name="action" value="retry" /><SubmitButton className="btn btn-outline btn-sm">Retry</SubmitButton></form>}<form action={jobAction}><input type="hidden" name="id" value={j.id} /><input type="hidden" name="action" value="cancel" /><SubmitButton className="btn btn-ghost btn-sm">Cancel</SubmitButton></form></div>}</td></tr>
        ))}
      </Table>
    </div>
  );
}
