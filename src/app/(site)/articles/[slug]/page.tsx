import type { Metadata } from "next";
import { MediaImg } from "@/components/site/MediaImg";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { getPublicArticle, adjacentArticles, latestArticles, articleCardSelect, PUBLIC_ARTICLE_WHERE } from "@/lib/public/content";
import { db } from "@/lib/db";
import { ogImageFor } from "@/lib/seo";
import { siteUrl } from "@/lib/env";
import { bodySchema, type ArticleBlock } from "@/shared/blocks";
import { Blocks } from "@/components/site/Blocks";
import { ShareBar } from "@/components/site/Share";
import { ArticleCard, articleKicker, fmtDate } from "@/components/site/cards";
import { VideoGallery } from "@/components/site/VideoGallery";
import { toPublicVideo } from "@/lib/public/videos";
import { NewsletterCta } from "@/components/site/PageParts";
import { DEFAULT_OG_IMAGE } from "@/shared/brand";
import { RecipeCard, type RecipeData } from "@/components/site/RecipeCard";
import { jsonLd } from "@/lib/public/jsonld";

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const a = await getPublicArticle(slug);
  if (a) return a;
  const r = await db.redirect.findUnique({ where: { fromPath: `/articles/${slug}` } });
  if (r && r.toPath.startsWith("/")) permanentRedirect(r.toPath);
  notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = await getPublicArticle(slug);
  if (!a) return { title: "Not found" };
  const img = await ogImageFor(a.ogImageId ?? a.featuredImageId, a.title);
  return {
    title: a.seoTitle || a.title,
    description: a.metaDescription || a.excerpt || undefined,
    alternates: { canonical: a.canonicalUrl || `/articles/${a.slug}` },
    openGraph: { type: "article", title: a.seoTitle || a.title, description: a.metaDescription || a.excerpt || undefined, url: siteUrl(`/articles/${a.slug}`), publishedTime: a.publishedAt?.toISOString(), modifiedTime: a.updatedAt.toISOString(), images: [img] },
    twitter: { card: "summary_large_image", images: [img.url] },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const a = await load(slug);
  const blocks = (bodySchema.safeParse(a.body).data ?? []) as ArticleBlock[];
  const url = siteUrl(`/articles/${a.slug}`);
  const [adj, related] = await Promise.all([
    adjacentArticles(a),
    (async () => {
      const manual = a.relatedFrom.map((r) => r.to).filter((x) => x.status === "PUBLISHED" && x.publishedAt && x.publishedAt <= new Date());
      if (manual.length >= 3) return manual.slice(0, 3);
      const catIds = a.categories.map((c) => c.categoryId);
      const more = await db.article.findMany({ where: { ...PUBLIC_ARTICLE_WHERE(), id: { notIn: [a.id, ...manual.map((m) => m.id)] }, ...(catIds.length ? { categories: { some: { categoryId: { in: catIds } } } } : {}) }, orderBy: { publishedAt: "desc" }, take: 3 - manual.length, select: articleCardSelect });
      const out = [...manual, ...more];
      return out.length ? out : latestArticles({ take: 3, excludeIds: [a.id] });
    })(),
  ]);
  const isFaith = a.type === "DEVOTIONAL" || a.categories.some((c) => c.category.slug === "faith-for-the-journey");
  const cta = a.type === "MISSION_LOG"
    ? { title: "Get tomorrow's mission log in your inbox.", source: "daily-logs" }
    : isFaith
      ? { title: "Receive daily encouragement for the journey.", source: "faith" }
      : { title: "Don't miss the next Field Note.", source: "article" };
  // Structured-data image: the article's own image, else the default share image.
  const ldImage = [siteUrl(a.featuredImageId ? `/media/${a.featuredImageId}` : DEFAULT_OG_IMAGE)];
  const publisher = { "@type": "Organization", name: "Operation Unchunk", logo: { "@type": "ImageObject", url: siteUrl("/brand/logo-primary-480.png") } };
  const recipe = a.type === "RECIPE" && a.recipe ? (a.recipe as unknown as RecipeData) : null;
  const ld: Record<string, unknown> = recipe ? {
    "@context": "https://schema.org", "@type": "Recipe", name: a.title, description: a.excerpt ?? undefined, datePublished: a.publishedAt?.toISOString(),
    author: { "@type": "Person", name: a.author.name }, image: ldImage,
    recipeYield: recipe.servings ? `${recipe.servings} servings` : undefined, prepTime: recipe.prepMinutes ? `PT${recipe.prepMinutes}M` : undefined, cookTime: recipe.cookMinutes ? `PT${recipe.cookMinutes}M` : undefined,
    recipeIngredient: recipe.ingredients ?? [], recipeInstructions: (recipe.instructions ?? []).map((t) => ({ "@type": "HowToStep", text: t })),
    nutrition: recipe.nutrition?.calories ? { "@type": "NutritionInformation", calories: `${recipe.nutrition.calories} calories` } : undefined,
  } : {
    "@context": "https://schema.org", "@type": a.type === "MISSION_LOG" ? "BlogPosting" : "Article", headline: a.title, description: a.excerpt ?? undefined,
    datePublished: a.publishedAt?.toISOString(), dateModified: a.updatedAt.toISOString(), author: { "@type": "Person", name: a.author.name },
    publisher, mainEntityOfPage: url, image: ldImage,
  };
  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(ld)} />
      <header className="canvas-dark text-bone">
        <div className="mx-auto max-w-3xl px-4 pb-10 pt-12 sm:px-6 sm:pt-16">
          <nav aria-label="Breadcrumb" className="mb-4 text-xs font-semibold uppercase tracking-wider text-bone/70"><Link href="/articles" className="hover:text-signal">Articles</Link>{a.categories[0] && <> / <Link href={`/articles?category=${a.categories[0].category.slug}`} className="hover:text-signal">{a.categories[0].category.name}</Link></>}</nav>
          <p className="eyebrow text-signal">{articleKicker(a)}</p>
          <h1 className="mt-2 font-display text-5xl leading-[0.92] sm:text-6xl">{a.title}</h1>
          {a.subtitle && <p className="mt-3 font-heading text-xl font-bold text-bone/90">{a.subtitle}</p>}
          <p className="mt-5 text-sm text-bone/75">By {a.author.name} · <time dateTime={a.publishedAt?.toISOString()}>{fmtDate(a.publishedAt)}</time>{a.updatedAt.getTime() - (a.publishedAt?.getTime() ?? 0) > 86400000 && <> · Updated {fmtDate(a.updatedAt)}</>}</p>
        </div>
      </header>
      {a.featuredImage && (
        <figure className="mx-auto -mt-2 max-w-4xl px-4 sm:px-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <MediaImg id={a.featuredImage.id} alt={a.featuredImage.alt ?? ""} width={a.featuredImage.width} height={a.featuredImage.height} priority sizes="(min-width: 896px) 860px, 100vw" className="h-auto w-full border-2 border-charcoal" />
          {a.featuredImage.caption && <figcaption className="mt-2 text-sm text-stone-700">{a.featuredImage.caption}</figcaption>}
        </figure>
      )}
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        {a.scriptureText && a.type === "DEVOTIONAL" && (
          <figure className="canvas-green mb-8 p-6 text-bone"><blockquote className="font-heading text-xl font-bold italic">“{a.scriptureText}”</blockquote><figcaption className="eyebrow mt-2 text-signal">{a.scriptureRef} (KJV)</figcaption></figure>
        )}
        {recipe && <RecipeCard r={recipe} />}
        <Blocks blocks={blocks} />
        {a.videos.some((v) => v.video.isPublished) && (
          <section className="mt-12" aria-labelledby="vids"><h2 id="vids" className="font-heading text-2xl font-extrabold">Watch</h2>
            <VideoGallery videos={a.videos.filter((v) => v.video.isPublished).map((v) => toPublicVideo(v.video))} className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3" /></section>
        )}
        {a.tags.length > 0 && <ul className="mt-10 flex flex-wrap gap-2" aria-label="Tags">{a.tags.map((t) => <li key={t.tagId} className="border border-stone-300 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider">#{t.tag.name}</li>)}</ul>}
        <div className="mt-8 border-t-2 border-charcoal pt-5"><ShareBar url={url} title={a.title} /></div>
        {(adj.prev || adj.next) && (
          <nav aria-label="More in this series" className="mt-8 grid gap-3 sm:grid-cols-2">
            {adj.prev ? <Link href={`/articles/${adj.prev.slug}`} className="border-2 border-charcoal p-4 hover:bg-bone-200"><span className="eyebrow !text-[0.68rem] text-stone-700">← Previous</span><span className="mt-1 block font-heading font-extrabold">{adj.prev.title}</span></Link> : <span />}
            {adj.next && <Link href={`/articles/${adj.next.slug}`} className="border-2 border-charcoal p-4 text-right hover:bg-bone-200"><span className="eyebrow !text-[0.68rem] text-stone-700">Next →</span><span className="mt-1 block font-heading font-extrabold">{adj.next.title}</span></Link>}
          </nav>
        )}
        <NewsletterCta source={cta.source} title={cta.title} />
      </div>
      {related.length > 0 && (
        <aside className="border-t-2 border-charcoal bg-bone-200" aria-labelledby="rel">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6"><h2 id="rel" className="font-display text-4xl">Keep Reading</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map((r) => <ArticleCard key={r.id} a={r} />)}</div></div>
        </aside>
      )}
    </article>
  );
}
