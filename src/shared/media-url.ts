// Responsive URLs for PUBLIC media. Safe to import from client and server components.

/** Widths the /media/[id]?w= endpoint will generate (WebP). Anything else is refused. */
export const MEDIA_WIDTHS = [320, 480, 640, 828, 1080, 1440, 1920] as const;
export type MediaWidth = (typeof MEDIA_WIDTHS)[number];

export function isMediaWidth(n: number): n is MediaWidth {
  return (MEDIA_WIDTHS as readonly number[]).includes(n);
}

export function mediaUrl(id: string, w?: MediaWidth): string {
  return w ? `/media/${id}?w=${w}` : `/media/${id}`;
}

/** srcset for a public image. `max` drops widths the layout never needs. */
export function mediaSrcSet(id: string, max: number = 1920): string {
  return MEDIA_WIDTHS.filter((w) => w <= max).map((w) => `${mediaUrl(id, w)} ${w}w`).join(", ");
}

/** Media library folders for public photos. "progress" is reserved for progress photos you choose to publish. */
export const MEDIA_FOLDERS = [
  ["founder", "Founder (you)"],
  ["family", "Family"],
  ["father-son", "Father & son"],
  ["homepage", "Homepage"],
  ["faith", "Faith"],
  ["lifestyle", "Lifestyle"],
  ["newsletter", "Newsletter"],
  ["progress", "Progress"],
] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number][0];
