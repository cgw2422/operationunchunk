import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { beehiivPublicationStats } from "@/lib/integrations/beehiiv";
import { AdminHeader, Card, Flash, Table, STATUS_TONE } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { refreshSubscriberStatusesAction, retrySignupsAction } from "../actions";

export const metadata = { title: "Subscribers" };
function mask(e: string) { const [u, d] = e.split("@"); return `${u.slice(0, 2)}${"•".repeat(Math.max(1, u.length - 2))}@${d}`; }
export default async function Subscribers({ searchParams }: { searchParams: Promise<{ msg?: string; reveal?: string }> }) {
  await requirePermissionPage("newsletters.manage");
  const sp = await searchParams;
  const since30 = new Date(Date.now() - 30 * 86400000);
  const [stats, counts, bySource, recent] = await Promise.all([
    beehiivPublicationStats(),
    db.newsletterSignup.groupBy({ by: ["status"], _count: true }),
    db.newsletterSignup.groupBy({ by: ["source"], where: { createdAt: { gte: since30 } }, _count: true, orderBy: { _count: { source: "desc" } } }),
    db.newsletterSignup.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count]));
  return (
    <div className="space-y-6">
      <AdminHeader title="Subscribers" description="Beehiiv is the source of truth for subscription status and unsubscribes. This page shows website signups (with consent records), whether they reached Beehiiv, and their current status there." actions={<div className="flex flex-wrap gap-2"><form action={retrySignupsAction}><SubmitButton className="btn btn-outline btn-sm">Retry sync now</SubmitButton></form><form action={refreshSubscriberStatusesAction}><SubmitButton className="btn btn-outline btn-sm" pendingLabel="Checking…">Refresh statuses from Beehiiv</SubmitButton></form></div>} />
      <Flash msg={sp.msg} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card title="From Beehiiv">{stats ? <dl className="text-sm">{Object.entries(stats).filter(([, v]) => typeof v === "number").slice(0, 6).map(([k, v]) => <div key={k} className="flex justify-between"><dt>{k.replace(/_/g, " ")}</dt><dd className="font-semibold">{Number(v).toLocaleString()}</dd></div>)}</dl> : <p className="text-sm text-stone-700">Not available — connect and test Beehiiv in Integrations.</p>}</Card>
        <Card title="Website signups"><p className="text-sm">Synced: {c.SYNCED ?? 0}<br />Waiting: {c.PENDING ?? 0}<br />Failed: {c.FAILED ?? 0}</p></Card>
        <Card title="Signups by source (30 days)"><ul className="text-sm">{bySource.map((s) => <li key={s.source} className="flex justify-between"><span>{s.source}</span><span>{s._count}</span></li>)}{!bySource.length && <li className="text-stone-700">None yet.</li>}</ul></Card>
      </div>
      <Card title="Recent signups" actions={<a href={sp.reveal ? "/admin/subscribers" : "/admin/subscribers?reveal=1"} className="text-sm underline">{sp.reveal ? "Hide emails" : "Show full emails"}</a>}>
        <Table head={["Email", "Source", "Sync", "Beehiiv status", "When", "Note"]} empty={recent.length ? undefined : "No signups yet."}>
          {recent.map((r) => <tr key={r.id}><td className="px-3 py-2 font-mono text-xs">{sp.reveal ? r.email : mask(r.email)}</td><td className="px-3 py-2">{r.source}{r.utmCampaign ? ` · ${r.utmCampaign}` : ""}</td><td className="px-3 py-2"><Badge tone={STATUS_TONE[r.status]}>{r.status.toLowerCase()}</Badge></td><td className="px-3 py-2 text-xs">{r.providerStatus ? <Badge tone={r.providerStatus === "active" ? "green" : r.providerStatus === "inactive" ? "red" : "stone"}>{r.providerStatus === "inactive" ? "unsubscribed" : r.providerStatus.replace(/_/g, " ")}</Badge> : "—"}</td><td className="whitespace-nowrap px-3 py-2 text-xs">{r.createdAt.toLocaleString()}</td><td className="max-w-xs truncate px-3 py-2 text-xs">{r.lastError}</td></tr>)}
        </Table>
      </Card>
    </div>
  );
}
