// Private journal: structured entries (all optional). An entry never becomes public by itself.
// "Publish as article" copies only the sections the owner ticks into a DRAFT article, which still
// goes through the normal article review and publish flow.
import { z } from "zod";
import { db } from "../db";
import { audit } from "../audit";
import { can, type AuthUser } from "../auth/core";
import { uniqueArticleSlug } from "../articles";
import { ValidationError } from "./fields";
import { getTrackerContext } from "./context";
import { dbDate, isLocalDate, formatLongDate, fromDbDate } from "@/shared/dates";
import { newBlockId, type ArticleBlock } from "@/shared/blocks";

export const JOURNAL_SECTIONS = [
  ["feeling", "How I'm feeling"],
  ["victories", "Victories"],
  ["challenges", "Challenges"],
  ["lessons", "Lessons learned"],
  ["faithReflection", "Faith reflection"],
  ["content", "Journal"],
  ["notes", "Private notes"],
] as const;
export type JournalSection = (typeof JOURNAL_SECTIONS)[number][0];
/** Sections offered for an article by default. Private notes and feelings start unticked. */
export const DEFAULT_ARTICLE_SECTIONS: JournalSection[] = ["victories", "challenges", "lessons", "faithReflection", "content"];

const text = z.string().max(10000).optional().transform((s) => (s ?? "").trim() || null);
const rating = z.union([z.string(), z.number()]).optional().transform((v, ctx) => {
  if (v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 5) { ctx.addIssue({ code: "custom", message: "Choose 1 to 5." }); return z.NEVER; }
  return n;
});
export const journalSchema = z.object({
  date: z.string().refine(isLocalDate, "Choose a valid date."),
  title: z.string().max(200).optional().transform((s) => (s ?? "").trim() || null),
  mood: rating,
  energy: rating,
  feeling: text, victories: text, challenges: text, lessons: text, faithReflection: text, notes: text,
  content: text,
});

export async function saveJournal(userId: string, raw: unknown, id?: string | null) {
  const r = journalSchema.safeParse(raw);
  if (!r.success) {
    const errors: Record<string, string> = {};
    for (const i of r.error.issues) errors[String(i.path[0] ?? "_")] ??= i.message;
    throw new ValidationError(errors);
  }
  const v = r.data;
  const ctx = await getTrackerContext(userId);
  if (v.date > ctx.today) throw new ValidationError({ date: "Can't date an entry in the future." });
  const filled = [v.title, v.mood, v.energy, v.feeling, v.victories, v.challenges, v.lessons, v.faithReflection, v.notes, v.content].some((x) => x != null);
  if (!filled) throw new ValidationError({ _: "Write something first." });
  const data = { localDate: dbDate(v.date), title: v.title, mood: v.mood, energy: v.energy, feeling: v.feeling, victories: v.victories, challenges: v.challenges, lessons: v.lessons, faithReflection: v.faithReflection, notes: v.notes, content: v.content ?? "" };
  if (id) {
    const res = await db.journalEntry.updateMany({ where: { id, userId }, data });
    if (!res.count) throw new ValidationError({ _: "That entry wasn't found." });
    return id;
  }
  return (await db.journalEntry.create({ data: { userId, ...data } })).id;
}

export async function deleteJournal(userId: string, id: string) {
  await db.journalEntry.deleteMany({ where: { id, userId } });
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function paragraphs(s: string) {
  return s.split(/\n{2,}|\r\n\r\n/).map((p) => `<p>${esc(p).replace(/\r?\n/g, "<br>")}</p>`).join("");
}

/** Create (or refresh, while still a draft) an article draft from the chosen journal sections. */
export async function journalToArticleDraft(user: AuthUser, id: string, sections: string[]) {
  if (!can(user, "articles.manage")) throw new ValidationError({ _: "Your account can't create articles." });
  const e = await db.journalEntry.findFirst({ where: { id, userId: user.id } });
  if (!e) throw new ValidationError({ _: "That entry wasn't found." });
  const chosen = JOURNAL_SECTIONS.filter(([k]) => sections.includes(k) && (e as Record<string, unknown>)[k]);
  if (!chosen.length) throw new ValidationError({ _: "Choose at least one section that has writing in it." });
  const blocks: ArticleBlock[] = [];
  for (const [k, label] of chosen) {
    if (k !== "content") blocks.push({ id: newBlockId(), type: "heading", role: k, props: { level: 2, text: label } });
    blocks.push({ id: newBlockId(), type: "text", role: k, props: { html: paragraphs(String((e as Record<string, unknown>)[k])) } });
  }
  const title = e.title || `Journal: ${formatLongDate(fromDbDate(e.localDate))}`;
  const excerpt = String((e as Record<string, unknown>)[chosen[0][0]]).slice(0, 280);
  if (e.articleId) {
    const a = await db.article.findUnique({ where: { id: e.articleId } });
    if (a && a.status !== "DRAFT") throw new ValidationError({ _: "That article has already been scheduled or published. Edit it in Articles." });
    if (a) {
      await db.articleRevision.create({ data: { articleId: a.id, snapshot: { title: a.title, body: a.body, excerpt: a.excerpt } as object, note: "Before refreshing from the journal", createdById: user.id } });
      await db.article.update({ where: { id: a.id }, data: { title, body: blocks as object[], excerpt } });
      await audit(user.id, "journal.article_refreshed", "Article", a.id, { sections: chosen.map(([k]) => k) });
      return a.id;
    }
  }
  const a = await db.article.create({ data: { type: "ARTICLE", title, slug: await uniqueArticleSlug(title), excerpt, body: blocks as object[], authorId: user.id, status: "DRAFT" } });
  await db.journalEntry.update({ where: { id: e.id }, data: { articleId: a.id } });
  await audit(user.id, "journal.article_drafted", "Article", a.id, { sections: chosen.map(([k]) => k) });
  return a.id;
}

