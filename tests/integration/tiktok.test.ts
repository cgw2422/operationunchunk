// TikTok Display API integration against a local mock of the documented endpoints (no request
// reaches TikTok). Verifies OAuth token exchange + scope check, token refresh rotation, sync
// (create, dedupe, keep admin edits, copy covers, pagination), background sync and manual entry helpers.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import * as tt from "@/lib/integrations/tiktok";
import { recentVideos, videoPage, toPublicVideo } from "@/lib/public/videos";
import { playerFor, tiktokPlayerUrl } from "@/shared/video-player";
import { resetDb } from "./helpers";

const idAt = (secs: number, n = 1) => ((BigInt(secs) << BigInt(32)) + BigInt(n)).toString();
const T0 = 1765000000; // Dec 2025
type V = { id: string; title?: string; video_description?: string; create_time: number; cover_image_url?: string; share_url: string; duration: number };
const mock = { videos: [] as V[], requests: [] as { path: string; body: string; auth?: string }[], tokenN: 0, scope: "user.info.basic,video.list", refreshFails: false, base: "" };
let server: http.Server;
let png: Buffer;
let founderId: string;

function video(i: number, extra: Partial<V> = {}): V {
  const id = idAt(T0 + i * 86400, i);
  return { id, title: "", video_description: `Day ${i} of the mission #unchunk #fyp\nmore text`, create_time: T0 + i * 86400, cover_image_url: `${mock.base}/cover/${id}.png`, share_url: `https://www.tiktok.com/@operationunchunk/video/${id}?is_from_webapp=1&sender_device=pc`, duration: 30, ...extra };
}

beforeAll(async () => {
  png = await sharp({ create: { width: 90, height: 160, channels: 3, background: "#ff6a13" } }).png().toBuffer();
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const url = new URL(req.url!, "http://x");
      mock.requests.push({ path: url.pathname, body: raw, auth: req.headers.authorization });
      const json = (code: number, d: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(d)); };
      const ok = { code: "ok", message: "", log_id: "test" };
      if (url.pathname.startsWith("/cover/")) { res.writeHead(200, { "Content-Type": "image/png" }); return res.end(png); }
      if (url.pathname === "/v2/oauth/token/") {
        const p = new URLSearchParams(raw);
        if (p.get("client_key") !== "ck_test" || p.get("client_secret") !== "cs_test") return json(401, { error: "invalid_client", error_description: "Client key or secret is incorrect." });
        if (p.get("grant_type") === "refresh_token" && mock.refreshFails) return json(400, { error: "invalid_grant", error_description: "Refresh token is invalid or expired." });
        const n = ++mock.tokenN;
        return json(200, { access_token: `act.${n}`, refresh_token: `rft.${n}`, expires_in: 7200, refresh_expires_in: 15552000, open_id: "open-1", scope: mock.scope, token_type: "Bearer" });
      }
      if (!/^Bearer act\.\d+$/.test(req.headers.authorization ?? "")) return json(401, { error: { code: "access_token_invalid", message: "The access token is invalid or not found in the request.", log_id: "x" } });
      if (url.pathname === "/v2/user/info/") return json(200, { data: { user: { open_id: "open-1", display_name: "Operation Unchunk" } }, error: ok });
      if (url.pathname === "/v2/video/list/") {
        const b = JSON.parse(raw || "{}") as { max_count?: number; cursor?: number };
        const sorted = [...mock.videos].sort((a, z) => z.create_time - a.create_time);
        const start = b.cursor ? sorted.findIndex((v) => v.create_time * 1000 < b.cursor!) : 0;
        const page = start < 0 ? [] : sorted.slice(start, start + Math.min(20, b.max_count ?? 10));
        const last = page[page.length - 1];
        return json(200, { data: { videos: page, cursor: last ? last.create_time * 1000 : 0, has_more: start >= 0 && start + page.length < sorted.length }, error: ok });
      }
      if (url.pathname === "/v2/video/query/") {
        const ids = (JSON.parse(raw).filters?.video_ids ?? []) as string[];
        return json(200, { data: { videos: mock.videos.filter((v) => ids.includes(v.id)).map((v) => ({ id: v.id, cover_image_url: `${mock.base}/cover/${v.id}.png` })) }, error: ok });
      }
      json(404, { error: { code: "not_found", message: "no mock" } });
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  mock.base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  Object.assign(process.env, { TIKTOK_API_BASE: mock.base, TIKTOK_AUTH_BASE: mock.base, TIKTOK_CLIENT_KEY: "ck_test", TIKTOK_CLIENT_SECRET: "cs_test" });
  founderId = (await resetDb()).id;
});
afterAll(async () => {
  for (const k of ["TIKTOK_API_BASE", "TIKTOK_AUTH_BASE", "TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"]) delete process.env[k];
  server.close();
});
beforeEach(async () => {
  await db.video.deleteMany();
  await db.integrationSetting.deleteMany({ where: { provider: "tiktok" } });
  Object.assign(mock, { videos: [], requests: [], scope: "user.info.basic,video.list", refreshFails: false });
});

describe("TikTok helpers", () => {
  it("reads video IDs from every TikTok URL form and rejects others", () => {
    const id = idAt(T0);
    expect(tt.tiktokIdFromUrl(`https://www.tiktok.com/@operationunchunk/video/${id}?lang=en`)).toBe(id);
    expect(tt.tiktokIdFromUrl(`https://m.tiktok.com/v/${id}.html`)).toBe(id);
    expect(tt.tiktokIdFromUrl(`https://www.tiktok.com/player/v1/${id}`)).toBe(id);
    expect(tt.tiktokIdFromUrl(`https://www.tiktok.com/embed/v2/${id}`)).toBe(id);
    for (const bad of [`http://www.tiktok.com/@a/video/${id}`, `https://evil.com/@a/video/${id}`, `https://tiktok.com.evil.com/video/${id}`, "https://www.tiktok.com/@operationunchunk", "nope"]) expect(tt.tiktokIdFromUrl(bad)).toBeNull();
  });
  it("derives the post date from the ID and cleans share links", () => {
    expect(tt.dateFromTikTokId(idAt(T0))?.getTime()).toBe(T0 * 1000);
    expect(tt.dateFromTikTokId("123")).toBeNull();
    expect(tt.cleanShareUrl("https://www.tiktok.com/@a/video/1?is_from_webapp=1")).toBe("https://www.tiktok.com/@a/video/1");
    expect(tt.cleanShareUrl("https://evil.com/x")).toBeNull();
  });
  it("builds titles from the title, else the description without hashtags, else the date", () => {
    expect(tt.videoTitle({ title: "Real title", video_description: "x" })).toBe("Real title");
    expect(tt.videoTitle({ video_description: "Day 3 weigh-in #fyp #unchunk\nsecond line" })).toBe("Day 3 weigh-in");
    expect(tt.videoTitle({ video_description: "#fyp", create_time: T0 })).toMatch(/^TikTok video, December \d+, 2025$/);
  });
  it("uses TikTok's single-video player, loaded with autoplay only on request", () => {
    const id = idAt(T0);
    expect(playerFor({ platform: "TIKTOK", url: `https://www.tiktok.com/@a/video/${id}`, tiktokId: null })).toBe(tiktokPlayerUrl(id));
    expect(tiktokPlayerUrl(id)).toBe(`https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0&music_info=0&description=0`);
  });
});

describe("TikTok connection", () => {
  it("is not configured without app credentials and never pretends to be connected", async () => {
    const key = process.env.TIKTOK_CLIENT_KEY;
    delete process.env.TIKTOK_CLIENT_KEY;
    const s = await tt.tiktokState();
    expect(s.appConfigured).toBe(false);
    expect(s.connected).toBe(false);
    expect(() => tt.authorizeUrl("x")).toThrow(/TIKTOK_CLIENT_KEY/);
    await expect(tt.syncTikTokVideos({ userId: founderId })).rejects.toThrow(/isn't connected/);
    process.env.TIKTOK_CLIENT_KEY = key;
  });
  it("builds the documented authorize URL with the registered redirect URI", () => {
    const u = new URL(tt.authorizeUrl("state123"));
    expect(u.pathname).toBe("/v2/auth/authorize/");
    expect(Object.fromEntries(u.searchParams)).toEqual({ client_key: "ck_test", response_type: "code", scope: "user.info.basic,video.list", redirect_uri: "https://test.operationunchunk.local/api/tiktok/callback", state: "state123" });
  });
  it("exchanges the code, stores tokens encrypted, and records the display name", async () => {
    await tt.completeOAuth("code-1", founderId);
    const row = await db.integrationSetting.findUniqueOrThrow({ where: { provider: "tiktok" } });
    expect(row.secretEnc).not.toContain("act.");
    expect(JSON.parse(decryptSecret(row.secretEnc!))).toEqual({ access_token: `act.${mock.tokenN}`, refresh_token: `rft.${mock.tokenN}` });
    const s = await tt.tiktokState();
    expect(s.connected).toBe(true);
    expect(s.config.displayName).toBe("Operation Unchunk");
    expect(new URLSearchParams(mock.requests[0].body).get("redirect_uri")).toBe("https://test.operationunchunk.local/api/tiktok/callback");
  });
  it("refuses a connection without the video.list permission", async () => {
    mock.scope = "user.info.basic";
    await expect(tt.completeOAuth("code-2", founderId)).rejects.toThrow(/video\.list/);
    expect((await tt.tiktokState()).connected).toBe(false);
  });
  it("refreshes an expiring token and stores the rotated refresh token; asks to reconnect when refresh fails", async () => {
    await tt.completeOAuth("code-1", founderId);
    const n = mock.tokenN;
    const row = await db.integrationSetting.findUniqueOrThrow({ where: { provider: "tiktok" } });
    await db.integrationSetting.update({ where: { provider: "tiktok" }, data: { config: { ...(row.config as object), accessExpiresAt: new Date(Date.now() + 60_000).toISOString() } } });
    await tt.syncTikTokVideos({ userId: founderId });
    const after = await db.integrationSetting.findUniqueOrThrow({ where: { provider: "tiktok" } });
    expect(JSON.parse(decryptSecret(after.secretEnc!))).toEqual({ access_token: `act.${n + 1}`, refresh_token: `rft.${n + 1}` });
    const refresh = mock.requests.find((r) => r.path === "/v2/oauth/token/" && r.body.includes("grant_type=refresh_token"));
    expect(new URLSearchParams(refresh!.body).get("refresh_token")).toBe(`rft.${n}`);
    await db.integrationSetting.update({ where: { provider: "tiktok" }, data: { config: { ...(after.config as object), accessExpiresAt: new Date(0).toISOString() } } });
    mock.refreshFails = true;
    await expect(tt.syncTikTokVideos({ userId: founderId })).rejects.toThrow(/Connect TikTok again/);
    expect((await tt.tiktokState()).status).toBe("reconnect");
  });
});

describe("Sync TikTok Videos", () => {
  beforeEach(async () => { await tt.completeOAuth("code-1", founderId); });

  it("imports new videos with copied covers, clean links and dates, newest first", async () => {
    mock.videos = [video(1), video(2, { title: "Weigh-in day" }), video(3)];
    const r = await tt.syncTikTokVideos({ userId: founderId });
    expect(r.created).toBe(3);
    const rows = await db.video.findMany({ orderBy: { publishedAt: "desc" } });
    expect(rows.map((v) => v.title)).toEqual(["Day 3 of the mission", "Weigh-in day", "Day 1 of the mission"]);
    for (const v of rows) {
      expect(v.source).toBe("tiktok_api");
      expect(v.url).toBe(`https://www.tiktok.com/@operationunchunk/video/${v.tiktokId}`);
      expect(v.thumbnailId).toBeTruthy();
      const m = await db.mediaAsset.findUniqueOrThrow({ where: { id: v.thumbnailId! } });
      expect(m.visibility).toBe("PUBLIC");
    }
    const home = await recentVideos(3, { homepage: true });
    expect(home.map((v) => v.title)).toEqual(["Day 3 of the mission", "Weigh-in day", "Day 1 of the mission"]);
    expect(home[0].thumbSrc).toMatch(/^\/media\//);
    expect(home[0].player).toBe(tiktokPlayerUrl(rows[0].tiktokId!));
    const s = await tt.tiktokState();
    expect(s.config.lastSyncResult).toMatchObject({ ok: true, created: 3 });
  });

  it("never creates duplicates and keeps admin edits, hidden and featured choices", async () => {
    mock.videos = [video(1), video(2)];
    await tt.syncTikTokVideos({ userId: founderId });
    const v1 = await db.video.findUniqueOrThrow({ where: { tiktokId: mock.videos[0].id } });
    const v2 = await db.video.findUniqueOrThrow({ where: { tiktokId: mock.videos[1].id } });
    await db.video.update({ where: { id: v1.id }, data: { title: "My better title", titleEdited: true, featured: true } });
    await db.video.update({ where: { id: v2.id }, data: { isPublished: false } });
    mock.videos[0].title = "TikTok changed title";
    mock.videos[1].title = "Another change";
    const r = await tt.syncTikTokVideos({ userId: founderId });
    expect(r.created).toBe(0);
    expect(await db.video.count()).toBe(2);
    const a = await db.video.findUniqueOrThrow({ where: { id: v1.id } });
    const b = await db.video.findUniqueOrThrow({ where: { id: v2.id } });
    expect(a.title).toBe("My better title");
    expect(a.featured).toBe(true);
    expect(b.title).toBe("Another change");
    expect(b.isPublished).toBe(false);
    expect((await recentVideos(5)).map((v) => v.id)).toEqual([v1.id]);
  });

  it("links an already hand-added video instead of duplicating it", async () => {
    const v = video(4);
    await db.video.create({ data: { title: "Added by hand", platform: "TIKTOK", url: `https://www.tiktok.com/@operationunchunk/video/${v.id}`, tiktokId: v.id, source: "manual", titleEdited: true, isPublished: true } });
    mock.videos = [v];
    expect((await tt.syncTikTokVideos({ userId: founderId })).created).toBe(0);
    const rows = await db.video.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("Added by hand");
    expect(rows[0].thumbnailId).toBeTruthy();
  });

  it("pages through the whole library on the first sync, then stops at the first page with nothing new", async () => {
    mock.videos = Array.from({ length: 45 }, (_, i) => video(i + 1));
    expect((await tt.syncTikTokVideos({ userId: founderId })).created).toBe(45);
    mock.requests = [];
    mock.videos.push(video(60));
    const r = await tt.syncTikTokVideos({ userId: founderId });
    expect(r.created).toBe(1);
    expect(r.pages).toBe(1);
    expect(await db.video.count()).toBe(46);
  });

  it("re-fetches covers for videos missing a thumbnail via video/query", async () => {
    mock.videos = [video(1, { cover_image_url: undefined })];
    await tt.syncTikTokVideos({ userId: founderId });
    const row = await db.video.findFirstOrThrow();
    expect(row.thumbnailId).toBeTruthy();
    expect(mock.requests.some((r) => r.path === "/v2/video/query/")).toBe(true);
  });

  it("records a failed sync honestly", async () => {
    const row = await db.integrationSetting.findUniqueOrThrow({ where: { provider: "tiktok" } });
    await db.integrationSetting.update({ where: { provider: "tiktok" }, data: { secretEnc: (await import("@/lib/crypto")).encryptSecret(JSON.stringify({ access_token: "bad", refresh_token: "x" })) } });
    await expect(tt.syncTikTokVideos({ userId: founderId })).rejects.toThrow(/access token is invalid/);
    expect((await tt.tiktokState()).config.lastSyncResult).toMatchObject({ ok: false });
    void row;
  });

  it("background sync runs only when switched on and due", async () => {
    mock.videos = [video(1)];
    expect(await tt.autoSyncIfDue()).toBeNull();
    await tt.setAutoSync(true);
    expect(await tt.autoSyncIfDue()).toMatchObject({ created: 1 });
    expect(await tt.autoSyncIfDue()).toBeNull(); // synced just now
    expect(await tt.autoSyncIfDue(Date.now() + 7 * 3600_000)).toMatchObject({ created: 0 });
  });
});

describe("Public video data", () => {
  it("uses a TikTok cover link only while it is unexpired, otherwise the branded placeholder", () => {
    const base = { id: "v", title: "t", url: "https://www.tiktok.com/@a/video/1", platform: "TIKTOK", tiktokId: "1234567890", thumbnailId: null, publishedAt: new Date("2026-12-16T18:00:00Z"), featured: false };
    expect(toPublicVideo({ ...base, remoteThumbnailUrl: "https://p16.tiktokcdn.com/x.jpg", remoteThumbnailExpiresAt: new Date(Date.now() + 3600_000) }).remoteThumb).toBe("https://p16.tiktokcdn.com/x.jpg");
    const expired = toPublicVideo({ ...base, remoteThumbnailUrl: "https://p16.tiktokcdn.com/x.jpg", remoteThumbnailExpiresAt: new Date(Date.now() + 60_000) });
    expect(expired.remoteThumb).toBeNull();
    expect(expired.thumbSrc).toBeNull();
    expect(expired.date).toBe("Dec 16, 2026");
  });
  it("sorts the Videos page newest first and offers featured videos separately", async () => {
    await db.video.createMany({ data: [1, 3, 2].map((d) => ({ title: `v${d}`, platform: "TIKTOK" as const, url: `https://www.tiktok.com/@a/video/${idAt(T0 + d, d)}`, publishedAt: new Date((T0 + d * 86400) * 1000), featured: d === 1, isPublished: true })) });
    const p = await videoPage({ page: 1, per: 24 });
    expect(p.videos.map((v) => v.title)).toEqual(["v3", "v2", "v1"]);
    expect(p.featured.map((v) => v.title)).toEqual(["v1"]);
  });
});
