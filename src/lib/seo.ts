import { getSettings } from "./settings";
import { siteUrl } from "./env";
import { DEFAULT_OG_IMAGE } from "@/shared/brand";

export type OgImage = { url: string; width: number; height: number; alt: string };

/**
 * Social sharing image used when a page has none of its own: the admin-chosen default (Settings → SEO)
 * or, if none is set, the supplied 1200×630 publication thumbnail.
 */
export async function defaultOgImage(): Promise<OgImage> {
  const s = await getSettings();
  return {
    url: s.seo.ogImageId ? siteUrl(`/media/${s.seo.ogImageId}`) : siteUrl(DEFAULT_OG_IMAGE),
    width: 1200,
    height: 630,
    alt: "Operation Unchunk — Less Chunk. More Life. Faith, Family, Health.",
  };
}

/** Page-specific image if given (public media id), otherwise the site default. */
export async function ogImageFor(mediaId: string | null | undefined, alt = ""): Promise<OgImage> {
  if (mediaId) return { url: siteUrl(`/media/${mediaId}`), width: 1200, height: 630, alt };
  return defaultOgImage();
}
