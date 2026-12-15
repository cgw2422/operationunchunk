import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { scriptureOfTheDay } from "@/lib/faith";
import { listEntries } from "@/lib/tracking/entries";
import { summarize } from "@/lib/tracking/format";
import { EntryList } from "@/components/app/EntryList";
import { bookmarkScriptureAction, markPrayerAnsweredAction } from "../actions";

export const metadata = { title: "Faith" };

export default async function FaithPage() {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const s = await scriptureOfTheDay(ctx.today);
  const [bookmarks, prayers, readings, gratitude, reflections, requests] = await Promise.all([
    db.scriptureBookmark.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" } }),
    listEntries(u.id, "prayer", { take: 10 }),
    listEntries(u.id, "bible", { take: 10 }),
    listEntries(u.id, "gratitude", { take: 10 }),
    db.journalEntry.findMany({ where: { userId: u.id, kind: { in: ["SPIRITUAL_REFLECTION", "TESTIMONY"] } }, orderBy: { localDate: "desc" }, take: 10 }),
    db.prayerEntry.findMany({ where: { userId: u.id, isRequest: true, answeredAt: null }, orderBy: { localDate: "desc" } }),
  ]);
  const map = (kind: "prayer" | "bible" | "gratitude", rows: Record<string, unknown>[]) => rows.map((r) => ({ id: String(r.id), ...summarize(kind, r, ctx.prefs) }));
  return (
    <div className="space-y-5">
      <div><h1 className="font-display text-5xl">Faith for the Journey</h1><p className="text-sm text-stone-700">🔒 Everything here is private. Nothing is scored or measured — this is just space to grow. Share an entry only if you choose to.</p></div>
      {s && (
        <section className="canvas-green p-5 text-white">
          <p className="eyebrow text-signal">Scripture of the day</p>
          <blockquote className="mt-2 font-heading text-xl font-bold italic">“{s.text}”</blockquote>
          <div className="mt-2 flex items-center justify-between"><p className="text-sm font-bold uppercase tracking-wider">— {s.reference} KJV</p><form action={bookmarkScriptureAction}><input type="hidden" name="scriptureId" value={s.id} /><button className="btn btn-sm btn-outline border-white/70 text-white">{bookmarks.some((b) => b.scriptureId === s.id) ? "★ Saved" : "☆ Save"}</button></form></div>
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href="/app/log/prayer?returnTo=/app/faith" className="btn btn-green">🙏 Prayer</Link>
        <Link href="/app/log/bible?returnTo=/app/faith" className="btn btn-green">📖 Bible reading</Link>
        <Link href="/app/log/gratitude?returnTo=/app/faith" className="btn btn-green">🌄 Gratitude</Link>
        <Link href="/app/log/journal?kind=SPIRITUAL_REFLECTION&prompt=What%20is%20God%20teaching%20me%3F&returnTo=/app/faith" className="btn btn-green">✝ What God is teaching me</Link>
        <Link href="/app/log/journal?kind=TESTIMONY&returnTo=/app/faith" className="btn btn-outline">Testimony</Link>
      </div>
      {requests.length > 0 && (
        <section className="panel p-4">
          <h2 className="font-heading text-lg font-extrabold">Open prayer requests</h2>
          <ul className="mt-2 divide-y divide-stone-200">{requests.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{p.content}</span><form action={markPrayerAnsweredAction} className="flex gap-1"><input type="hidden" name="id" value={p.id} /><label className="sr-only" htmlFor={`an-${p.id}`}>How it was answered</label><input id={`an-${p.id}`} name="answerNote" placeholder="How was it answered? (optional)" className="input !min-h-9 !py-1 text-sm" /><button className="btn btn-sm btn-outline">Answered</button></form></li>)}</ul>
        </section>
      )}
      <Section title="Prayer journal" href="/app/e/prayer" items={map("prayer", prayers)} kind="prayer" />
      <Section title="Bible reading" href="/app/e/bible" items={map("bible", readings)} kind="bible" />
      <Section title="Gratitude" href="/app/e/gratitude" items={map("gratitude", gratitude)} kind="gratitude" />
      <Section title="Reflections & testimony" href="/app/e/journal" items={reflections.map((r) => ({ id: r.id, ...summarize("journal", r as never, ctx.prefs) }))} kind="journal" />
      {bookmarks.length > 0 && (
        <section className="panel p-4"><h2 className="font-heading text-lg font-extrabold">Saved scripture</h2><ul className="mt-2 space-y-2">{bookmarks.map((b) => <li key={b.id} className="border-l-4 border-mission pl-3 text-sm"><p className="italic">“{b.text}”</p><p className="font-bold">{b.reference} KJV</p></li>)}</ul></section>
      )}
    </div>
  );
}

function Section({ title, href, items, kind }: { title: string; href: string; items: { id: string; title: string; detail?: string; when: string }[]; kind: string }) {
  return (
    <section>
      <div className="flex items-center justify-between"><h2 className="font-heading text-lg font-extrabold">{title}</h2><Link href={href} className="text-sm font-semibold text-mission underline">All</Link></div>
      <div className="mt-2">{items.length ? <EntryList kind={kind} items={items} returnTo="/app/faith" /> : <p className="text-sm text-stone-700">Nothing yet.</p>}</div>
    </section>
  );
}
