import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { can } from "@/lib/auth/core";
import { db } from "@/lib/db";
import { fromDbDate } from "@/shared/dates";
import { JOURNAL_SECTIONS, DEFAULT_ARTICLE_SECTIONS } from "@/lib/tracking/journal";
import { JournalForm } from "@/components/app/JournalForm";
import { SubmitButton, ConfirmButton } from "@/components/ui/client";
import { deleteJournalAction, journalArticleAction } from "../actions";

export const metadata = { title: "Journal entry" };

export default async function JournalEntryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const u = await requireTrackerPage(`/app/journal/${id}`);
  const e = await db.journalEntry.findFirst({ where: { id, userId: u.id } });
  if (!e) notFound();
  const { today } = await getTrackerContext(u.id);
  const article = e.articleId ? await db.article.findUnique({ where: { id: e.articleId }, select: { id: true, status: true, title: true } }) : null;
  const s = (x: string | number | null) => (x == null ? undefined : String(x));
  const filled = JOURNAL_SECTIONS.filter(([k]) => (e as Record<string, unknown>)[k]);
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between"><h1 className="font-display text-5xl">Journal entry</h1><Link href="/app/journal" className="text-sm font-semibold underline">All entries</Link></div>
      {sp.saved && <p role="status" className="rounded-md border border-mission/30 bg-mission/10 px-3 py-2 text-sm font-semibold">Saved.</p>}
      <JournalForm today={today} v={{ id: e.id, date: fromDbDate(e.localDate), title: s(e.title), mood: s(e.mood), energy: s(e.energy), feeling: s(e.feeling), victories: s(e.victories), challenges: s(e.challenges), lessons: s(e.lessons), faithReflection: s(e.faithReflection), notes: s(e.notes), content: e.content || undefined }} />

      {can(u, "articles.manage") && (
        <section id="publish" className="panel scroll-mt-20 p-4" aria-labelledby="pub-title">
          <h2 id="pub-title" className="font-heading text-lg font-extrabold">Turn into an article</h2>
          <p className="text-sm text-stone-700">Copies only the sections you tick into a <b>draft</b> article. Nothing is published until you review and publish it in Articles. This entry stays private. To include it in a newsletter, add the Mission Report block in the newsletter designer and pick this entry.</p>
          {sp.err && <p role="alert" className="error-text mt-2">{sp.err}</p>}
          {article && <p className="mt-2 text-sm">Linked article: <Link href={`/admin/articles/${article.id}`} className="font-semibold underline">{article.title}</Link> ({article.status.toLowerCase()})</p>}
          {filled.length ? (
            <form action={journalArticleAction} className="mt-3 space-y-2">
              <input type="hidden" name="id" value={e.id} />
              {filled.map(([k, label]) => (
                <label key={k} className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="section" value={k} defaultChecked={DEFAULT_ARTICLE_SECTIONS.includes(k)} className="h-5 w-5" /> {label}</label>
              ))}
              <SubmitButton className="btn btn-outline" pendingLabel="Creating draft…">{article?.status === "DRAFT" ? "Refresh article draft" : "Create article draft"}</SubmitButton>
            </form>
          ) : <p className="mt-2 text-sm text-stone-700">Write something first.</p>}
        </section>
      )}
      <form action={deleteJournalAction}><input type="hidden" name="id" value={e.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete this journal entry permanently?">Delete entry</ConfirmButton></form>
    </div>
  );
}
