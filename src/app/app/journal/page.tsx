import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatShortDate, fromDbDate } from "@/shared/dates";
import { EmptyState } from "@/components/ui";

export const metadata = { title: "Journal" };

export default async function JournalPage() {
  const u = await requireTrackerPage("/app/journal");
  const entries = await db.journalEntry.findMany({ where: { userId: u.id }, orderBy: [{ localDate: "desc" }, { createdAt: "desc" }], take: 100 });
  const preview = (e: (typeof entries)[number]) => [e.victories, e.lessons, e.faithReflection, e.content, e.challenges, e.feeling].find((x) => x)?.slice(0, 140) ?? "";
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div><h1 className="font-display text-5xl">Journal</h1><p className="text-sm text-stone-700">🔒 Private unless you choose to turn an entry into an article.</p></div>
        <Link href="/app/journal/new" className="btn btn-primary min-h-12">New entry</Link>
      </div>
      {entries.length ? (
        <ul className="space-y-2">
          {entries.map((e) => (
            <li key={e.id}>
              <Link href={`/app/journal/${e.id}`} className="panel block p-3 hover:border-charcoal">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-700">{formatShortDate(fromDbDate(e.localDate))}{e.mood ? ` · mood ${e.mood}/5` : ""}{e.energy ? ` · energy ${e.energy}/5` : ""}{e.articleId ? " · article draft" : ""}</p>
                <p className="font-heading font-extrabold">{e.title || "Untitled entry"}</p>
                {preview(e) && <p className="text-sm text-stone-700">{preview(e)}</p>}
              </Link>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No entries yet">Write your first entry: a victory, a lesson, or what God is teaching you.</EmptyState>}
    </div>
  );
}
