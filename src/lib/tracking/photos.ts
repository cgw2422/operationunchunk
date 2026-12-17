import { db } from "../db";
import { storeImage, deleteMedia, revokePublicCopies } from "../media";
import { dbDate, isLocalDate } from "@/shared/dates";
import { toGrams } from "@/shared/units";
import { getTrackerContext } from "./context";
import { ValidationError } from "./fields";

export async function addProgressPhoto(userId: string, file: File, meta: { date: string; pose: string; label?: string; weight?: string; notes?: string }) {
  const ctx = await getTrackerContext(userId);
  const date = isLocalDate(meta.date) ? meta.date : ctx.today;
  if (date > ctx.today) throw new ValidationError({ date: "Can't date photos in the future." });
  const pose = ["FRONT", "SIDE", "BACK", "CUSTOM"].includes(meta.pose) ? (meta.pose as "FRONT") : "FRONT";
  const media = await storeImage(Buffer.from(await file.arrayBuffer()), file.type, { ownerId: userId, visibility: "PRIVATE", kind: "progress_photo" });
  const w = meta.weight ? Number(meta.weight) : NaN;
  // No weight typed: link the actual weigh-in recorded that day (never one from another day).
  const recorded = Number.isFinite(w) && w > 0 ? null : await db.weightEntry.findFirst({ where: { userId, localDate: dbDate(date) }, orderBy: { occurredAt: "asc" }, select: { weightGrams: true } });
  return db.progressPhoto.create({
    data: { userId, mediaId: media.id, localDate: dbDate(date), pose, label: meta.label?.slice(0, 200) || null, weightGrams: Number.isFinite(w) && w > 0 ? toGrams(w, ctx.prefs.weightUnit) : recorded?.weightGrams ?? null, notes: meta.notes?.slice(0, 2000) || null },
  });
}

export async function deleteProgressPhoto(userId: string, id: string) {
  const p = await db.progressPhoto.findFirst({ where: { id, userId }, include: { media: true } });
  if (!p) return false;
  await revokePublicCopies(p.mediaId, userId);
  await deleteMedia(p.media);
  return true;
}

/** Generic private upload for food photos and moments. */
export async function uploadPrivateImage(userId: string, file: File, kind: "food_photo" | "moment" | "journal") {
  return storeImage(Buffer.from(await file.arrayBuffer()), file.type, { ownerId: userId, visibility: "PRIVATE", kind });
}
