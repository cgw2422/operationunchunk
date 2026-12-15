import { cache } from "react";
import type { Metadata } from "next";
import { db } from "../db";
import type { PageSection } from "@/components/site/PageParts";

export const getPage = cache(async (key: string) => {
  const p = await db.page.findUnique({ where: { key } });
  if (!p) return null;
  return { ...p, sections: (Array.isArray(p.sections) ? p.sections : []) as unknown as PageSection[] };
});

export async function pageMetadata(key: string, fallbackTitle: string): Promise<Metadata> {
  const p = await getPage(key);
  return { title: p?.seoTitle || p?.title || fallbackTitle, description: p?.metaDescription || describe(p) , alternates: { canonical: `/${key}` } };
}

/** Fallback meta description: the page's subtitle and first paragraph, as plain text, trimmed to ~160 chars. */
function describe(p: Awaited<ReturnType<typeof getPage>>): string | undefined {
  if (!p) return undefined;
  const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const first = p.sections.map((s) => plain(String(s.body ?? ""))).find(Boolean) ?? "";
  const text = [p.subtitle, first].filter(Boolean).join(". ").replace(/\.\./g, ".");
  if (!text) return undefined;
  return text.length <= 160 ? text : text.slice(0, 157).replace(/\s+\S*$/, "") + "…";
}
