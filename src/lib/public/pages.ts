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
  return { title: p?.seoTitle || p?.title || fallbackTitle, description: p?.metaDescription || undefined, alternates: { canonical: `/${key}` } };
}
