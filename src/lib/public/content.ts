// PUBLIC content queries. Only PUBLISHED content whose publishedAt is in the past.
import { db } from "../db";
import type { Prisma } from "@/generated/prisma/client";

// Development sample content (isDevSeed) is never public in production.
export const PUBLIC_ARTICLE_WHERE = (): Prisma.ArticleWhereInput => ({
  status: "PUBLISHED",
  publishedAt: { lte: new Date() },
  ...(process.env.NODE_ENV === "production" ? { isDevSeed: false } : {}),
});

export const articleCardSelect = {
  id: true,
  type: true,
  title: true,
  subtitle: true,
  slug: true,
  excerpt: true,
  featuredImageId: true,
  publishedAt: true,
  status: true,
  dayNumber: true,
  missionDate: true,
  featured: true,
  categories: { select: { category: { select: { name: true, slug: true } } } },
} satisfies Prisma.ArticleSelect;

export type ArticleCard = Prisma.ArticleGetPayload<{ select: typeof articleCardSelect }>;

export function articlePath(slug: string) {
  return `/articles/${slug}`;
}

export async function latestArticles(opts: { take?: number; type?: Prisma.ArticleWhereInput["type"]; excludeIds?: string[]; homepage?: boolean; category?: string } = {}) {
  return db.article.findMany({
    where: {
      ...PUBLIC_ARTICLE_WHERE(),
      ...(opts.type ? { type: opts.type } : {}),
      ...(opts.homepage ? { showOnHomepage: true } : {}),
      ...(opts.excludeIds?.length ? { id: { notIn: opts.excludeIds } } : {}),
      ...(opts.category ? { categories: { some: { category: { slug: opts.category } } } } : {}),
    },
    orderBy: { publishedAt: "desc" },
    take: opts.take ?? 6,
    select: articleCardSelect,
  });
}

export async function searchArticles(params: { q?: string; category?: string; from?: string; to?: string; page?: number; perPage?: number; type?: Prisma.ArticleWhereInput["type"] }) {
  const perPage = params.perPage ?? 12;
  const page = Math.max(1, params.page ?? 1);
  const where: Prisma.ArticleWhereInput = {
    ...PUBLIC_ARTICLE_WHERE(),
    ...(params.type ? { type: params.type } : {}),
    ...(params.q ? { OR: [{ title: { contains: params.q, mode: "insensitive" } }, { excerpt: { contains: params.q, mode: "insensitive" } }, { subtitle: { contains: params.q, mode: "insensitive" } }] } : {}),
    ...(params.category ? { categories: { some: { category: { slug: params.category } } } } : {}),
  };
  if (params.from || params.to) {
    where.AND = [
      ...(params.from ? [{ publishedAt: { gte: new Date(`${params.from}T00:00:00Z`) } }] : []),
      ...(params.to ? [{ publishedAt: { lte: new Date(`${params.to}T23:59:59Z`) } }] : []),
    ];
  }
  const [items, total] = await Promise.all([
    db.article.findMany({ where, orderBy: { publishedAt: "desc" }, skip: (page - 1) * perPage, take: perPage, select: articleCardSelect }),
    db.article.count({ where }),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / perPage)) };
}

export async function getPublicArticle(slug: string) {
  return db.article.findFirst({
    where: { slug, ...PUBLIC_ARTICLE_WHERE() },
    include: {
      author: { select: { name: true } },
      categories: { include: { category: true } },
      tags: { include: { tag: true } },
      relatedFrom: { include: { to: { select: articleCardSelect } } },
      featuredImage: { select: { id: true, alt: true, width: true, height: true, caption: true } },
      videos: { include: { video: true } },
    },
  });
}

export async function adjacentArticles(a: { id: string; publishedAt: Date | null; type: string }) {
  if (!a.publishedAt) return { prev: null, next: null };
  const base = { ...PUBLIC_ARTICLE_WHERE(), type: a.type as never, id: { not: a.id } };
  const [prev, next] = await Promise.all([
    db.article.findFirst({ where: { ...base, publishedAt: { lt: a.publishedAt } }, orderBy: { publishedAt: "desc" }, select: { slug: true, title: true } }),
    db.article.findFirst({ where: { ...base, publishedAt: { gt: a.publishedAt, lte: new Date() } }, orderBy: { publishedAt: "asc" }, select: { slug: true, title: true } }),
  ]);
  return { prev, next };
}

export async function latestVideos(take = 3, homepage = false) {
  return db.video.findMany({
    where: { isPublished: true, ...(homepage ? { showOnHomepage: true } : {}) },
    orderBy: [{ featured: "desc" }, { publishedAt: "desc" }],
    take,
  });
}

export async function publicCategories() {
  return db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}
