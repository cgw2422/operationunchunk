import { notFound } from "next/navigation";
import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { isEntryKind, listEntries } from "@/lib/tracking/entries";
import { ENTRY_TYPES } from "@/shared/tracking";
import { summarize } from "@/lib/tracking/format";
import { EmptyState } from "@/components/ui";
import { EntryList } from "@/components/app/EntryList";

export default async function EntryHistoryPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ page?: string }> }) {
  const { kind } = await params;
  if (!isEntryKind(kind)) notFound();
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const def = ENTRY_TYPES[kind];
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const rows = await listEntries(u.id, kind, { take: 51, skip: (page - 1) * 50 });
  const items = rows.slice(0, 50).map((r) => ({ id: String(r.id), ...summarize(kind, r, ctx.prefs) }));
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">{def.plural}</h1>
          {["health", "mood", "faith", "journal", "sleep"].includes(def.category) && <p className="text-sm text-stone-700">🔒 Private by default.</p>}
        </div>
        <Link href={`/app/log/${kind}`} className="btn btn-primary">+ Add {def.label.toLowerCase()}</Link>
      </div>
      <div className="mt-5">
        {items.length ? (
          <EntryList kind={kind} items={items} />
        ) : (
          <EmptyState title={`No ${def.plural.toLowerCase()} yet`} action={<Link href={`/app/log/${kind}`} className="btn btn-green">Add the first one</Link>}>
            Nothing logged here yet — and that&apos;s okay. Log it whenever it&apos;s helpful.
          </EmptyState>
        )}
      </div>
      <div className="mt-4 flex justify-between">
        {page > 1 ? <Link className="btn btn-outline btn-sm" href={`?page=${page - 1}`}>← Newer</Link> : <span />}
        {rows.length > 50 && <Link className="btn btn-outline btn-sm" href={`?page=${page + 1}`}>Older →</Link>}
      </div>
    </div>
  );
}
