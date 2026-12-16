import { PUBLIC_ISSUE_WHERE } from "@/lib/newsletter/public";
import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/env";
import { PUBLIC_ARTICLE_WHERE } from "@/lib/public/content";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const statics = ["/", "/my-journey", "/my-why", "/progress", "/daily-logs", "/faith", "/what-i-eat", "/family", "/recipes", "/videos", "/newsletter", "/articles", "/milestones", "/contact", "/privacy", "/terms", "/health-disclaimer"];
  const [articles, issues] = await Promise.all([
    db.article.findMany({ where: PUBLIC_ARTICLE_WHERE(), select: { slug: true, updatedAt: true, canonicalUrl: true } }),
    db.newsletterIssue.findMany({ where: PUBLIC_ISSUE_WHERE, select: { issueNumber: true, updatedAt: true } }),
  ]);
  return [
    ...statics.map((p) => ({ url: siteUrl(p), changeFrequency: p === "/" || p === "/progress" || p === "/daily-logs" ? ("daily" as const) : ("weekly" as const) })),
    ...articles.filter((a) => !a.canonicalUrl).map((a) => ({ url: siteUrl(`/articles/${a.slug}`), lastModified: a.updatedAt })),
    ...issues.map((i) => ({ url: siteUrl(`/newsletter/issues/${i.issueNumber}`), lastModified: i.updatedAt })),
  ];
}
