// One-time import of Cody's own photographs (the repo's Photos/ folder) into the media library.
//
// * Each file is re-encoded through the normal upload pipeline (orientation applied, capped at
//   2400 px, ALL metadata stripped — EXIF, GPS, XMP) and stored as a PUBLIC library image with
//   alt text, a folder and tags. The original file in Photos/ is left untouched.
// * Responsive WebP sizes are generated up front.
// * Photo slots in Settings are filled ONLY when they are empty, so nothing chosen in the admin is
//   ever replaced.
// * It runs once: a marker setting records the import, so a photo you later delete or replace in
//   the admin stays deleted or replaced on the next deploy.
import { promises as fs } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@/generated/prisma/client";
import { storeImage, pregenerateVariants, processImage } from "../media";
import { storage } from "../storage";
import { getSettings, saveSetting, type GalleryPhoto } from "../settings";
import type { MediaFolder } from "@/shared/media-url";

export const PHOTO_IMPORT_VERSION = 1;
const MARKER = "personalPhotoImport";


export interface PersonalPhoto {
  key: string;
  file: string;
  folder: MediaFolder;
  tags: string[];
  alt: string;
  caption?: string;
}

// Original filename → library entry. Alt text describes who is in the photo and the setting only.
export const PERSONAL_PHOTOS: PersonalPhoto[] = [
  { key: "homepage-hero", file: "homepagehero.jpg", folder: "homepage", tags: ["homepage", "father-son", "founder", "cody", "eli"], alt: "Cody and his son Eli standing together outdoors in front of an autumn arch decorated with pumpkins and mums" },
  { key: "why-family", file: "my-why.jpg", folder: "family", tags: ["family", "homepage", "my-why", "cody", "brittnee", "eli"], alt: "Cody, his wife Brittnee and their son Eli standing together on a wooded trail" },
  { key: "journey-church", file: "myjourney.jpg", folder: "faith", tags: ["faith", "father-son", "founder", "my-journey", "cody", "eli"], alt: "Cody and Eli standing together at church, with Eli looking up at his dad" },
  { key: "marriage", file: "my why - Marriage and Family.jpg", folder: "family", tags: ["family", "marriage", "my-why", "cody", "brittnee"], alt: "Cody and Brittnee standing together on a wooded trail" },
  { key: "growing-family", file: "wife-pregnant.jpg", folder: "family", tags: ["family", "growing-family", "cody", "brittnee"], alt: "Cody and Brittnee standing together in a field at night with fireworks behind them" },
  { key: "gallery-brick-wall", file: "family-gallary.jpg", folder: "family", tags: ["family", "gallery", "cody", "brittnee", "eli"], alt: "Cody, Brittnee and Eli dressed up together in front of a brick wall, Eli wearing bunny ears" },
  { key: "gallery-lights", file: "726447429_3186075435113896_6743967474415794027_n (1).jpg", folder: "family", tags: ["family", "gallery", "cody", "brittnee", "eli"], alt: "Cody, Brittnee and Eli smiling together in front of glowing light pillars" },
  { key: "adventure-paintball", file: "father-son adventures1.jpg", folder: "father-son", tags: ["father-son", "adventures", "paintball", "cody", "eli"], alt: "Cody and Eli holding paintball markers in front of a paintball field sign", caption: "Paintball day" },
  { key: "adventure-airplane", file: "father-son adventures2.jpg", folder: "father-son", tags: ["father-son", "adventures", "airplane", "cody", "eli"], alt: "Cody and Eli standing in front of a vintage airplane on an airfield", caption: "Up close with a vintage airplane" },
  { key: "humor", file: "sm-humorous.jpg", folder: "lifestyle", tags: ["humor", "behind-the-scenes", "social", "newsletter", "father-son", "cody", "eli"], alt: "Cody and Eli striking a mock-serious pose in front of an autumn arch" },
  { key: "car-family", file: "dailylogs-newsletter.jpg", folder: "newsletter", tags: ["newsletter", "daily-logs", "lifestyle", "family", "cody", "brittnee", "eli"], alt: "Cody, Brittnee and Eli smiling together in the car" },
];

type Ids = Record<string, string>;

export async function importPersonalPhotos(db: PrismaClient, opts: { dir?: string; log?: (m: string) => void } = {}): Promise<{ imported: number; skipped: string }> {
  const log = opts.log ?? (() => {});
  const dir0 = opts.dir ?? path.join(process.cwd(), "Photos");
  const restored = await restoreMissingFiles(db, dir0, log);
  if (restored) log(`  ✔ Restored ${restored} imported photo file(s) that were missing from storage`);
  const marker = await db.siteSetting.findUnique({ where: { key: MARKER } });
  if (marker && Number((marker.value as { version?: number })?.version ?? 0) >= PHOTO_IMPORT_VERSION) return { imported: 0, skipped: "already imported" };
  const owner = await db.user.findFirst({ where: { isFounder: true }, select: { id: true } });
  if (!owner) return { imported: 0, skipped: "no owner account yet" };
  const dir = dir0;
  try { await fs.access(dir); } catch { return { imported: 0, skipped: "Photos folder not found" }; }

  const ids: Ids = {};
  for (const p of PERSONAL_PHOTOS) {
    const existing = await db.mediaAsset.findFirst({ where: { tags: { has: `import:${p.key}` } }, select: { id: true } });
    if (existing) { ids[p.key] = existing.id; continue; }
    let buf: Buffer;
    try { buf = await fs.readFile(path.join(dir, p.file)); } catch { log(`  · ${p.file} not found, skipped`); continue; }
    const asset = await storeImage(buf, "image/jpeg", {
      ownerId: owner.id, visibility: "PUBLIC", kind: "photo", alt: p.alt, caption: p.caption ?? null, folder: p.folder,
      // `source:` keeps the mapping back to the original file name; `import:` makes the import idempotent.
      tags: [...p.tags, `import:${p.key}`, `source:${p.file.toLowerCase()}`],
    });
    await pregenerateVariants(asset);
    ids[p.key] = asset.id;
    log(`  ✔ ${p.file} → ${p.folder}/ (${asset.width}×${asset.height})`);
  }

  await fillEmptySlots(ids);
  await db.siteSetting.upsert({ where: { key: MARKER }, create: { key: MARKER, value: { version: PHOTO_IMPORT_VERSION, at: new Date().toISOString(), ids } }, update: { value: { version: PHOTO_IMPORT_VERSION, at: new Date().toISOString(), ids } } });
  return { imported: Object.keys(ids).length, skipped: "" };
}

/**
 * Puts back the stored file of any imported photo whose file has gone missing (for example when
 * storage is the container's own disk and a redeploy wiped it). The library entry, its id and every
 * page that uses it stay as they are; only the missing file is re-created from the original in
 * Photos/. Resized versions are regenerated on first request. Runs on every start and is cheap when
 * nothing is missing.
 */
export async function restoreMissingFiles(db: PrismaClient, dir: string, log: (m: string) => void = () => {}): Promise<number> {
  const assets = await db.mediaAsset.findMany({ where: { tags: { hasSome: PERSONAL_PHOTOS.map((p) => `import:${p.key}`) } }, select: { id: true, storageKey: true, tags: true } });
  let n = 0;
  for (const a of assets) {
    if (await storage().get(a.storageKey)) continue;
    const key = a.tags.find((t) => t.startsWith("import:"))!.slice("import:".length);
    const p = PERSONAL_PHOTOS.find((x) => x.key === key);
    if (!p) continue;
    let buf: Buffer;
    try { buf = await fs.readFile(path.join(dir, p.file)); } catch { log(`  · ${p.file} not found, can't restore`); continue; }
    const out = await processImage(buf, { format: "jpeg" });
    await storage().put(a.storageKey, out.buffer, out.mimeType);
    n++;
  }
  return n;
}

const alt = (key: string) => PERSONAL_PHOTOS.find((p) => p.key === key)!.alt;

/** Assign photos to Settings slots, only where nothing has been chosen yet. */
async function fillEmptySlots(ids: Ids) {
  const s = await getSettings();
  const home = { ...s.homepage };
  const set = <T extends Record<string, unknown>>(o: T, slot: string, key: string, focus: string) => {
    if (!ids[key] || o[`${slot}Id`]) return false;
    Object.assign(o, { [`${slot}Id`]: ids[key], [`${slot}Alt`]: alt(key), [`${slot}Focus`]: focus });
    return true;
  };
  let homeChanged = set(home, "heroImage", "homepage-hero", "56% 32%");
  homeChanged = set(home, "whyImage", "why-family", "50% 30%") || homeChanged;
  if (homeChanged) await saveSetting("homepage", home);

  const ph = { ...s.photos } as typeof s.photos & Record<string, unknown>;
  let changed = false;
  changed = set(ph, "journeyImage", "journey-church", "50% 35%") || changed;
  changed = set(ph, "familyImage", "why-family", "50% 30%") || changed;
  changed = set(ph, "marriageImage", "marriage", "52% 30%") || changed;
  changed = set(ph, "growingFamilyImage", "growing-family", "55% 35%") || changed;
  changed = set(ph, "humorImage", "humor", "48% 40%") || changed;
  changed = set(ph, "newsletterLifestyleImage", "car-family", "50% 40%") || changed;
  changed = set(ph, "dailyLogsImage", "car-family", "50% 40%") || changed;
  const gallery = (keys: string[]): GalleryPhoto[] => keys.filter((k) => ids[k]).map((k) => {
    const p = PERSONAL_PHOTOS.find((x) => x.key === k)!;
    return { imageId: ids[k], alt: p.alt, ...(p.caption ? { caption: p.caption } : {}), focus: "50% 45%" };
  });
  if (!ph.familyGallery?.length) { ph.familyGallery = gallery(["gallery-brick-wall", "gallery-lights"]); changed = true; }
  if (!ph.adventuresGallery?.length) { ph.adventuresGallery = gallery(["adventure-paintball", "adventure-airplane"]); changed = true; }
  if (changed) await saveSetting("photos", ph);
}
