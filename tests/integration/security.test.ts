// Security audit tests at the data layer: one user can never read, change or delete another user's
// private records by supplying their record ids; public queries only return approved content.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { db } from "@/lib/db";
import { createUserWithRoles } from "@/lib/founder";
import { deleteEntry, getEntry, listEntries, saveEntry } from "@/lib/tracking/entries";
import { archiveHabit, saveHabit, toggleHabit } from "@/lib/tracking/habits";
import { deleteFoodEntry, saveFoodEntry } from "@/lib/tracking/nutrition";
import { deleteProgressPhoto } from "@/lib/tracking/photos";
import { exportUserData } from "@/lib/account";
import { loadUser, can, canAccessAdmin } from "@/lib/auth/core";
import { signedPrivateUrl, verifySignedPrivate } from "@/lib/media";
import { PUBLIC_ARTICLE_WHERE } from "@/lib/public/content";
import { todayIn, addDays } from "@/shared/dates";
import { resetDb } from "./helpers";
import type { EntryKind } from "@/shared/tracking";

let founderId: string;
let memberId: string;
let adminId: string;
// The app's "today" is in the account time zone (default America/Chicago), not UTC.
const today = todayIn("America/Chicago");
const yesterday = addDays(today, -1);

const SAMPLES: [EntryKind, Record<string, string>][] = [
  ["weight", { weight: "250", date: yesterday, time: "07:00" }],
  ["water", { amount: "16", date: yesterday, time: "08:00" }],
  ["prayer", { content: "Private prayer text", date: yesterday }],
  ["journal", { content: "Private journal text", date: yesterday }],
];

beforeAll(async () => {
  founderId = (await resetDb()).id;
  memberId = (await createUserWithRoles({ email: "member@example.test", name: "Other Member", password: "member-password-1234", roles: ["member"] })).id;
  adminId = (await createUserWithRoles({ email: "admin@example.test", name: "Site Admin", password: "admin-password-12345", roles: ["admin"] })).id;
});
afterAll(async () => { await db.$disconnect(); });

describe("tracking records are owner-only (IDOR)", () => {
  it.each(SAMPLES)("%s: another user can't read, list, edit or delete it", async (kind, raw) => {
    const id = await saveEntry(founderId, kind, raw);
    expect(await getEntry(memberId, kind, id)).toBeNull();
    expect((await listEntries(memberId, kind)).map((r) => r.id)).not.toContain(id);
    await expect(saveEntry(memberId, kind, raw, id)).rejects.toThrow();
    expect(await deleteEntry(memberId, kind, id)).toBe(false);
    expect(await getEntry(founderId, kind, id)).not.toBeNull();
  });

  it("habits can't be toggled, renamed or archived by another user", async () => {
    const id = await saveHabit(founderId, { name: "Private habit", frequency: "DAILY" });
    await expect(toggleHabit(memberId, id, today)).rejects.toThrow(/not found/i);
    await expect(saveHabit(memberId, { name: "Hijacked", frequency: "DAILY" }, id)).rejects.toThrow(/not found/i);
    await archiveHabit(memberId, id);
    const h = await db.habit.findUniqueOrThrow({ where: { id } });
    expect(h.name).toBe("Private habit");
    expect(h.archivedAt).toBeNull();
  });

  it("food entries can't be edited or deleted by another user", async () => {
    const id = await saveFoodEntry(founderId, { date: yesterday, mealCategory: "BREAKFAST", name: "Oatmeal", calories: "300" });
    await expect(saveFoodEntry(memberId, { date: yesterday, mealCategory: "BREAKFAST", name: "Changed", calories: "1" }, id)).rejects.toThrow();
    expect(await deleteFoodEntry(memberId, id)).toBe(false);
    expect((await db.foodEntry.findUniqueOrThrow({ where: { id } })).name).toBe("Oatmeal");
  });

  it("progress photos can't be deleted by another user", async () => {
    const media = await db.mediaAsset.create({ data: { ownerId: founderId, visibility: "PRIVATE", kind: "progress_photo", storageKey: "test/private.jpg", mimeType: "image/jpeg", sizeBytes: 10 } });
    const photo = await db.progressPhoto.create({ data: { userId: founderId, mediaId: media.id, localDate: new Date(`${yesterday}T00:00:00Z`), pose: "FRONT" } as never });
    expect(await deleteProgressPhoto(memberId, photo.id)).toBe(false);
    expect(await db.progressPhoto.count({ where: { id: photo.id } })).toBe(1);
  });

  it("account export contains only the requesting user's data", async () => {
    const data = (await exportUserData(memberId)) as Record<string, unknown>;
    const text = JSON.stringify(data);
    expect(text).not.toContain("Private prayer text");
    expect(text).not.toContain("Private journal text");
    expect(text).not.toContain("founder@example.test");
  });
});

describe("roles and permissions", () => {
  it("the admin role can manage the site but has no access to personal tracking", async () => {
    const admin = await loadUser(adminId);
    expect(canAccessAdmin(admin)).toBe(true);
    expect(can(admin, "tracking.own")).toBe(false);
    expect(can(admin, "content.approve_own")).toBe(false);
  });

  it("a standard member can't reach the admin area", async () => {
    const member = await loadUser(memberId);
    expect(canAccessAdmin(member)).toBe(false);
    expect(can(member, "articles.publish")).toBe(false);
    expect(can(member, "users.manage")).toBe(false);
  });
});

describe("private media URLs", () => {
  it("signatures are bound to the asset id and expire", () => {
    const url = new URL(signedPrivateUrl("assetA", 60), "https://x.test");
    const e = url.searchParams.get("e");
    const s = url.searchParams.get("s");
    expect(verifySignedPrivate("assetA", e, s)).toBe(true);
    expect(verifySignedPrivate("assetB", e, s)).toBe(false);
    expect(verifySignedPrivate("assetA", String(Number(e) + 1000), s)).toBe(false);
    // Expiry is rounded up to 5-minute buckets, so "expired" means more than 5 minutes past the TTL.
    const old = new URL(signedPrivateUrl("assetA", -600), "https://x.test");
    expect(verifySignedPrivate("assetA", old.searchParams.get("e"), old.searchParams.get("s"))).toBe(false);
  });
});

describe("public content filters", () => {
  it("development sample articles are excluded from public queries in production", () => {
    const prev = process.env.NODE_ENV;
    try {
      (process.env as Record<string, string>).NODE_ENV = "production";
      expect(PUBLIC_ARTICLE_WHERE()).toMatchObject({ status: "PUBLISHED", isDevSeed: false });
    } finally {
      (process.env as Record<string, string>).NODE_ENV = prev!;
    }
  });
});

describe("service worker never caches private data", () => {
  const sw = readFileSync("public/sw.js", "utf8");
  it("only caches build assets, icons and brand artwork", () => {
    const cacheFirst = sw.match(/if \((url\.pathname\.startsWith\([^)]*\)(?: \|\| )?)+\)/)?.[0] ?? "";
    expect(cacheFirst).toContain("/_next/static/");
    for (const p of ["/api", "/app", "/media", "/admin", "/preview"]) expect(cacheFirst).not.toContain(`"${p}`);
    // Navigations fall back to the static offline page, never to a cached page.
    expect(sw).toMatch(/req\.mode === "navigate"[\s\S]*caches\.match\(OFFLINE_URL\)/);
    expect(sw).not.toMatch(/cache\.put\(req[^)]*\)[\s\S]*navigate/);
  });
});
