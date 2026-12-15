import { notFound } from "next/navigation";
import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { bodySchema, type ArticleBlock } from "@/shared/blocks";
import { Blocks } from "@/components/site/Blocks";
import { RecipeCard, type RecipeData } from "@/components/site/RecipeCard";
import { articleKicker } from "@/components/site/cards";

export const metadata = { title: "Preview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PreviewContent({ params }: { params: Promise<{ id: string }> }) {
  await requirePermissionPage("articles.manage");
  const { id } = await params;
  const a = await db.article.findUnique({ where: { id }, include: { categories: { include: { category: true } } } });
  if (!a) notFound();
  const blocks = (bodySchema.safeParse(a.body).data ?? []) as ArticleBlock[];
  return (
    <article className="min-h-screen bg-bone">
      <p className="bg-signal px-4 py-2 text-center text-sm font-bold">Preview — {a.status.toLowerCase()} · not visible to the public unless published</p>
      <header className="canvas-dark px-4 pb-10 pt-10 text-bone sm:px-8"><div className="mx-auto max-w-3xl"><p className="eyebrow text-signal">{articleKicker(a)}</p><h1 className="mt-2 font-display text-5xl leading-[0.92]">{a.title}</h1>{a.subtitle && <p className="mt-3 font-heading text-xl font-bold">{a.subtitle}</p>}</div></header>
      <div className="mx-auto max-w-3xl px-4 py-10">
        {a.featuredImageId && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/media/${a.featuredImageId}`} alt="" className="mb-8 w-full border-2 border-charcoal" />
        )}
        {a.scriptureText && a.type === "DEVOTIONAL" && <figure className="canvas-green mb-8 p-6 text-bone"><blockquote className="font-heading text-xl font-bold italic">“{a.scriptureText}”</blockquote><figcaption className="eyebrow mt-2 text-signal">{a.scriptureRef} (KJV)</figcaption></figure>}
        {a.type === "RECIPE" && a.recipe ? <RecipeCard r={a.recipe as unknown as RecipeData} /> : null}
        <Blocks blocks={blocks} preview />
      </div>
    </article>
  );
}
