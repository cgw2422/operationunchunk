"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { assertPermission } from "@/lib/auth/session";
import * as cms from "@/lib/cms";
import { db } from "@/lib/db";

export type SaveResult = { ok: boolean; error?: string; slug?: string; savedAt?: string; status?: string };

function refresh() { revalidatePath("/", "layout"); }

export async function saveArticleAction(id: string, data: unknown, opts: { revision?: boolean } = {}): Promise<SaveResult> {
  const u = await assertPermission("articles.manage");
  try {
    const a = await cms.saveArticle(u.id, id, data, { revision: opts.revision, note: opts.revision ? "Manual save" : undefined });
    if (a.status === "PUBLISHED") refresh();
    return { ok: true, slug: a.slug, savedAt: new Date().toISOString(), status: a.status };
  } catch (e) {
    if (e instanceof cms.CmsError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Save failed. Your changes are still in the editor — try again." };
  }
}

export async function articleStatusAction(id: string, action: "publish" | "schedule" | "unpublish" | "archive" | "draft", when?: string): Promise<SaveResult> {
  const u = await assertPermission("articles.publish");
  try {
    if (action === "publish") await cms.publishArticle(u.id, id);
    else if (action === "schedule") {
      const d = when ? new Date(when) : null;
      if (!d || Number.isNaN(d.getTime())) return { ok: false, error: "Pick a date and time." };
      await cms.scheduleArticle(u.id, id, d);
    } else await cms.setArticleStatus(u.id, id, action === "unpublish" ? "UNPUBLISHED" : action === "archive" ? "ARCHIVED" : "DRAFT");
    refresh();
    const a = await db.article.findUniqueOrThrow({ where: { id }, select: { status: true } });
    return { ok: true, status: a.status };
  } catch (e) {
    if (e instanceof cms.CmsError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function newArticleAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  const type = String(fd.get("type") || "ARTICLE");
  const a = await cms.createArticle(u.id, (["ARTICLE", "DEVOTIONAL", "RECIPE", "WEEKLY_DEBRIEF", "MONTHLY_RECAP", "MISSION_LOG"].includes(type) ? type : "ARTICLE") as never);
  redirect(`/admin/articles/${a.id}`);
}

export async function duplicateArticleAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  const a = await cms.duplicateArticle(u.id, String(fd.get("id")));
  redirect(`/admin/articles/${a.id}`);
}

export async function deleteArticleAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  try { await cms.deleteArticle(u.id, String(fd.get("id"))); } catch (e) {
    if (e instanceof cms.CmsError) redirect(`/admin/articles/${fd.get("id")}?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect("/admin/articles");
}

export async function restoreRevisionAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  const id = String(fd.get("id"));
  await cms.restoreRevision(u.id, id, String(fd.get("revisionId")));
  redirect(`/admin/articles/${id}?restored=1`);
}
