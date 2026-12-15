import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Card } from "@/components/admin/ui";
import { SimpleBarChart } from "@/components/charts/WeightChart";
import { cx } from "@/components/ui";
import Link from "next/link";

export const metadata = { title: "Analytics" };
export default async function Analytics({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requirePermissionPage("analytics.view");
  const days = [7, 30, 90].includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 30;
  const since = new Date(Date.now() - days * 86400000);
  const [daily, paths, refs, utm, total, visitors, signups] = await Promise.all([
    db.$queryRaw<{ d: Date; n: bigint }[]>`SELECT date_trunc('day', "createdAt") AS d, count(*) AS n FROM "AnalyticsEvent" WHERE type = 'pageview' AND "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`,
    db.analyticsEvent.groupBy({ by: ["path"], where: { type: "pageview", createdAt: { gte: since } }, _count: true, orderBy: { _count: { path: "desc" } }, take: 15 }),
    db.analyticsEvent.groupBy({ by: ["referrerHost"], where: { type: "pageview", createdAt: { gte: since }, referrerHost: { not: null } }, _count: true, orderBy: { _count: { referrerHost: "desc" } }, take: 10 }),
    db.analyticsEvent.groupBy({ by: ["utmSource", "utmMedium", "utmCampaign"], where: { createdAt: { gte: since }, utmSource: { not: null } }, _count: true, orderBy: { _count: { utmCampaign: "desc" } }, take: 15 }),
    db.analyticsEvent.count({ where: { type: "pageview", createdAt: { gte: since } } }),
    db.$queryRaw<{ n: bigint }[]>`SELECT count(DISTINCT "visitorHash") AS n FROM "AnalyticsEvent" WHERE "createdAt" >= ${since}`,
    db.newsletterSignup.count({ where: { createdAt: { gte: since } } }),
  ]);
  return (
    <div className="space-y-6">
      <AdminHeader title="Analytics" description="Privacy-friendly: no cookies, no IP addresses stored, Do-Not-Track respected. Visitor counts use a hash that rotates daily, so they're approximate." />
      <nav className="flex gap-2" aria-label="Range">{[7, 30, 90].map((d) => <Link key={d} href={`?days=${d}`} className={cx("btn btn-sm", d === days ? "btn-dark" : "btn-outline")}>{d} days</Link>)}</nav>
      <div className="grid gap-4 sm:grid-cols-3">
        <Card title="Page views"><p className="font-display text-4xl">{total.toLocaleString()}</p></Card>
        <Card title="Approx. daily visitors (sum)"><p className="font-display text-4xl">{Number(visitors[0]?.n ?? 0).toLocaleString()}</p></Card>
        <Card title="Newsletter signups"><p className="font-display text-4xl">{signups.toLocaleString()}</p></Card>
      </div>
      <Card title="Page views per day"><SimpleBarChart data={daily.map((r) => ({ date: r.d.toISOString().slice(0, 10), value: Number(r.n) }))} unit="views" label="Page views" /></Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Top pages"><ol className="space-y-1 text-sm">{paths.map((p) => <li key={p.path} className="flex justify-between gap-2"><span className="truncate">{p.path}</span><span>{p._count}</span></li>)}{!paths.length && <li className="text-stone-700">No data yet.</li>}</ol></Card>
        <Card title="Referrers"><ol className="space-y-1 text-sm">{refs.map((r) => <li key={r.referrerHost} className="flex justify-between gap-2"><span className="truncate">{r.referrerHost}</span><span>{r._count}</span></li>)}{!refs.length && <li className="text-stone-700">No data yet.</li>}</ol></Card>
        <Card title="Campaigns (UTM)"><ol className="space-y-1 text-sm">{utm.map((u, i) => <li key={i} className="flex justify-between gap-2"><span className="truncate">{u.utmSource}/{u.utmMedium}/{u.utmCampaign}</span><span>{u._count}</span></li>)}{!utm.length && <li className="text-stone-700">No campaign traffic yet. Newsletter links use utm_source=newsletter.</li>}</ol></Card>
      </div>
    </div>
  );
}
