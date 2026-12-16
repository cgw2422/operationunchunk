// TikTok Creator Profile Embed on the homepage and Videos page. TikTok itself isn't reachable from
// the test runner, so its embed.js is stubbed: one stub renders an iframe like the real script,
// the other fails, which must leave a direct profile link.
import { test, expect, type Page } from "@playwright/test";

const PROFILE = "https://www.tiktok.com/@operationunchunk";
const STUB = `(() => { for (const q of document.querySelectorAll('blockquote.tiktok-embed')) {
  const f = document.createElement('iframe'); f.title = 'TikTok creator embed'; f.src = 'about:blank';
  f.style.width = '100%'; f.style.maxWidth = '780px'; f.style.minWidth = '288px'; f.style.height = '600px'; q.replaceWith(f); } })();`;

async function stubTikTok(page: Page, ok: boolean) {
  const hits: string[] = [];
  await page.route("https://www.tiktok.com/**", (r) => {
    hits.push(r.request().url());
    return ok && r.request().url().endsWith("/embed.js") ? r.fulfill({ contentType: "application/javascript", body: STUB }) : r.abort();
  });
  return hits;
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

test("homepage Latest Videos shows the TikTok creator embed", async ({ page }) => {
  const hits = await stubTikTok(page, true);
  await page.goto("/");
  const region = page.getByRole("region", { name: "Latest Videos" });
  await expect(region.getByRole("heading", { name: "Latest Videos" })).toBeVisible();
  expect(hits).toHaveLength(0); // lazy: nothing loads until the section is near the screen
  await region.scrollIntoViewIfNeeded();
  await expect(region.locator("iframe[title='TikTok creator embed']")).toBeVisible();
  await expect(region.getByRole("link", { name: /Follow Me on TikTok/ })).toHaveAttribute("href", PROFILE);
  await expect(region.getByRole("link", { name: /View All Videos/ })).toHaveAttribute("href", "/videos");
  expect(hits.filter((u) => u.endsWith("/embed.js"))).toHaveLength(1);
  expect(await page.locator("script[src='https://www.tiktok.com/embed.js']").count()).toBe(1);
  await noOverflow(page);
});

test("Videos page features the embed and falls back to a profile link", async ({ page }) => {
  await stubTikTok(page, false);
  await page.goto("/videos");
  const sec = page.getByRole("region", { name: "Follow the adventure" });
  await expect(sec).toContainText("father-son adventures");
  await expect(sec.getByRole("link", { name: /Follow Me on TikTok/ })).toHaveAttribute("href", PROFILE);
  const fallback = sec.getByRole("link", { name: /Watch @operationunchunk on TikTok/ });
  await expect(fallback).toBeVisible({ timeout: 20_000 });
  await expect(fallback).toHaveAttribute("href", PROFILE);
  await noOverflow(page);
});

test("Videos page loads the embed script once and renders the player", async ({ page }) => {
  const hits = await stubTikTok(page, true);
  await page.goto("/videos");
  await expect(page.locator("iframe[title='TikTok creator embed']")).toBeVisible();
  expect(hits.filter((u) => u.endsWith("/embed.js"))).toHaveLength(1);
  await noOverflow(page);
});

test("admin can change the profile and turn the embeds off without code", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Runs once.");
  const { FOUNDER } = await import("./global-setup");
  await page.goto("/login");
  await page.getByLabel("Email").fill(FOUNDER.email);
  await page.getByLabel("Password").fill(FOUNDER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: "Videos (TikTok)" }).click();
  const url = page.getByLabel("TikTok profile URL");
  await url.fill("https://www.tiktok.com/operationunchunk");
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByText(/must look like/)).toBeVisible();
  await url.fill("https://tiktok.com/@operationunchunk/");
  await page.getByLabel(/embed on the homepage/).uncheck();
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByText("Saved. Changes are live.")).toBeVisible();
  await stubTikTok(page, true);
  await page.goto("/");
  await expect(page.locator(".tiktok-creator-embed")).toHaveCount(0);
  await page.goto("/videos");
  await expect(page.locator(".tiktok-creator-embed")).toHaveCount(1);
  // restore
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: "Videos (TikTok)" }).click();
  await page.getByLabel(/embed on the homepage/).check();
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByText("Saved. Changes are live.")).toBeVisible();
});
