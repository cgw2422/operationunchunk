import { notFound } from "next/navigation";
import { requirePermissionPage } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/env";
import { bodySchema, type ArticleBlock } from "@/shared/blocks";
import { AdminHeader } from "@/components/admin/ui";
import { ArticleEditor, type EditorArticle } from "@/components/admin/ArticleEditor";
import { Alert } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/ui/client";
import { duplicateArticleAction, deleteArticleAction, restoreRevisionAction } from "../actions";
import Link from "next/link";

export const metadata = { title: "Edit article" };

export default async function EditArticle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; restored?: string }> }) {
  const u = await requirePermissionPage("articles.manage");
  const { id } = await params;
  const sp = await searchParams;
  const a = await db.article.findUnique({
    where: { id },
    include: { categories: true, tags: { include: { tag: true } }, relatedFrom: { include: { to: { select: { id: true, title: true } } } }, videos: { include: { video: { select: { id: true, title: true } } } }, revisions: { orderBy: { createdAt: "desc" }, take: 20, select: { id: true, note: true, createdAt: true } }, dailySummary: { select: { localDate: true } } },
  });
  if (!a) notFound();
  const [categories, reusable] = await Promise.all([db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }), db.reusableBlock.findMany({ where: { scope: "article" }, select: { id: true, name: true } })]);
  const initial: EditorArticle = {
    id: a.id, title: a.title, subtitle: a.subtitle, slug: a.slug, type: a.type, excerpt: a.excerpt, body: (bodySchema.safeParse(a.body).data ?? []) as ArticleBlock[],
    featuredImageId: a.featuredImageId, ogImageId: a.ogImageId, featured: a.featured, showOnHomepage: a.showOnHomepage, seoTitle: a.seoTitle, metaDescription: a.metaDescription,
    canonicalUrl: a.canonicalUrl, dayNumber: a.dayNumber, scriptureRef: a.scriptureRef, scriptureText: a.scriptureText, recipe: (a.recipe as EditorArticle["recipe"]) ?? null,
    categoryIds: a.categories.map((c) => c.categoryId), tags: a.tags.map((t) => t.tag.name), related: a.relatedFrom.map((r) => r.to), videos: a.videos.map((v) => v.video),
    status: a.status, publishedAt: a.publishedAt?.toISOString() ?? null, scheduledAt: a.scheduledAt?.toISOString() ?? null,
  };
  return (
    <div>
      <AdminHeader title="Edit article" back={{ href: "/admin/articles", label: "Articles" }} actions={<>
        <form action={duplicateArticleAction}><input type="hidden" name="id" value={a.id} /><SubmitButton className="btn btn-outline btn-sm">Duplicate</SubmitButton></form>
        {!a.publishedAt && <form action={deleteArticleAction}><input type="hidden" name="id" value={a.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete this draft permanently?">Delete draft</ConfirmButton></form>}
      </>} />
      {sp.error && <div className="mb-4"><Alert tone="error">{sp.error}</Alert></div>}
      {sp.restored && <div className="mb-4"><Alert tone="success">Revision restored. The previous version was saved to history.</Alert></div>}
      {a.isDevSeed && <div className="mb-4"><Alert tone="warning">This is development sample content and must not be published in production.</Alert></div>}
      {a.dailySummary && <div className="mb-4"><Alert tone="info">This mission log is linked to {a.dailySummary.localDate.toISOString().slice(0, 10)}. Publish it from <Link className="underline" href={`/app/mission?date=${a.dailySummary.localDate.toISOString().slice(0, 10)}`}>Complete Today&apos;s Mission</Link> so the day&apos;s approved stats publish with it.</Alert></div>}
      <ArticleEditor initial={initial} categories={categories} reusable={reusable} siteOrigin={siteUrl("").replace(/\/$/, "")} canPublish={can(u, "articles.publish")} />
      <details className="panel mt-8 p-4">
        <summary className="cursor-pointer font-heading font-extrabold">Revision history ({a.revisions.length})</summary>
        <ul className="mt-3 divide-y divide-stone-200 text-sm">{a.revisions.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-2 py-2"><span>{r.createdAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}{r.note ? ` — ${r.note}` : ""}</span>
            <form action={restoreRevisionAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="revisionId" value={r.id} /><ConfirmButton className="btn btn-ghost btn-sm" message="Restore this revision? Current content is saved to history first.">Restore</ConfirmButton></form></li>
        ))}{!a.revisions.length && <li className="py-2 text-stone-700">Revisions are saved when you click “Save version”, publish, or regenerate.</li>}</ul>
      </details>
    </div>
  );
}
