// Public video data for the homepage and Videos page (published videos only, newest first).
import { db } from "../db";
import { mediaSrcSet, mediaUrl } from "@/shared/media-url";
import { playerFor, type PublicVideo } from "@/shared/video-player";

const NAMES: Record<string, string> = { TIKTOK: "TikTok", YOUTUBE: "YouTube", INSTAGRAM: "Instagram", FACEBOOK: "Facebook" };
export const NEWEST_FIRST = [{ publishedAt: { sort: "desc" as const, nulls: "last" as const } }, { createdAt: "desc" as const }];

type Row = { id: string; title: string; url: string; platform: string; tiktokId: string | null; thumbnailId: string | null; remoteThumbnailUrl: string | null; remoteThumbnailExpiresAt: Date | null; publishedAt: Date | null; featured: boolean };

export function toPublicVideo(v: Row, now = Date.now()): PublicVideo {
  const remoteOk = v.remoteThumbnailUrl && v.remoteThumbnailExpiresAt && v.remoteThumbnailExpiresAt.getTime() > now + 10 * 60_000;
  return {
    id: v.id,
    title: v.title,
    date: v.publishedAt ? v.publishedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" }) : null,
    dateIso: v.publishedAt?.toISOString() ?? null,
    url: v.url,
    platform: v.platform,
    platformName: NAMES[v.platform] ?? v.platform,
    thumbSrc: v.thumbnailId ? mediaUrl(v.thumbnailId, 640) : null,
    thumbSrcSet: v.thumbnailId ? mediaSrcSet(v.thumbnailId, 828) : null,
    remoteThumb: remoteOk ? v.remoteThumbnailUrl : null,
    player: playerFor(v),
    featured: v.featured,
  };
}

const SELECT = { id: true, title: true, url: true, platform: true, tiktokId: true, thumbnailId: true, remoteThumbnailUrl: true, remoteThumbnailExpiresAt: true, publishedAt: true, featured: true } as const;

/** Drops thumbnail ids whose media asset no longer exists or isn't public (the gallery then falls back cleanly). */
async function withLiveThumbs<T extends Row>(rows: T[]): Promise<T[]> {
  const ids = rows.map((r) => r.thumbnailId).filter((x): x is string => !!x);
  if (!ids.length) return rows;
  const ok = new Set((await db.mediaAsset.findMany({ where: { id: { in: ids }, visibility: "PUBLIC" }, select: { id: true } })).map((a) => a.id));
  return rows.map((r) => (r.thumbnailId && !ok.has(r.thumbnailId) ? { ...r, thumbnailId: null } : r));
}

export async function recentVideos(take: number, opts: { homepage?: boolean } = {}) {
  const rows = await db.video.findMany({ where: { isPublished: true, ...(opts.homepage ? { showOnHomepage: true } : {}) }, orderBy: NEWEST_FIRST, take, select: SELECT });
  return (await withLiveThumbs(rows)).map((r) => toPublicVideo(r));
}

export async function videoPage(opts: { page: number; per: number; platform?: string }) {
  const where = { isPublished: true, ...(opts.platform ? { platform: opts.platform as never } : {}) };
  const [rows, total, featured] = await Promise.all([
    db.video.findMany({ where, orderBy: NEWEST_FIRST, skip: (opts.page - 1) * opts.per, take: opts.per, select: SELECT }),
    db.video.count({ where }),
    opts.page === 1 ? db.video.findMany({ where: { ...where, featured: true }, orderBy: NEWEST_FIRST, take: 3, select: SELECT }) : Promise.resolve([]),
  ]);
  const [live, liveFeatured] = await Promise.all([withLiveThumbs(rows), withLiveThumbs(featured)]);
  return { videos: live.map((r) => toPublicVideo(r)), total, featured: liveFeatured.map((r) => toPublicVideo(r)) };
}

export async function videosByIds(ids: string[]) {
  const rows = await db.video.findMany({ where: { id: { in: ids }, isPublished: true }, orderBy: NEWEST_FIRST, select: SELECT });
  return (await withLiveThumbs(rows)).map((r) => toPublicVideo(r));
}
