// Admin lookups for editors: articles (for related/picker) and videos.
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = await getCurrentUser();
  if (!u || !(can(u, "articles.manage") || can(u, "newsletters.manage"))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind");
  const q = url.searchParams.get("q")?.slice(0, 100) ?? "";
  if (kind === "videos") {
    const items = await db.video.findMany({ where: q ? { title: { contains: q, mode: "insensitive" } } : {}, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, title: true, platform: true, isPublished: true } });
    return NextResponse.json({ items });
  }
  const status = url.searchParams.get("status");
  const type = url.searchParams.get("type");
  const category = url.searchParams.get("category");
  const items = await db.article.findMany({
    where: {
      ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] } : {}),
      ...(status ? { status: status as never } : {}),
      ...(type ? { type: type as never } : {}),
      ...(category ? { categories: { some: { category: { slug: category } } } } : {}),
    },
    orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }], take: 40,
    select: { id: true, title: true, slug: true, status: true, type: true, publishedAt: true, excerpt: true, featuredImageId: true, dayNumber: true, categories: { select: { category: { select: { name: true } } } } },
  });
  return NextResponse.json({ items });
}
