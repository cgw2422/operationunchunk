import type { Metadata } from "next";
import { searchArticles } from "@/lib/public/content";
import { getSettings } from "@/lib/settings";
import { MediaImg } from "@/components/site/MediaImg";
import { PageHero, Container, ArticleGrid, Pagination, NewsletterCta } from "@/components/site/PageParts";

export const metadata: Metadata = { title: "Daily Mission Logs", description: "Every day of Operation Unchunk, logged — the numbers, the meals, the wins and the struggles.", alternates: { canonical: "/daily-logs" } };

export default async function DailyLogs({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const res = await searchArticles({ type: "MISSION_LOG", q: q || undefined, page: Number(sp.page) || 1 });
  const ph = (await getSettings()).photos;
  const search = <form role="search" className="mt-5 flex max-w-md gap-2"><label htmlFor="lq" className="sr-only">Search logs</label><input id="lq" name="q" type="search" defaultValue={q} placeholder="Search the logs (e.g. day 12, hike)" className="input" /><button className="btn btn-dark">Search</button></form>;
  return (
    <>
      <PageHero path="/daily-logs" eyebrow="Reporting for duty" title="Daily Mission Logs" subtitle="One log a day. The numbers, the meals, the wins, the struggles, and real life in between." />
      <Container>
        {ph.dailyLogsImageId ? (
          <div className="mb-10 grid items-center gap-8 md:grid-cols-[1fr_300px] lg:grid-cols-[1fr_340px]">
            <div>
              <p className="max-w-xl text-lg leading-relaxed text-charcoal/90">Every log is written from real life: ordinary days, family time, and everything in between. Search by day number or anything you remember.</p>
              {search}
            </div>
            <figure className="polaroid relative mx-auto w-full max-w-[340px] rotate-[1.5deg] !pb-3">
              <span aria-hidden className="tape -top-3 left-1/2 -translate-x-1/2 rotate-[-3deg]" />
              <MediaImg id={ph.dailyLogsImageId} alt={ph.dailyLogsImageAlt} focus={ph.dailyLogsImageFocus} sizes="(min-width: 768px) 340px, 90vw" max={1080} className="aspect-[4/3] w-full object-cover" />
            </figure>
          </div>
        ) : <div className="mb-8">{search}</div>}
        <ArticleGrid items={res.items} empty={{ title: q ? "No matching logs" : "Day 1 is coming", description: q ? "Try another search." : "The first Mission Log drops soon. Subscribe and it'll be in your inbox the morning it's posted." }} />
        <Pagination page={res.page} pages={res.pages} href={(p) => `/daily-logs?${new URLSearchParams({ ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`} />
        <NewsletterCta source="daily-logs" title="Get tomorrow's mission log in your inbox." />
      </Container>
    </>
  );
}
