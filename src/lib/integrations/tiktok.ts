// TikTok integration: Login Kit (OAuth) + Display API, as documented at developers.tiktok.com
// (checked 2026-12-16):
//   Authorize: https://www.tiktok.com/v2/auth/authorize/?client_key&response_type=code&scope&redirect_uri&state
//   Token:     POST https://open.tiktokapis.com/v2/oauth/token/ (x-www-form-urlencoded; grant_type
//              authorization_code | refresh_token). Access token ~2h, refresh token ~180 days and ROTATED
//              on every refresh (always store the returned one).
//   List:      POST https://open.tiktokapis.com/v2/video/list/?fields=…  { max_count ≤ 20, cursor }
//              newest first; { data: { videos, cursor, has_more }, error: { code: "ok" | …, message } }
//   Query:     POST https://open.tiktokapis.com/v2/video/query/?fields=…  { filters: { video_ids } }
//   cover_image_url has a TTL of 6 hours, so covers are copied into the media library.
// Requires TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET (a TikTok developer app with Login Kit and
// Display API, scopes user.info.basic + video.list). Nothing here works, or claims to, without them.
import { randomBytes } from "node:crypto";
import { storage } from "@/lib/storage";
import { db } from "../db";
import { decryptSecret, encryptSecret } from "../crypto";
import { siteUrl } from "../env";
import { storeImage } from "../media";
import { audit } from "../audit";

export const TIKTOK_SCOPES = "user.info.basic,video.list";
export const TIKTOK_STATE_COOKIE = "ou_tiktok_state";
const VIDEO_FIELDS = "id,title,video_description,create_time,cover_image_url,share_url,duration";

export class TikTokError extends Error {
  constructor(message: string, public code?: string, public status?: number) { super(message); }
}

export interface TikTokConfig {
  openId?: string | null;
  displayName?: string | null;
  scope?: string | null;
  accessExpiresAt?: string | null;
  refreshExpiresAt?: string | null;
  autoSync?: boolean;
  lastSyncAt?: string | null;
  lastSyncResult?: { ok: boolean; created: number; updated: number; message?: string } | null;
}
interface Tokens { access_token: string; refresh_token: string }

const apiBase = () => process.env.TIKTOK_API_BASE || "https://open.tiktokapis.com";
const authBase = () => process.env.TIKTOK_AUTH_BASE || "https://www.tiktok.com";
export const tiktokRedirectUri = () => siteUrl("/api/tiktok/callback");
export function tiktokAppConfigured() { return !!(process.env.TIKTOK_CLIENT_KEY?.trim() && process.env.TIKTOK_CLIENT_SECRET?.trim()); }

export async function tiktokState() {
  const row = await db.integrationSetting.findUnique({ where: { provider: "tiktok" } });
  const config = (row?.config ?? {}) as TikTokConfig;
  const connected = !!row?.secretEnc && row.status !== "disconnected";
  return { appConfigured: tiktokAppConfigured(), connected, status: row?.status ?? "not_connected", lastError: row?.lastError ?? null, config, redirectUri: tiktokRedirectUri() };
}

async function saveRow(data: { config?: Partial<TikTokConfig>; tokens?: Tokens | null; status?: string; lastError?: string | null }) {
  const row = await db.integrationSetting.findUnique({ where: { provider: "tiktok" } });
  const config = { ...((row?.config ?? {}) as object), ...(data.config ?? {}) };
  const secret = data.tokens === undefined ? undefined : data.tokens ? encryptSecret(JSON.stringify(data.tokens)) : null;
  await db.integrationSetting.upsert({
    where: { provider: "tiktok" },
    create: { provider: "tiktok", config: config as never, secretEnc: secret ?? null, status: data.status ?? "not_connected", lastError: data.lastError ?? null, lastCheckedAt: new Date() },
    update: { config: config as never, ...(secret !== undefined ? { secretEnc: secret } : {}), ...(data.status ? { status: data.status } : {}), ...(data.lastError !== undefined ? { lastError: data.lastError } : {}), lastCheckedAt: new Date() },
  });
}

// ── OAuth ──
export function newOAuthState() { return randomBytes(24).toString("base64url"); }

export function authorizeUrl(state: string) {
  const key = process.env.TIKTOK_CLIENT_KEY?.trim();
  if (!key) throw new TikTokError("TikTok isn't set up: add TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET in Railway.");
  const q = new URLSearchParams({ client_key: key, response_type: "code", scope: TIKTOK_SCOPES, redirect_uri: tiktokRedirectUri(), state });
  return `${authBase()}/v2/auth/authorize/?${q}`;
}

interface TokenResponse { access_token?: string; refresh_token?: string; expires_in?: number; refresh_expires_in?: number; open_id?: string; scope?: string; error?: string; error_description?: string }

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const body = new URLSearchParams({ client_key: process.env.TIKTOK_CLIENT_KEY?.trim() ?? "", client_secret: process.env.TIKTOK_CLIENT_SECRET?.trim() ?? "", ...params });
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/v2/oauth/token/`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" }, body, signal: AbortSignal.timeout(20000), cache: "no-store" });
  } catch (e) {
    throw new TikTokError(`Could not reach TikTok: ${(e as Error).message}`);
  }
  const j = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || j.error || !j.access_token) throw new TikTokError(`TikTok sign-in failed: ${j.error_description || j.error || `HTTP ${res.status}`}`, j.error, res.status);
  return j;
}

function expiry(seconds?: number) { return seconds ? new Date(Date.now() + seconds * 1000).toISOString() : null; }

export async function completeOAuth(code: string, userId: string) {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: tiktokRedirectUri() });
  const granted = (t.scope ?? "").split(",").map((s) => s.trim());
  if (!granted.includes("video.list")) throw new TikTokError("TikTok didn't grant permission to read your videos (video.list). Connect again and allow it.");
  await saveRow({ tokens: { access_token: t.access_token!, refresh_token: t.refresh_token ?? "" }, status: "connected", lastError: null, config: { openId: t.open_id ?? null, scope: t.scope ?? null, accessExpiresAt: expiry(t.expires_in), refreshExpiresAt: expiry(t.refresh_expires_in) } });
  // Display name is informational; failure here doesn't block the connection.
  try {
    const u = await api<{ user?: { display_name?: string } }>("GET", "/v2/user/info/?fields=open_id,display_name", t.access_token!);
    await saveRow({ config: { displayName: u.user?.display_name ?? null } });
  } catch { /* ignore */ }
  await audit(userId, "integration.tiktok_connected", "IntegrationSetting", "tiktok");
}

export async function disconnectTikTok(userId: string) {
  await saveRow({ tokens: null, status: "disconnected", lastError: null, config: { openId: null, displayName: null, accessExpiresAt: null, refreshExpiresAt: null } });
  await audit(userId, "integration.tiktok_disconnected", "IntegrationSetting", "tiktok");
}

export async function setAutoSync(on: boolean) { await saveRow({ config: { autoSync: on } }); }

/** A valid access token, refreshing (and storing the rotated refresh token) when it's about to expire. */
async function accessToken(): Promise<string> {
  const row = await db.integrationSetting.findUnique({ where: { provider: "tiktok" } });
  if (!row?.secretEnc || row.status === "disconnected") throw new TikTokError("TikTok isn't connected.");
  if (!tiktokAppConfigured()) throw new TikTokError("TikTok isn't set up: add TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET in Railway.");
  let tokens: Tokens;
  try { tokens = JSON.parse(decryptSecret(row.secretEnc)) as Tokens; } catch { throw new TikTokError("The stored TikTok connection can't be read. Connect TikTok again."); }
  const cfg = row.config as TikTokConfig;
  const expiresAt = cfg.accessExpiresAt ? new Date(cfg.accessExpiresAt).getTime() : 0;
  if (expiresAt - Date.now() > 5 * 60_000) return tokens.access_token;
  try {
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: tokens.refresh_token });
    await saveRow({ tokens: { access_token: t.access_token!, refresh_token: t.refresh_token ?? tokens.refresh_token }, status: "connected", lastError: null, config: { accessExpiresAt: expiry(t.expires_in), refreshExpiresAt: expiry(t.refresh_expires_in) } });
    return t.access_token!;
  } catch (e) {
    await saveRow({ status: "reconnect", lastError: (e as Error).message.slice(0, 300) });
    throw new TikTokError(`${(e as Error).message} Connect TikTok again.`);
  }
}

async function api<T>(method: "GET" | "POST", path: string, token: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiBase()}${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000), cache: "no-store" });
  } catch (e) {
    throw new TikTokError(`Could not reach TikTok: ${(e as Error).message}`);
  }
  const j = (await res.json().catch(() => ({}))) as { data?: T; error?: { code?: string; message?: string } };
  const code = j.error?.code ?? (res.ok ? "ok" : `http_${res.status}`);
  if (!res.ok || code !== "ok") throw new TikTokError(`TikTok: ${j.error?.message || code}`, code, res.status);
  return (j.data ?? {}) as T;
}

// ── Videos ──
export interface TikTokVideo { id: string; title?: string; video_description?: string; create_time?: number; cover_image_url?: string; share_url?: string; duration?: number }

/** Title for the website: TikTok's title, else the first line of the description, else a dated label. */
export function videoTitle(v: Pick<TikTokVideo, "title" | "video_description" | "create_time">) {
  const t = (v.title || "").trim();
  if (t) return t.slice(0, 150);
  const first = (v.video_description || "").split("\n")[0].replace(/\s*#\S+/g, "").trim();
  if (first) return first.length > 90 ? `${first.slice(0, 87).trimEnd()}…` : first;
  return v.create_time ? `TikTok video, ${new Date(v.create_time * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : "TikTok video";
}

/** Cover links must be https (a local http mock server is allowed only when TIKTOK_API_BASE points at one, for tests). */
function coverUrlOk(raw?: string | null): raw is string {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    if (u.protocol === "https:") return true;
    const base = process.env.TIKTOK_API_BASE;
    return !!base && u.protocol === "http:" && /^(127\.0\.0\.1|localhost)$/.test(u.hostname) && new URL(base).origin === u.origin;
  } catch { return false; }
}

/** Copies a cover into the public media library so it never expires. Returns the media ID, or null. */
async function copyCover(url: string, ownerId: string): Promise<string | null> {
  try {
    if (!coverUrlOk(url)) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(20000), cache: "no-store" });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\//.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const asset = await storeImage(buf, type.split(";")[0], { ownerId, visibility: "PUBLIC", kind: "video_thumbnail", alt: "", folder: "Videos", tags: ["tiktok"], format: "webp" });
    return asset.id;
  } catch {
    return null;
  }
}

async function ownerId() {
  const u = await db.user.findFirst({ where: { isFounder: true }, select: { id: true } });
  if (!u) throw new TikTokError("No founder account to own imported thumbnails.");
  return u.id;
}

/**
 * Sync TikTok Videos: pulls your public videos (newest first) and adds new ones. Existing videos keep
 * your edits (title, thumbnail, featured, hidden). Never creates duplicates (unique TikTok ID).
 */
export async function syncTikTokVideos(opts: { userId?: string; maxPages?: number } = {}) {
  const token = await accessToken();
  const owner = opts.userId ?? (await ownerId());
  const known = new Set((await db.video.findMany({ where: { tiktokId: { not: null } }, select: { tiktokId: true } })).map((v) => v.tiktokId!));
  const firstSync = known.size === 0;
  const maxPages = opts.maxPages ?? (firstSync ? 15 : 3);
  let created = 0, updated = 0, cursor: number | undefined, pages = 0;
  try {
    while (pages < maxPages) {
      const page = await api<{ videos?: TikTokVideo[]; cursor?: number; has_more?: boolean }>("POST", `/v2/video/list/?fields=${VIDEO_FIELDS}`, token, { max_count: 20, ...(cursor ? { cursor } : {}) });
      pages++;
      const vids = page.videos ?? [];
      let sawKnown = false;
      for (const v of vids) {
        if (!/^\d{5,25}$/.test(String(v.id ?? ""))) continue;
        if (known.has(v.id)) sawKnown = true;
        const r = await upsertFromApi(v, owner);
        if (r === "created") created++; else if (r === "updated") updated++;
      }
      // Newest first: once a page reaches videos we already have, the rest are older ones we have too.
      if (!page.has_more || !page.cursor || (!firstSync && sawKnown)) break;
      cursor = page.cursor;
    }
    await refreshMissingThumbnails(token, owner);
  } catch (e) {
    const msg = (e as Error).message;
    await saveRow({ lastError: msg.slice(0, 300), config: { lastSyncAt: new Date().toISOString(), lastSyncResult: { ok: false, created, updated, message: msg.slice(0, 200) } } });
    throw e;
  }
  await saveRow({ lastError: null, status: "connected", config: { lastSyncAt: new Date().toISOString(), lastSyncResult: { ok: true, created, updated } } });
  return { created, updated, pages };
}

async function upsertFromApi(v: TikTokVideo, owner: string): Promise<"created" | "updated" | "same"> {
  const existing = await db.video.findUnique({ where: { tiktokId: v.id } });
  const publishedAt = v.create_time ? new Date(v.create_time * 1000) : null;
  const url = cleanShareUrl(v.share_url) ?? existing?.url ?? `https://www.tiktok.com/video/${v.id}`;
  const remote = coverUrlOk(v.cover_image_url) ? v.cover_image_url : null;
  const remoteExp = remote ? new Date(Date.now() + 6 * 3600_000) : null;
  if (!existing) {
    const thumb = remote ? await copyCover(remote, owner) : null;
    try {
      await db.video.create({ data: { title: videoTitle(v), description: v.video_description?.slice(0, 2000) || null, platform: "TIKTOK", url, tiktokId: v.id, source: "tiktok_api", publishedAt, durationSec: v.duration ?? null, thumbnailId: thumb, remoteThumbnailUrl: remote, remoteThumbnailExpiresAt: remoteExp, syncedAt: new Date(), isPublished: true, showOnHomepage: true } });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") return "same"; // added concurrently
      throw e;
    }
    return "created";
  }
  const needsThumb = !existing.customThumbnail && !existing.thumbnailId && remote;
  const thumb = needsThumb ? await copyCover(remote!, owner) : null;
  await db.video.update({
    where: { id: existing.id },
    data: {
      ...(existing.titleEdited ? {} : { title: videoTitle(v) }),
      description: v.video_description?.slice(0, 2000) || existing.description,
      publishedAt: publishedAt ?? existing.publishedAt,
      url,
      durationSec: v.duration ?? existing.durationSec,
      remoteThumbnailUrl: remote ?? existing.remoteThumbnailUrl,
      remoteThumbnailExpiresAt: remote ? remoteExp : existing.remoteThumbnailExpiresAt,
      ...(thumb ? { thumbnailId: thumb } : {}),
      syncedAt: new Date(),
    },
  });
  return "updated";
}

/** Videos without a stored thumbnail get a fresh cover from /v2/video/query/ (covers expire after 6h). */
async function refreshMissingThumbnails(token: string, owner: string) {
  await clearBrokenThumbnails();
  const need = await db.video.findMany({ where: { tiktokId: { not: null }, thumbnailId: null, customThumbnail: false }, select: { id: true, tiktokId: true, title: true }, take: 20 });
  if (!need.length) return;
  const r = await api<{ videos?: TikTokVideo[] }>("POST", "/v2/video/query/?fields=id,cover_image_url", token, { filters: { video_ids: need.map((n) => n.tiktokId) } });
  for (const v of r.videos ?? []) {
    const row = need.find((n) => n.tiktokId === v.id);
    if (!row || !coverUrlOk(v.cover_image_url)) continue;
    const thumb = await copyCover(v.cover_image_url, owner);
    await db.video.update({ where: { id: row.id }, data: { remoteThumbnailUrl: v.cover_image_url, remoteThumbnailExpiresAt: new Date(Date.now() + 6 * 3600_000), ...(thumb ? { thumbnailId: thumb } : {}) } });
  }
}

/**
 * A synced video whose stored thumbnail is gone (deleted, made private, or its file missing from storage) is reset,
 * so the next sync downloads a fresh cover instead of the site showing a broken image.
 */
export async function clearBrokenThumbnails() {
  const rows = await db.video.findMany({ where: { tiktokId: { not: null }, thumbnailId: { not: null }, customThumbnail: false }, select: { id: true, thumbnailId: true }, take: 60 });
  if (!rows.length) return 0;
  const assets = await db.mediaAsset.findMany({ where: { id: { in: rows.map((r) => r.thumbnailId!) } }, select: { id: true, visibility: true, storageKey: true } });
  const broken: string[] = [];
  for (const r of rows) {
    const a = assets.find((x) => x.id === r.thumbnailId);
    if (!a || a.visibility !== "PUBLIC" || !(await storage().get(a.storageKey))) broken.push(r.id);
  }
  if (broken.length) await db.video.updateMany({ where: { id: { in: broken } }, data: { thumbnailId: null } });
  return broken.length;
}

/** Share links carry TikTok tracking parameters; keep the plain video URL. */
export function cleanShareUrl(u?: string | null) {
  if (!u) return null;
  try {
    const url = new URL(u);
    if (url.protocol !== "https:" || !/(^|\.)tiktok\.com$/.test(url.hostname)) return null;
    return `${url.origin}${url.pathname}`;
  } catch { return null; }
}

// ── Manual entry fallback ──
/** TikTok post ID from a video URL (www.tiktok.com/@name/video/123…, m.tiktok.com/v/123…, /player/v1/123…). */
export function tiktokIdFromUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || !/(^|\.)tiktok\.com$/.test(u.hostname)) return null;
    const m = /\/(?:video|v|player\/v1|embed\/v2|embed)\/(\d{8,25})/.exec(u.pathname);
    return m ? m[1] : null;
  } catch { return null; }
}

/** Short share links (vm./vt.tiktok.com) are resolved by following TikTok's redirect, server-side. */
export async function resolveTikTokUrl(raw: string): Promise<{ id: string; url: string } | null> {
  const direct = tiktokIdFromUrl(raw);
  if (direct) return { id: direct, url: cleanShareUrl(raw) ?? raw.trim() };
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:" || !/^(vm|vt)\.tiktok\.com$/.test(u.hostname)) return null;
  try {
    const res = await fetch(u, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(10000) });
    const loc = res.headers.get("location");
    const id = loc ? tiktokIdFromUrl(loc) : null;
    return id && loc ? { id, url: cleanShareUrl(loc) ?? loc } : null;
  } catch { return null; }
}

/** TikTok post IDs start with the post time (upper 32 bits = Unix seconds). Used when no date is entered. */
export function dateFromTikTokId(id: string): Date | null {
  try {
    const secs = Number(BigInt(id) >> BigInt(32));
    const d = new Date(secs * 1000);
    return secs > 1_400_000_000 && d.getTime() < Date.now() + 86400_000 ? d : null;
  } catch { return null; }
}

/** Confirms a video exists with TikTok's public oEmbed endpoint (which returns no title or thumbnail). */
export async function tiktokVideoExists(url: string): Promise<boolean | null> {
  try {
    const res = await fetch(`${authBase()}/oembed?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(10000), cache: "no-store" });
    if (res.status === 404 || res.status === 400) return false;
    if (!res.ok) return null;
    const j = (await res.json()) as { embed_product_id?: string };
    return !!j.embed_product_id;
  } catch { return null; }
}


/** Background sync from the scheduled job: only when connected, switched on, and not synced in 6 hours. */
export async function autoSyncIfDue(now = Date.now()) {
  const s = await tiktokState();
  if (!s.appConfigured || !s.connected || s.status !== "connected" || !s.config.autoSync) return null;
  const last = s.config.lastSyncAt ? new Date(s.config.lastSyncAt).getTime() : 0;
  if (now - last < 6 * 3600_000) return null;
  return syncTikTokVideos().catch((e: unknown) => ({ error: (e as Error).message }));
}
