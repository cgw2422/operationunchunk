import sharp, { type Sharp } from "sharp";
import { db } from "./db";
import { storage } from "./storage";
import { hmac, randomToken, safeEqual } from "./crypto";
import { siteUrl } from "./env";
import type { MediaAsset } from "@/generated/prisma/client";
import { MEDIA_WIDTHS, type MediaWidth } from "@/shared/media-url";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif", "image/avif"]);

export class MediaError extends Error {}

export interface ProcessedImage {
  buffer: Buffer;
  mimeType: string;
  width: number;
  height: number;
}

/**
 * Normalise an uploaded image: verifies it decodes as an image, applies EXIF orientation,
 * limits dimensions and re-encodes. Re-encoding with sharp drops ALL metadata (EXIF incl. GPS
 * location, XMP, IPTC) because withMetadata() is never called.
 */
export async function processImage(input: Buffer, opts: { maxDim?: number; format?: "jpeg" | "webp" | "png" } = {}): Promise<ProcessedImage> {
  const maxDim = opts.maxDim ?? 2400;
  let img: Sharp;
  try {
    img = sharp(input, { failOn: "error", limitInputPixels: 80_000_000 }).rotate();
    await img.metadata();
  } catch {
    throw new MediaError("That file doesn't look like a supported image.");
  }
  img = img.resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true });
  const fmt = opts.format ?? "jpeg";
  const out =
    fmt === "png" ? img.png({ compressionLevel: 9 }) : fmt === "webp" ? img.webp({ quality: 82 }) : img.jpeg({ quality: 84, mozjpeg: true });
  const { data, info } = await out.toBuffer({ resolveWithObject: true });
  return { buffer: data, mimeType: fmt === "png" ? "image/png" : fmt === "webp" ? "image/webp" : "image/jpeg", width: info.width, height: info.height };
}

export interface StoreOptions {
  ownerId: string;
  visibility: "PRIVATE" | "PUBLIC";
  kind: string;
  alt?: string | null;
  caption?: string | null;
  folder?: string | null;
  tags?: string[];
  sourceId?: string | null;
  format?: "jpeg" | "webp" | "png";
  skipProcessing?: boolean; // for already-generated PNGs (covers/graphics)
  mimeType?: string;
}

export async function storeImage(input: Buffer, declaredType: string | null, o: StoreOptions): Promise<MediaAsset> {
  if (input.length > MAX_UPLOAD_BYTES) throw new MediaError("Image is larger than 15 MB.");
  if (!o.skipProcessing && declaredType && !ALLOWED.has(declaredType)) throw new MediaError("Unsupported image type.");
  let p: ProcessedImage;
  if (o.skipProcessing) {
    const meta = await sharp(input).metadata();
    p = { buffer: input, mimeType: o.mimeType ?? "image/png", width: meta.width ?? 0, height: meta.height ?? 0 };
  } else {
    p = await processImage(input, { format: o.format ?? (declaredType === "image/png" ? "png" : "jpeg") });
  }
  const ext = p.mimeType.split("/")[1];
  const prefix = o.visibility === "PUBLIC" ? "public" : `private/${o.ownerId}`;
  const storageKey = `${prefix}/${new Date().toISOString().slice(0, 7)}/${randomToken(18)}.${ext}`;
  await storage().put(storageKey, p.buffer, p.mimeType);
  return db.mediaAsset.create({
    data: {
      ownerId: o.ownerId,
      visibility: o.visibility,
      kind: o.kind,
      storageKey,
      mimeType: p.mimeType,
      width: p.width,
      height: p.height,
      sizeBytes: p.buffer.length,
      alt: o.alt ?? null,
      caption: o.caption ?? null,
      folder: o.folder ?? null,
      tags: o.tags ?? [],
      sourceId: o.sourceId ?? null,
    },
  });
}

/** Create a revocable PUBLIC copy of a private asset owned by `ownerId`. Reuses an existing copy. */
export async function publishPrivateMedia(privateId: string, ownerId: string, alt?: string): Promise<MediaAsset> {
  const src = await db.mediaAsset.findFirst({ where: { id: privateId, ownerId, visibility: "PRIVATE" } });
  if (!src) throw new MediaError("Photo not found.");
  const existing = await db.mediaAsset.findFirst({ where: { sourceId: src.id, visibility: "PUBLIC" } });
  if (existing) return existing;
  const buf = await storage().get(src.storageKey);
  if (!buf) throw new MediaError("Photo file is missing from storage.");
  return storeImage(buf, src.mimeType, { ownerId, visibility: "PUBLIC", kind: `${src.kind}_public`, alt: alt ?? src.alt, sourceId: src.id, format: "jpeg" });
}

/** Revoke public visibility of a private asset (deletes the public copy). */
export async function revokePublicCopies(privateId: string, ownerId: string): Promise<number> {
  const copies = await db.mediaAsset.findMany({ where: { sourceId: privateId, ownerId, visibility: "PUBLIC" } });
  for (const c of copies) await deleteMedia(c);
  return copies.length;
}

// ── Responsive variants ──
/** Storage key of a resized WebP derived from a stored image. */
export function variantKey(storageKey: string, w: MediaWidth): string {
  return `variants/${storageKey.replace(/\.[a-z0-9]+$/i, "")}-w${w}.webp`;
}

/**
 * A resized WebP copy of a stored image (never wider than the original), generated on first
 * request and kept in storage. Re-encoding keeps metadata stripped.
 */
export async function mediaVariant(asset: Pick<MediaAsset, "storageKey">, w: MediaWidth): Promise<Buffer | null> {
  const key = variantKey(asset.storageKey, w);
  const cached = await storage().get(key);
  if (cached) return cached;
  const original = await storage().get(asset.storageKey);
  if (!original) return null;
  const buf = await sharp(original).resize({ width: w, withoutEnlargement: true }).webp({ quality: 72, effort: 4, smartSubsample: true }).toBuffer();
  await storage().put(key, buf, "image/webp").catch(() => {});
  return buf;
}

/** Generate every variant up front (used by imports so the first visitor doesn't wait). */
export async function pregenerateVariants(asset: Pick<MediaAsset, "storageKey">) {
  for (const w of MEDIA_WIDTHS) await mediaVariant(asset, w);
}

export async function deleteMedia(asset: MediaAsset) {
  for (const w of MEDIA_WIDTHS) await storage().delete(variantKey(asset.storageKey, w)).catch(() => {});
  await storage().delete(asset.storageKey).catch(() => {});
  await db.mediaAsset.delete({ where: { id: asset.id } }).catch(() => {});
}

// ── URLs ──
export function publicMediaUrl(id: string | null | undefined, absolute = false): string | null {
  if (!id) return null;
  return absolute ? siteUrl(`/media/${id}`) : `/media/${id}`;
}

const SIGNED_TTL_SECONDS = 60 * 15;

/** Short-lived signed URL for a PRIVATE asset. Serving also re-checks the viewer is the owner. */
export function signedPrivateUrl(id: string, ttlSeconds = SIGNED_TTL_SECONDS): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  // bucket expiry to 5-minute steps so URLs are cache-friendly within a page view
  const e = Math.ceil(exp / 300) * 300;
  const sig = hmac(process.env.MEDIA_SIGNING_SECRET || "", `${id}.${e}`);
  return `/api/media/private/${id}?e=${e}&s=${sig}`;
}

export function verifySignedPrivate(id: string, e: string | null, s: string | null): boolean {
  if (!e || !s) return false;
  const exp = Number(e);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  return safeEqual(hmac(process.env.MEDIA_SIGNING_SECRET || "", `${id}.${exp}`), s);
}

/** Is this public asset referenced by published content? (warn before delete) */
export async function mediaUsage(id: string) {
  const [articles, featured, videos, issues, days] = await Promise.all([
    db.article.count({ where: { OR: [{ featuredImageId: id }, { ogImageId: id }], status: "PUBLISHED" } }),
    db.$queryRaw<{ id: string; title: string; status: string }[]>`SELECT id, title, status::text FROM "Article" WHERE body::text LIKE ${"%" + id + "%"} LIMIT 20`,
    db.video.count({ where: { thumbnailId: id } }),
    db.newsletterIssue.count({ where: { coverImageId: id } }),
    db.publishedDay.count({ where: { photoIds: { has: id }, revokedAt: null } }),
  ]);
  return { publishedArticles: articles, referencedIn: featured, videos, issues, publishedDays: days, total: articles + featured.length + videos + issues + days };
}
