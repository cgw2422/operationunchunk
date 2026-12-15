import type { Metadata } from "next";
import { searchArticles } from "@/lib/public/content";
import { PageHero, Container, ArticleGrid, Pagination, NewsletterCta } from "@/components/site/PageParts";

export const metadata: Metadata = { title: "Daily Mission Logs", description: "Every day of Operation Unchunk, logged — the numbers, the meals, the wins and the struggles.", alternates: { canonical: "/daily-logs" } };

export default async function DailyLogs({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const res = await searchArticles({ type: "MISSION_LOG", q: q || undefined, page: Number(sp.page) || 1 });
  return (
    <>
      <PageHero path="/daily-logs" eyebrow="Reporting for duty" title="Daily Mission Logs" subtitle="One log a day. The numbers, the meals, the wins, the struggles, and real life in between." />
      <Container>
        <form role="search" className="mb-8 flex max-w-md gap-2"><label htmlFor="lq" className="sr-only">Search logs</label><input id="lq" name="q" type="search" defaultValue={q} placeholder="Search the logs (e.g. day 12, hike)" className="input" /><button className="btn btn-dark">Search</button></form>
        <ArticleGrid items={res.items} empty={{ title: q ? "No matching logs" : "Day 1 is coming", description: q ? "Try another search." : "The first Mission Log drops soon. Subscribe and it'll be in your inbox the morning it's posted." }} />
        <Pagination page={res.page} pages={res.pages} href={(p) => `/daily-logs?${new URLSearchParams({ ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`} />
        <NewsletterCta source="daily-logs" title="Get tomorrow's mission log in your inbox." />
      </Container>
    </>
  );
}
