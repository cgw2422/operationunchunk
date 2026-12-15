import type { Metadata } from "next";
import { searchArticles } from "@/lib/public/content";
import { PageHero, Container, ArticleGrid, Pagination, NewsletterCta } from "@/components/site/PageParts";

export const metadata: Metadata = { title: "Recipes", description: "Family-friendly recipes from Operation Unchunk with estimated nutrition per serving.", alternates: { canonical: "/recipes" } };

export default async function Recipes({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const res = await searchArticles({ type: "RECIPE", q: q || undefined, page: Number(sp.page) || 1 });
  return (
    <>
      <PageHero path="/recipes" eyebrow="From our kitchen" title="Recipes" subtitle="Meals the whole family will actually eat." />
      <Container>
        <form role="search" className="mb-8 flex max-w-md gap-2"><label htmlFor="rq" className="sr-only">Search recipes</label><input id="rq" name="q" type="search" defaultValue={q} placeholder="Search recipes" className="input" /><button className="btn btn-dark">Search</button></form>
        <ArticleGrid items={res.items} empty={{ title: q ? "No matching recipes" : "Recipes coming soon", description: q ? "Try another search." : "Family-friendly recipes are on the way — the kind the kids will actually eat." }} />
        <Pagination page={res.page} pages={res.pages} href={(p) => `/recipes?${new URLSearchParams({ ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`} />
        <NewsletterCta source="recipes" title="Get new recipes in your inbox." />
      </Container>
    </>
  );
}
