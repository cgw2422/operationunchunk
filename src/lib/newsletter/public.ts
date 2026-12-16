// The public newsletter archive on OperationUnchunk.com: issues published to the website.
// Independent of Beehiiv (drafts there and ads added there never appear here).
import type { NewsletterBlock } from "@/shared/newsletter";

export const PUBLIC_ISSUE_WHERE = {
  webPublishedAt: { not: null },
  status: { in: ["APPROVED", "SCHEDULED", "SENT"] as ("APPROVED" | "SCHEDULED" | "SENT")[] },
  isDevSeed: false,
};

/** Articles featured in a published issue (from its frozen snapshot), linking to OperationUnchunk.com. */
export function featuredArticles(snapshot: unknown): { title: string; url: string }[] {
  const blocks = ((snapshot as { blocks?: NewsletterBlock[] } | null)?.blocks ?? []) as NewsletterBlock[];
  const seen = new Set<string>();
  const out: { title: string; url: string }[] = [];
  for (const b of blocks) {
    if (b.style?.hidden) continue;
    const arts = ((b.data as { articles?: { title: string; url: string; published?: boolean }[] } | null)?.articles ?? []);
    for (const a of arts) {
      let path: string;
      try { const u = new URL(a.url); path = u.pathname; } catch { continue; }
      if (!path.startsWith("/articles/") || seen.has(path)) continue;
      seen.add(path);
      out.push({ title: a.title, url: path });
    }
  }
  return out;
}
