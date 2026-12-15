import Link from "next/link";
import { requireAdminPage } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { db } from "@/lib/db";
import { AdminHeader, Card } from "@/components/admin/ui";
import { Alert, Badge } from "@/components/ui";
import { getTrackerContext } from "@/lib/tracking/context";
import { fmtDate } from "@/components/site/cards";

export const metadata = { title: "Dashboard" };

export default async function AdminDashboard() {
  const u = await requireAdminPage();
  const since = new Date(Date.now() - 7 * 86400000);
  const [drafts, scheduled, publishedCount, failedJobs, beehiiv, pendingSignups, failedSignups, unread, legal, issues, views, recent, mediaNoAlt] = await Promise.all([
    db.article.count({ where: { status: "DRAFT" } }),
    db.article.findMany({ where: { status: "SCHEDULED" }, orderBy: { scheduledAt: "asc" }, take: 5, select: { id: true, title: true, scheduledAt: true } }),
    db.article.count({ where: { status: "PUBLISHED" } }),
    db.publishingJob.count({ where: { status: "FAILED" } }),
    db.integrationSetting.findUnique({ where: { provider: "beehiiv" } }),
    db.newsletterSignup.count({ where: { status: "PENDING" } }),
    db.newsletterSignup.count({ where: { status: "FAILED" } }),
    db.contactMessage.count({ where: { handledAt: null } }),
    db.page.findMany({ where: { needsLegalReview: true }, select: { key: true, title: true } }),
    db.newsletterIssue.findMany({ where: { status: { in: ["DRAFT", "APPROVED", "SCHEDULED"] }, isDevSeed: false }, orderBy: { issueNumber: "desc" }, take: 5, select: { id: true, issueNumber: true, title: true, status: true } }),
    can(u, "analytics.view") ? db.analyticsEvent.count({ where: { type: "pageview", createdAt: { gte: since } } }) : Promise.resolve(null),
    db.article.findMany({ where: { status: "PUBLISHED" }, orderBy: { publishedAt: "desc" }, take: 5, select: { id: true, title: true, slug: true, publishedAt: true } }),
    db.mediaAsset.count({ where: { visibility: "PUBLIC", OR: [{ alt: null }, { alt: "" }] } }),
  ]);
  let mission: { status: string; dayNumber: number | null } | null = null;
  if (can(u, "tracking.own")) {
    const ctx = await getTrackerContext(u.id);
    const s = ctx.operation ? await db.dailySummary.findUnique({ where: { userId_localDate: { userId: u.id, localDate: new Date(`${ctx.today}T00:00:00Z`) } }, select: { status: true } }) : null;
    mission = { status: s?.status ?? "OPEN", dayNumber: ctx.dayNumber };
  }
  const bStatus = beehiiv?.status ?? "not_configured";
  return (
    <div className="space-y-6">
      <AdminHeader title={`Welcome back, ${u.name.split(" ")[0]}`} description="Here's what needs your attention." actions={can(u, "articles.manage") ? <Link href="/admin/articles/new" className="btn btn-primary btn-sm">New article</Link> : null} />
      {failedJobs > 0 && <Alert tone="error" title="Scheduled publishing failed">{failedJobs} job(s) failed. <Link className="underline" href="/admin/jobs">Review jobs</Link>.</Alert>}
      {legal.length > 0 && can(u, "settings.manage") && <Alert tone="warning" title="Legal pages need professional review">{legal.map((l) => l.title).join(", ")} are starter drafts. Have them reviewed by a qualified professional, then clear the flag in <Link className="underline" href="/admin/pages">Pages</Link>.</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {mission && (
          <Card title="Today's Mission">
            <p className="text-sm">{mission.dayNumber ? `Day ${mission.dayNumber}` : "No active operation"} · <Badge tone={mission.status === "COMPLETED" ? "green" : "orange"}>{mission.status === "COMPLETED" ? "Completed" : "Open"}</Badge></p>
            <Link href="/app/mission" className="btn btn-primary btn-sm mt-3">Complete Today&apos;s Mission</Link>
          </Card>
        )}
        <Card title="Content"><p className="text-sm">{publishedCount} published · {drafts} drafts · {scheduled.length} scheduled</p><Link href="/admin/articles" className="btn btn-outline btn-sm mt-3">Manage articles</Link></Card>
        <Card title="Newsletter">
          <p className="text-sm">Beehiiv: <Badge tone={bStatus === "connected" ? "green" : bStatus === "error" ? "red" : "stone"}>{bStatus.replace("_", " ")}</Badge></p>
          <p className="mt-1 text-sm">{pendingSignups} signups waiting to sync{failedSignups ? ` · ${failedSignups} failed` : ""}</p>
          <Link href="/admin/newsletters" className="btn btn-outline btn-sm mt-3">Issues</Link>
        </Card>
        <Card title="Inbox & traffic"><p className="text-sm">{unread} unread message{unread === 1 ? "" : "s"}</p>{views != null && <p className="text-sm">{views.toLocaleString()} page views (7 days)</p>}<Link href="/admin/messages" className="btn btn-outline btn-sm mt-3">Messages</Link></Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Scheduled"><ul className="space-y-1 text-sm">{scheduled.length ? scheduled.map((a) => <li key={a.id}><Link className="underline" href={`/admin/articles/${a.id}`}>{a.title}</Link> <span className="text-stone-700">· {a.scheduledAt?.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</span></li>) : <li className="text-stone-700">Nothing scheduled.</li>}</ul></Card>
        <Card title="Newsletter in progress"><ul className="space-y-1 text-sm">{issues.length ? issues.map((i) => <li key={i.id}><Link className="underline" href={`/admin/newsletters/${i.id}`}>#{String(i.issueNumber).padStart(3, "0")} {i.title}</Link> <Badge tone={i.status === "APPROVED" ? "green" : "stone"}>{i.status.toLowerCase()}</Badge></li>) : <li className="text-stone-700">No open issues.</li>}</ul></Card>
        <Card title="Recently published"><ul className="space-y-1 text-sm">{recent.length ? recent.map((a) => <li key={a.id}><Link className="underline" href={`/admin/articles/${a.id}`}>{a.title}</Link> <span className="text-stone-700">· {fmtDate(a.publishedAt)}</span></li>) : <li className="text-stone-700">Nothing published yet.</li>}</ul></Card>
      </div>
      {mediaNoAlt > 0 && <p className="text-sm text-stone-700">♿ {mediaNoAlt} public image(s) have no alt text. <Link className="underline" href="/admin/media?filter=noalt">Fix in the media library</Link>.</p>}
    </div>
  );
}
