import type { Metadata } from "next";
import Link from "next/link";
import { searchArticles, publicCategories } from "@/lib/public/content";
import { PageHero, Container, ArticleGrid, Pagination, NewsletterCta } from "@/components/site/PageParts";
import { isLocalDate } from "@/shared/dates";

export const metadata: Metadata = { title: "Articles", description: "Mission logs, faith, family, health and lessons learned from Operation Unchunk.", alternates: { canonical: "/articles" } };

export default async function ArticlesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; from?: string; to?: string; page?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const cats = await publicCategories();
  const category = cats.some((c) => c.slug === sp.category) ? sp.category : undefined;
  const from = sp.from && isLocalDate(sp.from) ? sp.from : undefined, to = sp.to && isLocalDate(sp.to) ? sp.to : undefined;
  const res = await searchArticles({ q: q || undefined, category, from, to, page: Number(sp.page) || 1 });
  const qs = (p: number) => { const u = new URLSearchParams(); if (q) u.set("q", q); if (category) u.set("category", category); if (from) u.set("from", from); if (to) u.set("to", to); if (p > 1) u.set("page", String(p)); const s = u.toString(); return s ? `/articles?${s}` : "/articles"; };
  return (
    <>
      <PageHero path="/articles" eyebrow="The Field Notes" title="Articles" subtitle="Mission logs, faith for the journey, family life and everything learned along the way." />
      <Container>
        <form role="search" className="mb-8 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto_auto] sm:items-end">
          <div className="field"><label className="label" htmlFor="aq">Search</label><input id="aq" name="q" type="search" defaultValue={q} className="input" placeholder="Search articles" /></div>
          <div className="field"><label className="label" htmlFor="ac">Category</label><select id="ac" name="category" defaultValue={category ?? ""} className="input"><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}</select></div>
          <div className="field"><label className="label" htmlFor="af">From</label><input id="af" type="date" name="from" defaultValue={from} className="input" /></div>
          <div className="field"><label className="label" htmlFor="at">To</label><input id="at" type="date" name="to" defaultValue={to} className="input" /></div>
          <button className="btn btn-dark">Filter</button>
        </form>
        {(q || category || from || to) && <p className="mb-6 text-sm">{res.total} result{res.total === 1 ? "" : "s"} · <Link href="/articles" className="font-semibold underline">Clear filters</Link></p>}
        <ArticleGrid items={res.items} empty={q || category ? { title: "No matches", description: "Try a different search or category." } : { title: "The first Field Notes are on the way", description: "Stories, lessons, and honest updates from the road are being written now. Subscribe and you'll be the first to read them." }} />
        <Pagination page={res.page} pages={res.pages} href={qs} />
        <NewsletterCta source="articles" title="Don't miss the next Field Note." />
      </Container>
    </>
  );
}
