import type { Metadata } from "next";
import { searchArticles } from "@/lib/public/content";
import { PageHero, Container, ArticleGrid, Pagination, NewsletterCta } from "@/components/site/PageParts";

export const metadata: Metadata = {
  title: "Family and Life",
  description: "Family adventures, memories and everyday life from Operation Unchunk — the people this whole mission is for.",
  alternates: { canonical: "/family" },
};

export default async function FamilyPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams;
  const res = await searchArticles({ category: "family-and-life", page: Number(sp.page) || 1 });
  return (
    <>
      <PageHero path="/family" eyebrow="Family always" title="Family and Life" subtitle="Adventures, memories, and the people this whole mission is for." />
      <Container>
        <ArticleGrid
          items={res.items}
          empty={{ title: "Family stories are coming", description: "Father-son shenanigans, family adventures and the everyday moments that make this worth it. The first stories are on the way." }}
        />
        <Pagination page={res.page} pages={res.pages} href={(p) => (p > 1 ? `/family?page=${p}` : "/family")} />
        <NewsletterCta source="family" title="Follow the family side of the mission." />
      </Container>
    </>
  );
}
