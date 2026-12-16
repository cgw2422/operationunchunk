"use server";
// Server actions for the simpler admin sections. Every action re-checks its permission server-side.
import { parseTikTokProfile } from "@/shared/video";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertPermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { slugify } from "@/lib/slug";
import { sanitizeRich } from "@/lib/sanitize";
import { deleteMedia, mediaUsage } from "@/lib/media";
import { saveSetting, getSettings, NAVIGABLE_ROUTES, PAGE_HEADER_ROUTES, PHOTO_SLOTS, GALLERY_SLOTS, DEFAULT_SETTINGS, type SiteSettings } from "@/lib/settings";
import { checkDraftSupport, saveBeehiivSettings, testBeehiiv } from "@/lib/integrations/beehiiv";
import { tiktokIdFromUrl, dateFromTikTokId } from "@/lib/integrations/tiktok";
import { refreshSubscriberStatuses, retryPendingSignups } from "@/lib/newsletter/signup";
import { createUserWithRoles } from "@/lib/founder";
import { passwordProblem } from "@/lib/auth/password";
import { detectPlatform } from "@/shared/video";
import { runDueJobs } from "@/lib/mission";

const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const opt = (fd: FormData, k: string, max = 500) => str(fd, k, max) || null;
function done(path: string, msg?: string): never {
  revalidatePath("/", "layout");
  redirect(`${path}${msg ? `${path.includes("?") ? "&" : "?"}msg=${encodeURIComponent(msg)}` : ""}`);
}

// ── Categories & tags ──
export async function saveCategoryAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  const id = opt(fd, "id");
  const name = str(fd, "name", 80);
  if (!name) done("/admin/categories", "⚠️ Name is required.");
  const slug = slugify(str(fd, "slug", 80) || name);
  const data = { name, slug, description: opt(fd, "description", 300), sortOrder: Number(fd.get("sortOrder")) || 0 };
  const clash = await db.category.findFirst({ where: { slug, ...(id ? { NOT: { id } } : {}) } });
  if (clash) done("/admin/categories", "⚠️ That slug is already used.");
  if (id) await db.category.update({ where: { id }, data });
  else await db.category.create({ data });
  await audit(u.id, id ? "category.updated" : "category.created", "Category", id ?? slug);
  done("/admin/categories", "Saved.");
}
export async function deleteCategoryAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  const id = str(fd, "id");
  await db.category.delete({ where: { id } });
  await audit(u.id, "category.deleted", "Category", id);
  done("/admin/categories", "Category deleted. Articles keep their other categories.");
}
export async function deleteTagAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  await db.tag.delete({ where: { id: str(fd, "id") } });
  await audit(u.id, "tag.deleted", "Tag", str(fd, "id"));
  done("/admin/categories", "Tag removed.");
}

// ── Pages ──
const sectionSchema = z.object({
  id: z.string().max(60),
  heading: z.string().max(200),
  body: z.string().max(50000).default(""),
  scriptureRef: z.string().max(100).optional(),
  scriptureText: z.string().max(3000).optional(),
  /** Personal commentary shown beneath the scripture. */
  commentary: z.string().max(50000).optional(),
  imageId: z.string().nullable().optional(),
  imageAlt: z.string().max(300).optional(),
  imageFocus: z.string().max(20).optional(),
  imageLayout: z.enum(["wide", "left", "right"]).optional(),
  /** Uses a named photo from Settings → Photos when the section has no photo of its own. */
  photoSlot: z.enum(PHOTO_SLOTS).optional(),
  /** Gallery sections show a gallery from Settings → Photos. */
  gallerySlot: z.enum(GALLERY_SLOTS).optional(),
  kind: z.enum(["text", "timeline", "newsletter", "gallery"]).optional(),
  /** Hidden sections stay in the editor but aren't shown on the site. */
  hidden: z.boolean().optional(),
  /** Writing ideas shown only in the editor. */
  prompt: z.string().max(1000).optional(),
});
export async function savePageAction(key: string, data: { title: string; subtitle: string; seoTitle: string; metaDescription: string; sections: unknown; needsLegalReview: boolean }) {
  const u = await assertPermission("settings.manage");
  const sections = z.array(sectionSchema).max(60).parse(data.sections).map((s) => ({
    ...s,
    body: sanitizeRich(s.body),
    ...(s.commentary !== undefined ? { commentary: sanitizeRich(s.commentary) } : {}),
    ...(s.imageFocus !== undefined ? { imageFocus: cleanFocus(s.imageFocus) } : {}),
  }));
  const imgs = sections.map((s) => s.imageId).filter((x): x is string => !!x);
  if (imgs.length && (await db.mediaAsset.count({ where: { id: { in: imgs }, visibility: "PUBLIC" } })) !== new Set(imgs).size) return { ok: false, error: "Page images must be public library images." };
  await db.page.update({ where: { key }, data: { title: data.title.slice(0, 120) || key, subtitle: data.subtitle.slice(0, 300) || null, seoTitle: data.seoTitle.slice(0, 200) || null, metaDescription: data.metaDescription.slice(0, 320) || null, sections, needsLegalReview: data.needsLegalReview } });
  await audit(u.id, "page.updated", "Page", key);
  revalidatePath("/", "layout");
  return { ok: true };
}

// ── Videos ──
const PLATFORMS = ["TIKTOK", "YOUTUBE", "INSTAGRAM", "FACEBOOK"] as const;
export async function saveVideoAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  const id = opt(fd, "id");
  const url = str(fd, "url", 500);
  let parsed: URL;
  try { parsed = new URL(url); } catch { done(`/admin/videos${id ? `/${id}` : "/new"}`, "⚠️ Enter a valid https URL."); }
  if (parsed.protocol !== "https:") done("/admin/videos", "⚠️ Video URLs must use https.");
  const platform = (PLATFORMS as readonly string[]).includes(str(fd, "platform")) ? str(fd, "platform") : detectPlatform(url) ?? "TIKTOK";
  const views = str(fd, "viewCount");
  const thumb = opt(fd, "thumbnailId");
  if (thumb && !(await db.mediaAsset.findFirst({ where: { id: thumb, visibility: "PUBLIC" } }))) done("/admin/videos", "⚠️ Thumbnail must be a public library image.");
  const data = {
    title: str(fd, "title", 200) || "Untitled video", description: opt(fd, "description", 2000), platform: platform as (typeof PLATFORMS)[number], url,
    thumbnailId: thumb, publishedAt: fd.get("publishedAt") ? new Date(String(fd.get("publishedAt"))) : null, category: opt(fd, "category", 80),
    tags: str(fd, "tags", 500).split(",").map((t) => t.trim()).filter(Boolean).slice(0, 20), featured: fd.get("featured") === "on", showOnHomepage: fd.get("showOnHomepage") === "on",
    isPublished: fd.get("isPublished") === "on", dayNumber: fd.get("dayNumber") ? Number(fd.get("dayNumber")) : null,
    // Views are only stored when the admin enters a figure they verified on the platform, with its date.
    viewCount: views ? Math.max(0, Math.round(Number(views))) : null, viewCountAsOf: views ? new Date() : null,
  };
  // TikTok posts are identified by their ID so the same video is never added twice.
  const tiktokId = platform === "TIKTOK" ? tiktokIdFromUrl(url) : null;
  if (tiktokId) {
    const dup = await db.video.findUnique({ where: { tiktokId }, select: { id: true } });
    if (dup && dup.id !== id) done(`/admin/videos/${dup.id}`, "⚠️ That TikTok video is already in your library. Here it is.");
  }
  const prev = id ? await db.video.findUnique({ where: { id } }) : null;
  const edits = {
    // Your title and thumbnail win over TikTok sync from now on.
    titleEdited: (prev?.titleEdited ?? false) || (!!prev && prev.title !== data.title),
    // Unchanged thumbnail keeps its flag; clearing it lets the next sync bring back TikTok's cover.
    customThumbnail: prev && thumb === prev.thumbnailId ? prev.customThumbnail : !!thumb,
    tiktokId: tiktokId ?? (platform === "TIKTOK" ? prev?.tiktokId ?? null : null),
    ...(!prev && !data.publishedAt && tiktokId ? { publishedAt: dateFromTikTokId(tiktokId) } : {}),
  };
  const v = id ? await db.video.update({ where: { id }, data: { ...data, ...edits, ...(prev?.source === "tiktok_api" ? { url: prev.url } : {}) } }) : await db.video.create({ data: { ...data, ...edits } });
  await audit(u.id, id ? "video.updated" : "video.created", "Video", v.id);
  done("/admin/videos", "Video saved.");
}
export async function deleteVideoAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  await db.video.delete({ where: { id: str(fd, "id") } });
  await audit(u.id, "video.deleted", "Video", str(fd, "id"));
  done("/admin/videos", "Video removed.");
}

// ── Public milestones ──
export async function updatePublicMilestoneAction(fd: FormData) {
  const u = await assertPermission("articles.publish");
  const id = str(fd, "id");
  const action = str(fd, "action");
  if (action === "revoke") await db.publicMilestone.update({ where: { id }, data: { revokedAt: new Date() } });
  else if (action === "restore") await db.publicMilestone.update({ where: { id }, data: { revokedAt: null } });
  else await db.publicMilestone.update({ where: { id }, data: { title: str(fd, "title", 200), description: opt(fd, "description", 1000) } });
  await audit(u.id, `public_milestone.${action || "updated"}`, "PublicMilestone", id);
  done("/admin/milestones", "Updated.");
}

// ── Media ──
export async function updateMediaAction(fd: FormData) {
  const u = await assertPermission("media.manage");
  const id = str(fd, "id");
  await db.mediaAsset.updateMany({ where: { id, visibility: "PUBLIC" }, data: { alt: opt(fd, "alt", 300), caption: opt(fd, "caption", 500), folder: opt(fd, "folder", 60), tags: str(fd, "tags").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 20) } });
  await audit(u.id, "media.updated", "MediaAsset", id);
  done(`/admin/media?selected=${id}`, "Saved.");
}
export async function deleteMediaAction(fd: FormData) {
  const u = await assertPermission("media.manage");
  const id = str(fd, "id");
  const m = await db.mediaAsset.findFirst({ where: { id, visibility: "PUBLIC" } });
  if (!m) done("/admin/media", "⚠️ Not found.");
  const usage = await mediaUsage(id);
  if (usage.total > 0 && fd.get("force") !== "1") done(`/admin/media?selected=${id}`, "⚠️ This image is in use. Confirm deletion below if you really want to remove it.");
  await deleteMedia(m);
  await audit(u.id, "media.deleted", "MediaAsset", id);
  done("/admin/media", "Image deleted.");
}

// ── Scripture library ──
export async function saveScriptureAction(fd: FormData) {
  const u = await assertPermission("articles.manage");
  const id = opt(fd, "id");
  const data = { reference: str(fd, "reference", 100), text: str(fd, "text", 3000), theme: opt(fd, "theme", 60), reflection: opt(fd, "reflection", 2000), active: fd.get("active") === "on", translation: "KJV" };
  if (!data.reference || !data.text) done("/admin/scripture", "⚠️ Reference and text are required.");
  if (id) await db.scripture.update({ where: { id }, data }); else await db.scripture.create({ data });
  await audit(u.id, "scripture.saved", "Scripture", id ?? data.reference);
  done("/admin/scripture", "Saved.");
}

// ── Site settings ──
export async function saveSettingsAction(group: string, value: unknown): Promise<{ ok: boolean; error?: string }> {
  const u = await assertPermission("settings.manage");
  if (!(group in DEFAULT_SETTINGS) || group === "newsletterProvider") return { ok: false, error: "Unknown settings group." };
  const key = group as keyof SiteSettings;
  if (key === "navigation") {
    const items = z.array(z.object({ href: z.string(), label: z.string().trim().min(1).max(40), visible: z.boolean() })).max(15).parse((value as { items: unknown }).items);
    const bad = items.find((i) => !NAVIGABLE_ROUTES.includes(i.href));
    if (bad) return { ok: false, error: `“${bad.href}” isn't a page on this site.` };
    await saveSetting("navigation", { items });
  } else if (key === "menu") {
    const link = z.object({ href: z.string(), label: z.string().trim().min(1).max(40) });
    const parsed = z.object({ items: z.array(link.extend({ children: z.array(link).max(10) })).min(1).max(8), joinLabel: z.string().trim().min(1).max(30) }).safeParse(value);
    if (!parsed.success) return { ok: false, error: "Every menu item needs a label (40 characters at most)." };
    const bad = parsed.data.items.flatMap((i) => [i, ...i.children]).find((i) => !NAVIGABLE_ROUTES.includes(i.href));
    if (bad) return { ok: false, error: `“${bad.href}” isn't a page on this site.` };
    await saveSetting("menu", parsed.data);
  } else {
    const current = (await getSettings())[key];
    // Only accept known keys with the same primitive types as the defaults.
    const merged = pickKnown(DEFAULT_SETTINGS[key], value, current) as Record<string, unknown>;
    if (key === "photos") {
      const raw = ((value as Record<string, unknown> | null)?.pageHeaders ?? {}) as Record<string, { imageId?: unknown; focus?: unknown }>;
      const headers: Record<string, { imageId: string | null; focus: string }> = {};
      for (const [path, v] of Object.entries(raw)) {
        if (!PAGE_HEADER_ROUTES.some(([r]) => r === path) || !v || typeof v !== "object") continue;
        headers[path] = { imageId: typeof v.imageId === "string" && v.imageId ? v.imageId : null, focus: cleanFocus(v.focus) };
      }
      merged.pageHeaders = headers;
      const photo = z.object({ imageId: z.string().min(1).max(40), alt: z.string().trim().max(300).default(""), caption: z.string().trim().max(200).optional(), focus: z.string().optional() });
      for (const g of ["familyGallery", "adventuresGallery"] as const) {
        const r = z.array(photo).max(24).safeParse((value as Record<string, unknown> | null)?.[g] ?? []);
        if (!r.success) return { ok: false, error: "A gallery photo is missing or invalid." };
        if (r.data.some((p) => !p.alt)) return { ok: false, error: "Every gallery photo needs a description (alt text)." };
        merged[g] = r.data.map((p) => ({ imageId: p.imageId, alt: p.alt, ...(p.caption ? { caption: p.caption } : {}), focus: cleanFocus(p.focus) }));
      }
    }
    for (const [k, v] of Object.entries(merged)) if (/Focus$/.test(k)) merged[k] = cleanFocus(v);
    for (const id of imageIdsIn(merged)) {
      if (!(await db.mediaAsset.findFirst({ where: { id, visibility: "PUBLIC" } }))) return { ok: false, error: "Images must be public library images." };
    }
    if (key === "videos") {
      const url = String(merged.tiktokProfileUrl ?? "").trim();
      if (url) {
        const prof = parseTikTokProfile(url);
        if (!prof) return { ok: false, error: "The TikTok profile URL must look like https://www.tiktok.com/@yourname" };
        merged.tiktokProfileUrl = prof.url;
      }
      for (const k of ["introTitle", "intro", "followLabel"]) merged[k] = String(merged[k] ?? "").slice(0, k === "intro" ? 2000 : 80);
    }
    if (key === "social") for (const v of Object.values(merged as Record<string, string>)) if (v && !/^https:\/\//.test(v)) return { ok: false, error: "Social links must start with https://" };
    await saveSetting(key, merged as never);
  }
  await audit(u.id, "settings.updated", "SiteSetting", key);
  revalidatePath("/", "layout");
  return { ok: true };
}
/** "x% y%" focal point, clamped to 0–100. Anything else falls back to the centre. */
function cleanFocus(v: unknown): string {
  const m = typeof v === "string" ? /^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/.exec(v.trim()) : null;
  if (!m) return "50% 50%";
  const c = (n: string) => Math.round(Math.min(100, Math.max(0, Number(n))));
  return `${c(m[1])}% ${c(m[2])}%`;
}
/** Every media id referenced by an image setting (keys ending in ImageId, MediaId or ArtworkId, or `imageId`). */
function imageIdsIn(o: unknown): string[] {
  if (!o || typeof o !== "object") return [];
  const out: string[] = [];
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (typeof v === "string" && v && /(ImageId|MediaId|ArtworkId|^imageId)$/.test(k)) out.push(v);
    else if (v && typeof v === "object") out.push(...imageIdsIn(v));
  }
  return out;
}
function pickKnown(def: unknown, val: unknown, cur: unknown): unknown {
  if (def === null || typeof def !== "object") {
    if (def === null) return typeof val === "string" || val === null ? val || null : cur;
    if (typeof def === "string") return typeof val === "string" ? val.slice(0, 2000) : cur;
    if (typeof def === "boolean") return typeof val === "boolean" ? val : cur;
    if (typeof def === "number") return typeof val === "number" && Number.isFinite(val) ? val : cur;
    return cur;
  }
  if (Array.isArray(def)) {
    if (!Array.isArray(val)) return cur;
    return val.slice(0, 20).map((v, i) => pickKnown(def[i] ?? def[0], v, (cur as unknown[])?.[i]));
  }
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(def as object)) out[k] = pickKnown((def as Record<string, unknown>)[k], (val as Record<string, unknown> | null)?.[k], (cur as Record<string, unknown>)?.[k]);
  return out;
}

// ── Feature flags ──
export async function toggleFlagAction(fd: FormData) {
  const u = await assertPermission("settings.manage");
  const key = str(fd, "key");
  const enabled = fd.get("enabled") === "1";
  if (key === "shop" && enabled) done("/admin/flags", "⚠️ The shop is not built and must stay off.");
  if (key === "premium_membership" && enabled) done("/admin/flags", "⚠️ Paid membership isn't implemented (no billing). It must stay off.");
  await db.featureFlag.update({ where: { key }, data: { enabled } });
  await audit(u.id, "flag.toggled", "FeatureFlag", key, { enabled });
  done("/admin/flags", `${key} is now ${enabled ? "on" : "off"}.`);
}

// ── Integrations ──
export async function saveBeehiivAction(fd: FormData) {
  const u = await assertPermission("integrations.manage");
  const publicationId = str(fd, "publicationId", 100);
  if (!/^pub_[\w-]+$/.test(publicationId)) done("/admin/integrations", "⚠️ Publication IDs look like pub_xxxxxxxx.");
  await saveBeehiivSettings({ apiKey: str(fd, "apiKey", 300) || undefined, publicationId, sendWelcomeEmail: fd.get("sendWelcomeEmail") === "on" });
  await audit(u.id, "integration.beehiiv_saved", "IntegrationSetting", "beehiiv");
  done("/admin/integrations", "Saved. Run “Test connection” to verify.");
}
export async function testBeehiivAction() {
  const u = await assertPermission("integrations.manage");
  const r = await testBeehiiv().then((x) => `Connected to “${x.name}” ✓${x.canReadPosts ? "" : " (posts couldn't be read with this key)"}`, (e: unknown) => `⚠️ ${e instanceof Error ? e.message : "Connection failed"}`);
  await audit(u.id, "integration.beehiiv_tested", "IntegrationSetting", "beehiiv", { ok: !r.startsWith("⚠️") });
  done("/admin/integrations", r);
}
/** Creates a clearly-labelled draft, confirms Beehiiv stored it as a draft, then deletes it. Never sends. */
export async function checkBeehiivDraftsAction() {
  const u = await assertPermission("integrations.manage");
  const r = await checkDraftSupport().then((x) => `Draft creation works on your Beehiiv plan ✓ ${x.cleanup}`, (e: unknown) => `⚠️ ${e instanceof Error ? e.message : "Draft check failed"}`);
  await audit(u.id, "integration.beehiiv_draft_check", "IntegrationSetting", "beehiiv", { ok: !r.startsWith("⚠️") });
  done("/admin/integrations", r);
}
export async function retrySignupsAction() {
  await assertPermission("newsletters.manage");
  const n = await retryPendingSignups().catch(() => 0);
  done("/admin/subscribers", `Synced ${n} signup(s).`);
}

export async function refreshSubscriberStatusesAction() {
  await assertPermission("newsletters.manage");
  const r = await refreshSubscriberStatuses(100).catch(() => null);
  done("/admin/subscribers", r ? `Checked ${r.checked} subscriber(s) in Beehiiv${r.inactive ? ` · ${r.inactive} unsubscribed` : ""}.` : "⚠️ Couldn't reach Beehiiv.");
}
export async function setWelcomeManagerAction(fd: FormData) {
  await assertPermission("integrations.manage");
  const v = str(fd, "welcomeManagedBy") === "none" ? "none" : "beehiiv";
  await saveSetting("newsletterProvider", { welcomeManagedBy: v });
  done("/admin/newsletters/welcome", "Saved.");
}

// ── Users & roles ──
export async function createUserAction(fd: FormData) {
  const u = await assertPermission("users.manage");
  const email = str(fd, "email", 200).toLowerCase();
  const name = str(fd, "name", 100);
  const password = String(fd.get("password") ?? "");
  const roles = fd.getAll("roles").map(String);
  if (!z.email().safeParse(email).success || !name) done("/admin/users", "⚠️ Name and a valid email are required.");
  const prob = passwordProblem(password);
  if (prob) done("/admin/users", `⚠️ ${prob}`);
  if (roles.includes("founder")) done("/admin/users", "⚠️ There can only be one founder.");
  if (fd.get("adult") !== "on") done("/admin/users", "⚠️ Accounts are for adults only. Confirm the person is 18 or older.");
  if (await db.user.findUnique({ where: { email } })) done("/admin/users", "⚠️ That email already has an account.");
  const created = await createUserWithRoles({ email, name, password, roles });
  await db.user.update({ where: { id: created.id }, data: { adultConfirmedAt: new Date() } });
  await audit(u.id, "user.created", "User", created.id, { roles });
  done("/admin/users", "User created. Share the temporary password securely and ask them to change it.");
}
export async function updateUserRolesAction(fd: FormData) {
  const u = await assertPermission("users.manage");
  const id = str(fd, "id");
  const target = await db.user.findUnique({ where: { id } });
  if (!target) done("/admin/users", "⚠️ Not found.");
  if (target.isFounder) done("/admin/users", "⚠️ The founder's roles can't be changed here.");
  const keys = fd.getAll("roles").map(String).filter((k) => k !== "founder");
  const roles = await db.role.findMany({ where: { key: { in: keys } } });
  await db.$transaction([db.userRole.deleteMany({ where: { userId: id } }), db.userRole.createMany({ data: roles.map((r) => ({ userId: id, roleId: r.id })) })]);
  const status = str(fd, "status");
  if (status === "ACTIVE" || status === "SUSPENDED") {
    await db.user.update({ where: { id }, data: { status } });
    if (status === "SUSPENDED") await db.session.deleteMany({ where: { userId: id } });
  }
  await audit(u.id, "user.roles_updated", "User", id, { roles: keys, status });
  done("/admin/users", "User updated.");
}

// ── Messages ──
export async function messageAction(fd: FormData) {
  const u = await assertPermission("settings.manage");
  const id = str(fd, "id");
  if (str(fd, "action") === "delete") await db.contactMessage.delete({ where: { id } });
  else await db.contactMessage.update({ where: { id }, data: { handledAt: str(fd, "action") === "unread" ? null : new Date() } });
  await audit(u.id, `message.${str(fd, "action")}`, "ContactMessage", id);
  done("/admin/messages");
}

// ── Jobs ──
export async function jobAction(fd: FormData) {
  const u = await assertPermission("articles.publish");
  const id = str(fd, "id");
  const action = str(fd, "action");
  if (action === "retry") await db.publishingJob.update({ where: { id }, data: { status: "PENDING", runAt: new Date(), lastError: null, attempts: 0 } });
  if (action === "cancel") await db.publishingJob.updateMany({ where: { id, status: { in: ["PENDING", "FAILED"] } }, data: { status: "CANCELLED" } });
  if (action === "run") await runDueJobs();
  await audit(u.id, `job.${action}`, "PublishingJob", id || undefined);
  done("/admin/jobs", action === "run" ? "Ran due jobs." : "Updated.");
}
