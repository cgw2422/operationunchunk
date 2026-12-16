"use server";
// Video management: TikTok connection + sync, manual TikTok URL entry, quick toggles.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { assertPermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { authorizeUrl, dateFromTikTokId, disconnectTikTok, newOAuthState, resolveTikTokUrl, setAutoSync, syncTikTokVideos, tiktokAppConfigured, tiktokVideoExists, TIKTOK_STATE_COOKIE } from "@/lib/integrations/tiktok";

function done(msg: string, path = "/admin/videos"): never {
  revalidatePath("/", "layout");
  redirect(`${path}?msg=${encodeURIComponent(msg)}`);
}

export async function connectTikTokAction() {
  await assertPermission("integrations.manage");
  if (!tiktokAppConfigured()) done("⚠️ Add TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET in Railway first (see the setup steps below).");
  const state = newOAuthState();
  (await cookies()).set(TIKTOK_STATE_COOKIE, state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/tiktok", maxAge: 600 });
  redirect(authorizeUrl(state));
}

export async function disconnectTikTokAction() {
  const u = await assertPermission("integrations.manage");
  await disconnectTikTok(u.id);
  done("TikTok disconnected. Your imported videos stay on the site.");
}

export async function syncTikTokAction() {
  const u = await assertPermission("articles.manage");
  let msg: string;
  try {
    const r = await syncTikTokVideos({ userId: u.id });
    await audit(u.id, "video.tiktok_sync", "Video", "tiktok", r);
    msg = r.created ? `Synced: ${r.created} new video${r.created === 1 ? "" : "s"} added${r.updated ? `, ${r.updated} updated` : ""}.` : `Synced: no new videos${r.updated ? ` (${r.updated} updated)` : ""}.`;
  } catch (e) {
    msg = `⚠️ ${(e as Error).message}`;
  }
  done(msg);
}

export async function autoSyncAction(fd: FormData) {
  await assertPermission("integrations.manage");
  const on = fd.get("on") === "1";
  await setAutoSync(on);
  done(on ? "Automatic sync is on. New videos are checked for every few hours." : "Automatic sync is off.");
}

/** Manual fallback: add one TikTok video from its URL (title required; TikTok's oEmbed gives none). */
export async function addTikTokUrlAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  const raw = String(fd.get("url") ?? "").trim().slice(0, 500);
  const title = String(fd.get("title") ?? "").trim().slice(0, 200);
  const thumb = String(fd.get("thumbnailId") ?? "").trim() || null;
  const date = String(fd.get("publishedAt") ?? "").trim();
  if (!title) done("⚠️ Add a title. TikTok doesn't share titles for links added by hand.");
  const r = await resolveTikTokUrl(raw);
  if (!r) done("⚠️ That doesn't look like a TikTok video link. Use the link from Share → Copy link, e.g. https://www.tiktok.com/@operationunchunk/video/123…");
  const dup = await db.video.findUnique({ where: { tiktokId: r.id }, select: { id: true } });
  if (dup) done("⚠️ That TikTok video is already in your library. Here it is.", `/admin/videos/${dup.id}`);
  if ((await tiktokVideoExists(r.url)) === false) done("⚠️ TikTok says that video doesn't exist or isn't public.");
  if (thumb && !(await db.mediaAsset.findFirst({ where: { id: thumb, visibility: "PUBLIC" } }))) done("⚠️ Thumbnail must be a public library image.");
  const publishedAt = date ? new Date(`${date}T12:00:00Z`) : dateFromTikTokId(r.id);
  let v;
  try {
    v = await db.video.create({ data: { title, platform: "TIKTOK", url: r.url, tiktokId: r.id, source: "manual", thumbnailId: thumb, customThumbnail: !!thumb, titleEdited: true, publishedAt, isPublished: true, showOnHomepage: true } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") done("⚠️ That TikTok video is already in your library.");
    throw e;
  }
  await audit(u.id, "video.created", "Video", v.id, { source: "manual_url" });
  done(`Added “${title}”.`);
}

const TOGGLES = ["featured", "isPublished", "showOnHomepage"] as const;
export async function toggleVideoAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  const id = String(fd.get("id"));
  const field = String(fd.get("field")) as (typeof TOGGLES)[number];
  if (!TOGGLES.includes(field)) done("⚠️ Unknown setting.");
  const value = fd.get("value") === "1";
  await db.video.update({ where: { id }, data: { [field]: value } });
  await audit(u.id, "video.updated", "Video", id, { [field]: value });
  const label = field === "isPublished" ? (value ? "Shown on the website." : "Hidden from the website.") : field === "featured" ? (value ? "Featured." : "No longer featured.") : value ? "Shown on the homepage." : "Removed from the homepage.";
  done(label);
}
