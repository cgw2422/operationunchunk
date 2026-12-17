import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getPublicOperation, type PublicMeal } from "@/lib/public/progress";
import { latestArticles } from "@/lib/public/content";
import { filterDayStats, getPublicVisibility } from "@/lib/public/readings";
import { PageHero, Container, ArticleGrid, NewsletterCta } from "@/components/site/PageParts";
import { EmptyState } from "@/components/ui";
import { formatLongDate, fromDbDate } from "@/shared/dates";

export const metadata: Metadata = { title: "What I Eat", description: "Real meals from Operation Unchunk: what I eat each day, plus family-friendly recipes.", alternates: { canonical: "/what-i-eat" } };

export default async function WhatIEat() {
  const op = await getPublicOperation();
  const vis = await getPublicVisibility();
  const days = (op ? await db.publishedDay.findMany({ where: { operationId: op.operationId, revokedAt: null }, orderBy: { localDate: "desc" }, take: 14, select: { localDate: true, dayNumber: true, meals: true, stats: true, articleId: true } }) : []).map((d) => filterDayStats(d, vis));
  const withMeals = days.filter((d) => Array.isArray(d.meals) && d.meals.length > 0);
  const slugs = new Map((await db.article.findMany({ where: { id: { in: withMeals.map((d) => d.articleId).filter((x): x is string => !!x) }, status: "PUBLISHED", publishedAt: { lte: new Date() } }, select: { id: true, slug: true } })).map((a) => [a.id, a.slug]));
  const recipes = await latestArticles({ type: "RECIPE", take: 6 });
  return (
    <>
      <PageHero path="/what-i-eat" eyebrow="No crash diets" title="What I Eat" subtitle="Real food from real days. What worked, what didn't, and what the whole family actually ate." />
      <Container>
        <p className="mb-10 max-w-3xl text-stone-700">This is what works for me, not a prescription for you. Talk to your doctor or a registered dietitian before making big changes to how you eat.</p>
        <h2 className="mb-5 font-display text-4xl">Recent Days</h2>
        {withMeals.length === 0 ? <EmptyState title="The kitchen opens soon">Once the mission kicks off, you&apos;ll see what I ate each day right here — breakfast, lunch, dinner, and the occasional snack I&apos;m not proud of.</EmptyState> : (
          <div className="grid gap-6 md:grid-cols-2">
            {withMeals.map((d) => { const meals = d.meals as unknown as PublicMeal[]; const s = d.stats as Record<string, number>; const slug = d.articleId ? slugs.get(d.articleId) : null; const cats = [...new Set(meals.map((m) => m.category))]; return (
              <section key={d.dayNumber} className="border-2 border-charcoal bg-[#fffdf8] p-5" aria-labelledby={`d${d.dayNumber}`}>
                <p className="eyebrow !text-[0.7rem] text-mission">Day {d.dayNumber}</p>
                <h3 id={`d${d.dayNumber}`} className="font-heading text-lg font-extrabold">{formatLongDate(fromDbDate(d.localDate))}</h3>
                {s.calories != null && <p className="text-sm text-stone-700">{s.calories.toLocaleString()} calories{s.proteinG != null ? ` · ${s.proteinG} g protein` : ""}{s.caloriesEstimated ? " (includes estimates)" : ""}</p>}
                {cats.map((c) => <div key={c} className="mt-3"><p className="text-xs font-bold uppercase tracking-wider text-stone-700">{c}</p><ul className="text-sm">{meals.filter((m) => m.category === c).map((m, i) => <li key={i}>{m.name}{m.isEstimate ? " (est.)" : ""}{m.calories != null ? ` — ${m.calories} cal` : ""}</li>)}</ul></div>)}
                {slug && <Link href={`/articles/${slug}`} className="mt-3 inline-block text-sm font-semibold text-mission underline">Read the day&apos;s log</Link>}
              </section>); })}
          </div>
        )}
        <div className="mb-5 mt-14 flex items-end justify-between"><h2 className="font-display text-4xl">Recipes</h2><Link href="/recipes" className="text-sm font-semibold text-mission underline">All recipes</Link></div>
        <ArticleGrid items={recipes} empty={{ title: "Recipes coming soon", description: "Family-friendly recipes are on the way — the kind the kids will actually eat." }} />
        <NewsletterCta source="what-i-eat" title="See what I'm eating, every day." />
      </Container>
    </>
  );
}
