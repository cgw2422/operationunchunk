// Article CMS service: validation, autosave, revisions, permanent slugs + redirects,
// publish / schedule / unpublish / archive / duplicate. Callers must check permissions.
import { z } from "zod";
import { db } from "./db";
import { audit } from "./audit";
import { slugify } from "./slug";
import { uniqueArticleSlug } from "./articles";
import { bodySchema, blocksToPlain } from "@/shared/blocks";
import type { Prisma } from "@/generated/prisma/client";

export class CmsError extends Error {}

const ARTICLE_TYPES = ["ARTICLE", "MISSION_LOG", "DEVOTIONAL", "RECIPE", "WEEKLY_DEBRIEF", "MONTHLY_RECAP"] as const;
const recipeSchema = z.object({
  servings: z.number().int().positive().max(100).nullable().optional(),
  prepMinutes: z.number().int().min(0).max(2000).nullable().optional(),
  cookMinutes: z.number().int().min(0).max(2000).nullable().optional(),
  ingredients: z.array(z.string().max(300)).max(100).default([]),
  instructions: z.array(z.string().max(2000)).max(100).default([]),
  nutrition: z.object({ calories: z.number().nullable().optional(), proteinG: z.number().nullable().optional(), carbsG: z.number().nullable().optional(), fatG: z.number().nullable().optional() }).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export const articleInput = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  subtitle: z.string().trim().max(300).nullable().optional(),
  slug: z.string().trim().max(120).optional(),
  type: z.enum(ARTICLE_TYPES),
  excerpt: z.string().trim().max(500).nullable().optional(),
  body: bodySchema,
  featuredImageId: z.string().nullable().optional(),
  ogImageId: z.string().nullable().optional(),
  featured: z.boolean().default(false),
  showOnHomepage: z.boolean().default(true),
  seoTitle: z.string().trim().max(200).nullable().optional(),
  metaDescription: z.string().trim().max(320).nullable().optional(),
  canonicalUrl: z.string().trim().url().max(500).nullable().optional().or(z.literal("").transform(() => null)),
  dayNumber: z.number().int().positive().max(100000).nullable().optional(),
  scriptureRef: z.string().trim().max(100).nullable().optional(),
  scriptureText: z.string().trim().max(3000).nullable().optional(),
  recipe: recipeSchema.nullable().optional(),
  categoryIds: z.array(z.string()).max(20).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  relatedIds: z.array(z.string()).max(6).default([]),
  videoIds: z.array(z.string()).max(10).default([]),
});
export type ArticleInput = z.infer<typeof articleInput>;

async function assertPublicMedia(ids: (string | null | undefined)[]) {
  const list = ids.filter((x): x is string => !!x);
  if (!list.length) return;
  const n = await db.mediaAsset.count({ where: { id: { in: list }, visibility: "PUBLIC" } });
  if (n !== new Set(list).size) throw new CmsError("Images used in articles must be public media-library images.");
}

/** Collect media ids referenced by blocks so we can verify they are PUBLIC. */
function blockMediaIds(body: ArticleInput["body"]): string[] {
  const ids: string[] = [];
  for (const b of body) {
    const p = b.props as Record<string, unknown>;
    if (b.type === "image" && typeof p.mediaId === "string") ids.push(p.mediaId);
    if (b.type === "gallery" && Array.isArray(p.images)) for (const im of p.images as { mediaId?: string }[]) if (im.mediaId) ids.push(im.mediaId);
  }
  return ids;
}

export async function createArticle(authorId: string, type: ArticleInput["type"] = "ARTICLE", title = "Untitled draft") {
  const a = await db.article.create({ data: { title, type, slug: await uniqueArticleSlug(`${title}-${Date.now().toString(36)}`), authorId, body: [] } });
  await audit(authorId, "article.created", "Article", a.id);
  return a;
}

/**
 * Save editor content. Slugs of articles that have ever been published are permanent: changing one
 * creates a redirect from the old URL so shared links keep working.
 */
export async function saveArticle(actorId: string, id: string, raw: unknown, opts: { revision?: boolean; note?: string } = {}) {
  const p = articleInput.safeParse(raw);
  if (!p.success) throw new CmsError(p.error.issues[0]?.message ?? "Invalid article");
  const v = p.data;
  const cur = await db.article.findUnique({ where: { id } });
  if (!cur) throw new CmsError("Article not found");
  await assertPublicMedia([v.featuredImageId, v.ogImageId, ...blockMediaIds(v.body)]);

  let slug = cur.slug;
  const wanted = v.slug ? slugify(v.slug) : cur.slug;
  if (wanted && wanted !== cur.slug) {
    const taken = await db.article.findFirst({ where: { slug: wanted, NOT: { id } }, select: { id: true } });
    if (taken) throw new CmsError("That URL slug is already used by another article.");
    const redirectClash = await db.redirect.findUnique({ where: { fromPath: `/articles/${wanted}` } });
    if (redirectClash) await db.redirect.delete({ where: { id: redirectClash.id } }); // reclaiming an old slug
    slug = wanted;
  }
  const everPublished = !!cur.publishedAt;
  const excerpt = v.excerpt || blocksToPlain(v.body as never).slice(0, 240) || null;

  await db.$transaction(async (tx) => {
    if (slug !== cur.slug && everPublished) {
      await tx.redirect.upsert({ where: { fromPath: `/articles/${cur.slug}` }, create: { fromPath: `/articles/${cur.slug}`, toPath: `/articles/${slug}` }, update: { toPath: `/articles/${slug}` } });
      // Re-point older redirects to the newest URL (avoid chains).
      await tx.redirect.updateMany({ where: { toPath: `/articles/${cur.slug}` }, data: { toPath: `/articles/${slug}` } });
    }
    await tx.article.update({
      where: { id },
      data: {
        title: v.title, subtitle: v.subtitle || null, slug, type: v.type, excerpt, body: v.body as Prisma.InputJsonValue,
        featuredImageId: v.featuredImageId || null, ogImageId: v.ogImageId || null, featured: v.featured, showOnHomepage: v.showOnHomepage,
        seoTitle: v.seoTitle || null, metaDescription: v.metaDescription || null, canonicalUrl: v.canonicalUrl || null,
        dayNumber: v.dayNumber ?? null, scriptureRef: v.scriptureRef || null, scriptureText: v.scriptureText || null,
        recipe: v.type === "RECIPE" && v.recipe ? (v.recipe as Prisma.InputJsonValue) : undefined,
      },
    });
    await tx.articleCategory.deleteMany({ where: { articleId: id } });
    const cats = await tx.category.findMany({ where: { id: { in: v.categoryIds } }, select: { id: true } });
    if (cats.length) await tx.articleCategory.createMany({ data: cats.map((c) => ({ articleId: id, categoryId: c.id })) });
    await tx.articleTag.deleteMany({ where: { articleId: id } });
    for (const name of [...new Set(v.tags.map((t) => t.trim()))]) {
      const tslug = slugify(name);
      if (!tslug) continue;
      const tag = await tx.tag.upsert({ where: { slug: tslug }, create: { slug: tslug, name }, update: {} });
      await tx.articleTag.create({ data: { articleId: id, tagId: tag.id } });
    }
    await tx.relatedArticle.deleteMany({ where: { fromId: id } });
    const rel = v.relatedIds.filter((r) => r !== id);
    if (rel.length) await tx.relatedArticle.createMany({ data: rel.map((r) => ({ fromId: id, toId: r })), skipDuplicates: true });
    await tx.videoArticle.deleteMany({ where: { articleId: id } });
    if (v.videoIds.length) await tx.videoArticle.createMany({ data: v.videoIds.map((videoId) => ({ videoId, articleId: id })), skipDuplicates: true });
  });

  if (opts.revision) await createRevision(id, actorId, opts.note);
  return db.article.findUniqueOrThrow({ where: { id } });
}

export async function createRevision(articleId: string, actorId: string | null, note?: string) {
  const a = await db.article.findUniqueOrThrow({ where: { id: articleId } });
  const last = await db.articleRevision.findFirst({ where: { articleId }, orderBy: { createdAt: "desc" } });
  const snap = { title: a.title, subtitle: a.subtitle, slug: a.slug, excerpt: a.excerpt, body: a.body, seoTitle: a.seoTitle, metaDescription: a.metaDescription, featuredImageId: a.featuredImageId };
  if (last && JSON.stringify(last.snapshot) === JSON.stringify(snap)) return last;
  return db.articleRevision.create({ data: { articleId, snapshot: snap as Prisma.InputJsonValue, note: note ?? null, createdById: actorId } });
}

export async function restoreRevision(actorId: string, articleId: string, revisionId: string) {
  const r = await db.articleRevision.findFirst({ where: { id: revisionId, articleId } });
  if (!r) throw new CmsError("Revision not found");
  await createRevision(articleId, actorId, "Before restoring an older revision");
  const s = r.snapshot as Record<string, unknown>;
  await db.article.update({ where: { id: articleId }, data: { title: String(s.title), subtitle: (s.subtitle as string) ?? null, excerpt: (s.excerpt as string) ?? null, body: s.body as Prisma.InputJsonValue, seoTitle: (s.seoTitle as string) ?? null, metaDescription: (s.metaDescription as string) ?? null } });
  await audit(actorId, "article.revision_restored", "Article", articleId, { revisionId });
}

/** Mission logs created from Today's Mission must be published via that workflow (it writes the approved stats). */
async function guardMissionLog(id: string) {
  const s = await db.dailySummary.findFirst({ where: { articleId: id }, select: { id: true, publishDraft: true } });
  const approved = s && (s.publishDraft as { approved?: unknown } | null)?.approved;
  if (s && !approved) throw new CmsError("This mission log is linked to a day. Approve it from Complete Today's Mission so the day's stats are published with it.");
}

export async function publishArticle(actorId: string, id: string) {
  await guardMissionLog(id);
  const a = await db.article.findUniqueOrThrow({ where: { id } });
  if (!a.title.trim()) throw new CmsError("Add a title before publishing.");
  if (a.isDevSeed && process.env.NODE_ENV === "production") throw new CmsError("Development sample content can't be published in production.");
  await createRevision(id, actorId, "Published");
  await db.$transaction([
    db.article.update({ where: { id }, data: { status: "PUBLISHED", publishedAt: a.publishedAt ?? new Date(), scheduledAt: null } }),
    db.publishingJob.updateMany({ where: { entityType: "Article", entityId: id, status: "PENDING" }, data: { status: "CANCELLED" } }),
    db.publishingApproval.create({ data: { entityType: "Article", entityId: id, action: "publish", approvedById: actorId } }),
  ]);
  await audit(actorId, "article.published", "Article", id);
}

export async function scheduleArticle(actorId: string, id: string, when: Date) {
  if (when.getTime() <= Date.now()) throw new CmsError("Pick a time in the future.");
  await guardMissionLog(id);
  await db.$transaction([
    db.article.update({ where: { id }, data: { status: "SCHEDULED", scheduledAt: when } }),
    db.publishingJob.updateMany({ where: { entityType: "Article", entityId: id, status: "PENDING" }, data: { status: "CANCELLED" } }),
    db.publishingJob.create({ data: { entityType: "Article", entityId: id, action: "publish", runAt: when } }),
    db.publishingApproval.create({ data: { entityType: "Article", entityId: id, action: "schedule", approvedById: actorId, summary: { runAt: when.toISOString() } } }),
  ]);
  await audit(actorId, "article.scheduled", "Article", id, { runAt: when.toISOString() });
}

export async function setArticleStatus(actorId: string, id: string, status: "UNPUBLISHED" | "ARCHIVED" | "DRAFT") {
  await db.$transaction([
    db.article.update({ where: { id }, data: { status, scheduledAt: null } }),
    db.publishingJob.updateMany({ where: { entityType: "Article", entityId: id, status: "PENDING" }, data: { status: "CANCELLED" } }),
  ]);
  await audit(actorId, `article.${status.toLowerCase()}`, "Article", id);
}

export async function duplicateArticle(actorId: string, id: string) {
  const a = await db.article.findUniqueOrThrow({ where: { id }, include: { categories: true, tags: true } });
  const copy = await db.article.create({
    data: {
      title: `${a.title} (copy)`, subtitle: a.subtitle, type: a.type, excerpt: a.excerpt, body: a.body as Prisma.InputJsonValue, featuredImageId: a.featuredImageId,
      slug: await uniqueArticleSlug(`${a.slug}-copy`), authorId: actorId, recipe: (a.recipe ?? undefined) as Prisma.InputJsonValue | undefined,
      scriptureRef: a.scriptureRef, scriptureText: a.scriptureText, seoTitle: a.seoTitle, metaDescription: a.metaDescription,
      categories: { create: a.categories.map((c) => ({ categoryId: c.categoryId })) }, tags: { create: a.tags.map((t) => ({ tagId: t.tagId })) },
    },
  });
  await audit(actorId, "article.duplicated", "Article", copy.id, { from: id });
  return copy;
}

export async function deleteArticle(actorId: string, id: string) {
  const a = await db.article.findUniqueOrThrow({ where: { id } });
  if (a.publishedAt) throw new CmsError("Published articles can't be deleted (their URL is permanent). Archive or unpublish it instead.");
  await db.article.delete({ where: { id } });
  await audit(actorId, "article.deleted", "Article", id);
}
