// Article helpers shared by admin editor, mission-log generator and reports.
import { db } from "./db";
import { slugify } from "./slug";

/** A slug no other article or redirect already uses. Slugs are permanent once published. */
export async function uniqueArticleSlug(base: string, excludeId?: string): Promise<string> {
  const root = slugify(base) || "post";
  for (let i = 0; i < 200; i++) {
    const s = i === 0 ? root : `${root}-${i + 1}`;
    const [a, r] = await Promise.all([
      db.article.findFirst({ where: { slug: s, ...(excludeId ? { NOT: { id: excludeId } } : {}) }, select: { id: true } }),
      db.redirect.findUnique({ where: { fromPath: `/articles/${s}` }, select: { id: true } }),
    ]);
    if (!a && !r) return s;
  }
  return `${root}-${Date.now().toString(36)}`;
}
