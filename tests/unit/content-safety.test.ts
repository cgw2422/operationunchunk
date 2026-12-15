import { describe, it, expect } from "vitest";
import { sanitizeRich, sanitizeEmailHtml, stripHtml } from "@/lib/sanitize";
import { slugify } from "@/lib/slug";
import { embedUrl, detectPlatform } from "@/shared/video";
import { ADMIN_PERMISSIONS, SYSTEM_ROLES } from "@/shared/permissions";

describe("sanitizing", () => {
  it("removes scripts, handlers and javascript: links", () => {
    const out = sanitizeRich(`<p onclick="x()">Hi<script>alert(1)</script><a href="javascript:alert(1)">x</a></p>`);
    expect(out).not.toMatch(/script|onclick|javascript:/i);
    expect(sanitizeEmailHtml(`<form><input></form><img src="http://x" onerror="y">`)).not.toMatch(/form|input|onerror|http:\/\//);
    expect(stripHtml("<p>a <b>b</b></p>")).toBe("a b");
  });
});

describe("slugs", () => {
  it("makes stable, readable slugs", () => {
    expect(slugify("Day 1: Rain Can't Stop the Mission!")).toBe("day-1-rain-cant-stop-the-mission");
    expect(slugify("Crème brûlée")).toBe("creme-brulee");
    expect(slugify("!!!")).toBe("untitled");
  });
});

describe("video embeds", () => {
  it("only embeds known https hosts", () => {
    expect(embedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")?.src).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embedUrl("https://www.tiktok.com/@operationunchunk/video/7300000000000000000")?.src).toBe("https://www.tiktok.com/embed/v2/7300000000000000000");
    expect(embedUrl("http://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(embedUrl("https://evil.example/video/123456789")).toBeNull();
    expect(detectPlatform("not a url")).toBeNull();
  });
});

describe("roles", () => {
  it("admins do not get access to others' private tracking or approval of their content", () => {
    expect(ADMIN_PERMISSIONS).not.toContain("tracking.own");
    expect(ADMIN_PERMISSIONS).not.toContain("content.approve_own");
    const admin = SYSTEM_ROLES.find((r) => r.key === "admin");
    expect(admin?.permissions).not.toContain("tracking.own");
  });
});
