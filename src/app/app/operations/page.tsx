import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { fromDbDate, formatShortDate } from "@/shared/dates";
import { formatWeight } from "@/shared/units";
import { OperationStatusButtons, StatusBadge } from "@/components/app/OperationStatus";
import { Alert, EmptyState } from "@/components/ui";

export const metadata = { title: "Operations" };

export default async function OperationsPage({ searchParams }: { searchParams: Promise<{ msg?: string; archived?: string }> }) {
  const u = await requireTrackerPage("/app/operations");
  const ctx = await getTrackerContext(u.id);
  const sp = await searchParams;
  const all = await db.operation.findMany({ where: { userId: u.id }, orderBy: { startDate: "desc" }, include: { _count: { select: { dailySummaries: true } } } });
  const current = all.filter((o) => o.status === "ACTIVE" || o.status === "PAUSED");
  const past = all.filter((o) => o.status === "COMPLETED");
  const archived = all.filter((o) => o.status === "ARCHIVED");
  const wu = ctx.prefs.weightUnit;
  const Card = ({ o }: { o: (typeof all)[number] }) => (
    <li className="panel p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex flex-wrap items-center gap-2 font-heading text-lg font-extrabold">{o.name} <StatusBadge status={o.status} /></p>
          <p className="text-sm text-stone-700">Started {formatShortDate(fromDbDate(o.startDate))} at {formatWeight(o.startWeightGrams, wu)}{o.goalWeightGrams ? ` · goal ${formatWeight(o.goalWeightGrams, wu)}` : ""}{o.endDate ? ` · ended ${formatShortDate(fromDbDate(o.endDate))}` : ""} · {o._count.dailySummaries} daily missions</p>
        </div>
        <Link href={`/app/operations/${o.id}`} className="btn btn-primary btn-sm">Edit operation</Link>
      </div>
      <div className="mt-3"><OperationStatusButtons op={{ id: o.id, status: o.status, name: o.name }} today={ctx.today} returnTo="/app/operations" /></div>
    </li>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-5xl">Operations</h1>
        <Link href="/app/setup?new=1" className="btn btn-outline">Start a new operation</Link>
      </div>
      {sp.msg && <Alert tone={sp.msg.startsWith("⚠️") ? "error" : "success"}>{sp.msg.replace(/^⚠️\s*/, "")}</Alert>}
      <p className="text-sm text-stone-700">Starting a new operation completes the current one and keeps every entry. Nothing is reset or deleted.</p>
      {!all.length && <EmptyState title="No operations yet" action={<Link href="/app/setup" className="btn btn-primary">Set up my operation</Link>}>Set your start date and starting weight to begin.</EmptyState>}
      {current.length > 0 && <section aria-labelledby="cur-h"><h2 id="cur-h" className="eyebrow mb-2 text-mission">Current</h2><ul className="space-y-3">{current.map((o) => <Card key={o.id} o={o} />)}</ul></section>}
      {past.length > 0 && <section aria-labelledby="past-h"><h2 id="past-h" className="eyebrow mb-2 text-mission">Completed</h2><ul className="space-y-3">{past.map((o) => <Card key={o.id} o={o} />)}</ul></section>}
      {archived.length > 0 && (
        <details open={sp.archived === "1"}><summary className="cursor-pointer eyebrow text-mission">Archived ({archived.length})</summary><ul className="mt-2 space-y-3">{archived.map((o) => <Card key={o.id} o={o} />)}</ul></details>
      )}
    </div>
  );
}
