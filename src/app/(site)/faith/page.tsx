import type { Metadata } from "next";
import { searchArticles, latestArticles } from "@/lib/public/content";
import { scriptureOfTheDay } from "@/lib/faith";
import { getPublicOperation } from "@/lib/public/progress";
import { todayIn } from "@/shared/dates";
import { PageHero, Container, ArticleGrid, Pagination, NewsletterCta } from "@/components/site/PageParts";

export const metadata: Metadata = { title: "Faith for the Journey", description: "Scripture (KJV), devotionals and encouragement for anyone working on their health with God's help.", alternates: { canonical: "/faith" } };

export default async function FaithPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams;
  const op = await getPublicOperation();
  const verse = await scriptureOfTheDay(todayIn(op?.timezone ?? "America/Chicago"));
  const [devos, related] = await Promise.all([
    searchArticles({ type: "DEVOTIONAL", page: Number(sp.page) || 1 }),
    latestArticles({ take: 3, category: "faith-for-the-journey" }),
  ]);
  const extra = related.filter((r) => !devos.items.some((d) => d.id === r.id));
  return (
    <>
      <PageHero path="/faith" eyebrow="Faith. Family. One Mission." title="Faith for the Journey" subtitle="Whether therefore ye eat, or drink, or whatsoever ye do, do all to the glory of God. — 1 Corinthians 10:31 (KJV)" />
      <Container>
        {verse && (
          <figure className="canvas-green mb-12 p-6 text-bone sm:p-10">
            <p className="eyebrow text-signal">Scripture of the Day</p>
            <blockquote className="mt-3 font-heading text-2xl font-bold italic leading-snug sm:text-3xl">“{verse.text}”</blockquote>
            <figcaption className="eyebrow mt-4 text-bone/80">{verse.reference} (KJV)</figcaption>
          </figure>
        )}
        <p className="mb-10 max-w-3xl text-stone-700">These are reflections from one believer on the road to better health. Taking care of our bodies is one way to honor God — but your weight never determines your worth to Him, and faith walks hand in hand with good medical care, never in place of it.</p>
        <h2 className="mb-5 font-display text-4xl">Devotionals</h2>
        <ArticleGrid items={devos.items} empty={{ title: "Devotionals are coming", description: "The first devotional is being written. Subscribe and you'll get a little encouragement for the road every day." }} />
        <Pagination page={devos.page} pages={devos.pages} href={(p) => `/faith${p > 1 ? `?page=${p}` : ""}`} />
        {extra.length > 0 && <><h2 className="mb-5 mt-14 font-display text-4xl">More on Faith</h2><ArticleGrid items={extra} empty={{ title: "", description: "" }} /></>}
        <NewsletterCta source="faith" title="Receive daily encouragement for the journey." text="Scripture, honest reflections, and a reminder that you're not walking this road alone." />
      </Container>
    </>
  );
}
