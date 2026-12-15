import { describe, it, expect } from "vitest";
import { renderEmail, htmlToText } from "@/lib/newsletter/render";
import { makeBlock, utmUrl, issueCampaign } from "@/shared/newsletter";
import { defaultDailyUnchunkTemplate, welcomeEmailBlocks } from "@/lib/newsletter/template";

const meta = { issueNumber: 1, issueDate: "2026-12-15", subject: "The Daily Unchunk #001", previewText: "Rain can't stop the mission" };

describe("newsletter links", () => {
  it("adds UTM parameters per issue", () => {
    expect(issueCampaign(1)).toBe("daily-unchunk-001");
    const u = new URL(utmUrl("https://operationunchunk.com/articles/day-1?x=1", issueCampaign(12)));
    expect(u.searchParams.get("utm_source")).toBe("newsletter");
    expect(u.searchParams.get("utm_medium")).toBe("email");
    expect(u.searchParams.get("utm_campaign")).toBe("daily-unchunk-012");
    expect(u.searchParams.get("x")).toBe("1");
  });
});

describe("email renderer", () => {
  it("renders email-safe tables with inline styles and a plain-text version", () => {
    const blocks = [makeBlock("header"), makeBlock("richText", { heading: "Hello", html: "<p>Hi <a href='https://operationunchunk.com'>site</a></p>" }), makeBlock("footer")];
    const { html, text } = renderEmail(blocks, meta);
    expect(html).toContain('role="presentation"');
    expect(html).toContain("width=\"600\"");
    expect(html).not.toMatch(/<script|<link rel="stylesheet"/i);
    expect(html).toContain("Issue #001");
    expect(text).toContain("THE DAILY UNCHUNK — Issue #1");
    expect(text).toContain("site (https://operationunchunk.com)");
    expect(text).toMatch(/unsubscribe/i);
  });
  it("skips hidden blocks and data blocks without resolved data", () => {
    const hidden = makeBlock("richText", { heading: "SECRET", html: "<p>secret</p>" }, { hidden: true });
    const glance = makeBlock("missionGlance");
    const { html } = renderEmail([hidden, glance], meta);
    expect(html).not.toContain("SECRET");
    expect(html).not.toContain("Mission at a Glance");
  });
  it("escapes text fields and strips unsafe rich text", () => {
    const { html } = renderEmail([makeBlock("scripture", { reference: "<img src=x onerror=1>", text: "a & b" }), makeBlock("intro", { html: "<p onclick='x'>hey<script>bad()</script></p>" })], meta);
    expect(html).toContain("&lt;img");
    expect(html).toContain("a &amp; b");
    expect(html).not.toMatch(/onclick|<script/);
  });
  it("renders only resolved public article data with their UTM links", () => {
    const b = makeBlock("featuredArticle");
    b.data = { articles: [{ title: "Day 1", excerpt: "x", url: "https://operationunchunk.com/articles/day-1?utm_campaign=daily-unchunk-001", imageUrl: null, kicker: "Day 1" }] };
    const { html } = renderEmail([b], meta);
    expect(html).toContain("utm_campaign=daily-unchunk-001");
    expect(html).toContain("Read Full Article");
  });
  it("chart blocks require a static image in email mode", () => {
    const b = makeBlock("weightChart");
    b.data = { points: [{ date: "2026-01-01", grams: 100000 }, { date: "2026-01-02", grams: 99000 }], avg: [], unit: "LB", goalGrams: null, imageUrl: null };
    expect(renderEmail([b], { ...meta, mode: "email" }).html).not.toContain("data:image/svg");
    expect(renderEmail([b], { ...meta, mode: "preview" }).html).toContain("data:image/svg");
  });
  it("ships complete default and welcome templates", () => {
    expect(defaultDailyUnchunkTemplate().map((b) => b.type)).toEqual(expect.arrayContaining(["header", "missionGlance", "featuredArticle", "scripture", "footer"]));
    const { text } = renderEmail(welcomeEmailBlocks(), { ...meta, issueNumber: null });
    expect(text).toContain("LESS CHUNK. MORE LIFE.");
    expect(htmlToText("<p>a</p><p>b</p>")).toBe("a\n\nb");
  });
});
