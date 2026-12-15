import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { latestArticles } from "@/lib/public/content";
import { PageHero, Container, ArticleGrid, NewsletterCta } from "@/components/site/PageParts";
import { EmptyState } from "@/components/ui";
import { formatLongDate, fromDbDate } from "@/shared/dates";

export const metadata: Metadata = { title: "Milestones", description: "Milestones reached on Operation Unchunk — on the scale and beyond it.", alternates: { canonical: "/milestones" } };

export default async function Milestones() {
  const ms = await db.publicMilestone.findMany({ where: { revokedAt: null }, orderBy: { achievedOn: "desc" } });
  const slugs = new Map((await db.article.findMany({ where: { id: { in: ms.map((m) => m.articleId).filter((x): x is string => !!x) }, status: "PUBLISHED", publishedAt: { lte: new Date() } }, select: { id: true, slug: true } })).map((a) => [a.id, a.slug]));
  const nsv = await latestArticles({ take: 3, category: "non-scale-victories" });
  return (
    <>
      <PageHero path="/milestones" eyebrow="Mile markers" title="Milestones" subtitle="Every one of these was earned. Some are on the scale. The best ones usually aren't." />
      <Container narrow>
        {ms.length === 0 ? <EmptyState title="The first milestone is out there">I&apos;ll celebrate every one right here — on the scale and off it. Subscribe and celebrate the next one with me.</EmptyState> : (
          <ol className="relative space-y-6 border-l-4 border-mission pl-6">
            {ms.map((m) => { const slug = m.articleId ? slugs.get(m.articleId) : null; return (
              <li key={m.id} className="relative">
                <span aria-hidden className="absolute -left-[38px] top-1 grid h-7 w-7 place-items-center rounded-full bg-signal text-sm">🏆</span>
                <p className="eyebrow !text-[0.7rem] text-stone-700">{formatLongDate(fromDbDate(m.achievedOn))}</p>
                <h2 className="font-heading text-xl font-extrabold">{m.title}</h2>
                {m.description && <p className="mt-1 text-stone-700">{m.description}</p>}
                {m.imageId && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/media/${m.imageId}`} alt="" loading="lazy" className="mt-3 max-h-72 border-2 border-charcoal" />
                )}
                {slug && <Link href={`/articles/${slug}`} className="mt-2 inline-block text-sm font-semibold text-mission underline">Read the story</Link>}
              </li>); })}
          </ol>
        )}
      </Container>
      {nsv.length > 0 && <Container><h2 className="mb-5 font-display text-4xl">Non-Scale Victories</h2><ArticleGrid items={nsv} empty={{ title: "", description: "" }} /></Container>}
      <Container className="!pt-0"><NewsletterCta source="milestones" title="Celebrate the next milestone with me." /></Container>
    </>
  );
}
