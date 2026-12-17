"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { assertTracker } from "@/lib/auth/session";
import { ValidationError } from "@/lib/tracking/fields";
import { saveJournal, deleteJournal, journalToArticleDraft } from "@/lib/tracking/journal";

export type JournalState = { errors?: Record<string, string> };

export async function saveJournalAction(_: JournalState, fd: FormData): Promise<JournalState> {
  const u = await assertTracker();
  const raw: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$")) raw[k] = v;
  let id: string;
  try {
    id = await saveJournal(u.id, raw, raw.id || null);
  } catch (e) {
    if (e instanceof ValidationError) return { errors: e.fieldErrors };
    throw e;
  }
  revalidatePath("/app", "layout");
  redirect(`/app/journal/${id}?saved=1`);
}

export async function deleteJournalAction(fd: FormData) {
  const u = await assertTracker();
  await deleteJournal(u.id, String(fd.get("id")));
  revalidatePath("/app", "layout");
  redirect("/app/journal");
}

export async function journalArticleAction(fd: FormData) {
  const u = await assertTracker();
  const id = String(fd.get("id"));
  let articleId: string;
  try {
    articleId = await journalToArticleDraft(u, id, fd.getAll("section").map(String));
  } catch (e) {
    if (e instanceof ValidationError) redirect(`/app/journal/${id}?err=${encodeURIComponent(e.message)}#publish`);
    throw e;
  }
  redirect(`/admin/articles/${articleId}`);
}
