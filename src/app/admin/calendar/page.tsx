import Link from "next/link";
import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader } from "@/components/admin/ui";
import { addDays, eachDay, startOfMonth, endOfMonth, startOfWeek, isLocalDate, todayIn } from "@/shared/dates";
import { cx } from "@/components/ui";

export const metadata = { title: "Publishing calendar" };
type Ev = { date: string; label: string; href: string; tone: string };

export default async function Calendar({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  await requirePermissionPage("articles.manage");
  const sp = await searchParams;
  const view = sp.view === "week" || sp.view === "list" ? sp.view : "month";
  const tz = (await db.user.findFirst({ where: { isFounder: true }, select: { preferences: { select: { timezone: true } } } }))?.preferences?.timezone ?? "America/Chicago";
  const anchor = sp.date && isLocalDate(sp.date) ? sp.date : todayIn(tz);
  const from = view === "week" ? startOfWeek(anchor) : view === "list" ? anchor : startOfMonth(anchor);
  const to = view === "week" ? addDays(from, 6) : view === "list" ? addDays(anchor, 60) : endOfMonth(anchor);
  const lo = new Date(`${addDays(from, -1)}T00:00:00Z`), hi = new Date(`${addDays(to, 1)}T23:59:59Z`);
  const [arts, issues] = await Promise.all([
    db.article.findMany({ where: { OR: [{ publishedAt: { gte: lo, lte: hi } }, { scheduledAt: { gte: lo, lte: hi } }] }, select: { id: true, title: true, status: true, publishedAt: true, scheduledAt: true, type: true } }),
    db.newsletterIssue.findMany({ where: { OR: [{ issueDate: { gte: lo, lte: hi } }, { scheduledFor: { gte: lo, lte: hi } }] }, select: { id: true, issueNumber: true, title: true, status: true, issueDate: true } }),
  ]);
  const local = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: tz });
  const evs: Ev[] = [
    ...arts.map((a) => ({ date: local((a.status === "SCHEDULED" ? a.scheduledAt : a.publishedAt) ?? a.publishedAt!), label: `${a.status === "SCHEDULED" ? "⏰ " : ""}${a.title}`, href: `/admin/articles/${a.id}`, tone: a.status === "SCHEDULED" ? "bg-signal" : a.status === "PUBLISHED" ? "bg-mission text-white" : "bg-stone-200" })),
    ...issues.map((i) => ({ date: i.issueDate.toISOString().slice(0, 10), label: `✉ #${i.issueNumber} ${i.title}`, href: `/admin/newsletters/${i.id}`, tone: i.status === "SENT" ? "bg-charcoal text-bone" : "bg-bone-200 border border-charcoal" })),
  ].filter((e) => e.date >= from && e.date <= to);
  const days = eachDay(view === "month" ? startOfWeek(from) : from, view === "month" ? addDays(startOfWeek(to), 6) : to);
  const prev = view === "month" ? addDays(from, -1) : addDays(from, view === "week" ? -7 : -60);
  const next = view === "month" ? addDays(to, 1) : addDays(from, view === "week" ? 7 : 60);
  const title = view === "month" ? new Date(`${from}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) : `${from} – ${to}`;
  return (
    <div>
      <AdminHeader title="Publishing calendar" description="Articles, mission logs and newsletter issues by date." actions={<Link href="/admin/articles/new" className="btn btn-primary btn-sm">New article</Link>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(["month", "week", "list"] as const).map((v) => <Link key={v} href={`?view=${v}&date=${anchor}`} className={cx("btn btn-sm", v === view ? "btn-dark" : "btn-outline")}>{v}</Link>)}
        <span className="flex-1" />
        <Link href={`?view=${view}&date=${prev}`} className="btn btn-ghost btn-sm" aria-label="Previous">←</Link><span className="font-heading font-extrabold">{title}</span><Link href={`?view=${view}&date=${next}`} className="btn btn-ghost btn-sm" aria-label="Next">→</Link>
      </div>
      {view === "list" ? (
        <ul className="divide-y divide-stone-200 border-y-2 border-charcoal">{evs.sort((a, b) => a.date.localeCompare(b.date)).map((e, i) => <li key={i} className="flex gap-3 py-2 text-sm"><span className="w-28 shrink-0 font-mono">{e.date}</span><Link href={e.href} className="underline">{e.label}</Link></li>)}{!evs.length && <li className="py-3 text-sm text-stone-700">Nothing in the next 60 days.</li>}</ul>
      ) : (
        <div className="grid grid-cols-7 gap-px border-2 border-charcoal bg-charcoal">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="bg-bone-200 p-1 text-center text-xs font-bold uppercase">{d}</div>)}
          {days.map((d) => (
            <div key={d} className={cx("min-h-28 bg-white p-1", (d < from || d > to) && "bg-bone opacity-60")}>
              <p className="text-xs font-bold">{Number(d.slice(8))}</p>
              <ul className="space-y-0.5">{evs.filter((e) => e.date === d).map((e, i) => <li key={i}><Link href={e.href} className={cx("block truncate px-1 text-[0.7rem] font-semibold", e.tone)} title={e.label}>{e.label}</Link></li>)}</ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
