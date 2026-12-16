// Native video gallery: homepage (3 newest), Videos page (newest first, modal player), admin video
// management. TikTok isn't contacted: its player URL is intercepted and replaced by a stub page that
// sends the documented postMessage events (onPlayerReady / onPlayerError).
import { test, expect, type Page } from "@playwright/test";
import pg from "pg";

const DB = process.env.TEST_DATABASE_URL || "postgresql://unchunk:unchunk@localhost:5432/operationunchunk_test";
const PROFILE = "https://www.tiktok.com/@operationunchunk";
const id = (day: number) => ((BigInt(1765000000 + day * 86400) << BigInt(32)) + BigInt(day)).toString();
// day, title, published, featured
const VIDEOS: [number, string, boolean, boolean][] = [[1, "Day one weigh-in", true, true], [2, "Grocery run with my son", true, false], [3, "Hidden blooper", false, false], [4, "Walking the trail", true, false], [5, "First 5K together", true, false]];

test.beforeAll(async () => {
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  await c.query(`DELETE FROM "Video"`);
  for (const [d, title, pub, feat] of VIDEOS) {
    await c.query(`INSERT INTO "Video" (id, title, platform, url, "tiktokId", source, "publishedAt", "isPublished", "showOnHomepage", featured, "updatedAt") VALUES ($1,$2,'TIKTOK',$3,$4,'manual',$5,$6,true,$7,now())`,
      [`e2evid${d}`, title, `https://www.tiktok.com/@operationunchunk/video/${id(d)}`, id(d), new Date((1765000000 + d * 86400) * 1000), pub, feat]);
  }
  await c.end();
});

/** Intercepts every tiktok.com request. The player stub reports ready, or an error when `fail`. */
async function stubTikTok(page: Page, fail = false) {
  const hits: string[] = [];
  await page.route("https://www.tiktok.com/**", (r) => {
    hits.push(r.request().url());
    const msg = fail ? `{"x-tiktok-player":true,"type":"onPlayerError","value":{"errorCode":1001,"errorType":"INVALID_VIDEO"}}` : `{"x-tiktok-player":true,"type":"onPlayerReady","value":{}}`;
    return r.fulfill({ contentType: "text/html", body: `<!doctype html><body style="background:#000;color:#fff">stub player<script>parent.postMessage(${msg}, "*")</script></body>` });
  });
  return hits;
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}
const tiles = (page: Page, scope = page.locator("main")) => scope.getByRole("button", { name: /^Play “/ });

test("homepage shows the three newest videos and loads no TikTok player until one is tapped", async ({ page }) => {
  const hits = await stubTikTok(page);
  await page.goto("/");
  const region = page.getByRole("region", { name: "Latest Videos" });
  await region.scrollIntoViewIfNeeded();
  const t = tiles(page, region);
  await expect(t).toHaveCount(3);
  await expect(t.nth(0)).toHaveAccessibleName(/First 5K together/);
  await expect(t.nth(1)).toHaveAccessibleName(/Walking the trail/);
  await expect(t.nth(2)).toHaveAccessibleName(/Grocery run with my son/);
  await expect(region.getByText("Hidden blooper")).toHaveCount(0);
  await expect(region.locator("time").first()).toHaveText(/^[A-Z][a-z]{2} \d{1,2}, 20\d\d$/);
  const box = await t.nth(0).locator("span.aspect-\\[9\\/16\\]").boundingBox();
  expect(box!.height / box!.width).toBeCloseTo(16 / 9, 1);
  await expect(region.getByRole("link", { name: /View All Videos/ })).toHaveAttribute("href", "/videos");
  await expect(region.getByRole("link", { name: /Follow/ })).toHaveAttribute("href", PROFILE);
  expect(hits).toHaveLength(0);
  expect(await page.locator("iframe").count()).toBe(0);
  await noOverflow(page);

  await t.nth(0).click();
  const dialog = page.getByRole("dialog", { name: "First 5K together" });
  await expect(dialog).toBeVisible();
  const frame = dialog.locator("iframe");
  await expect(frame).toHaveAttribute("src", `https://www.tiktok.com/player/v1/${id(5)}?autoplay=1&rel=0&music_info=0&description=0`);
  await expect(dialog.getByRole("link", { name: /Watch on TikTok/ })).toHaveAttribute("href", `https://www.tiktok.com/@operationunchunk/video/${id(5)}`);
  expect(hits.filter((u) => u.includes("/player/v1/"))).toHaveLength(1);
  await page.getByRole("button", { name: "Close video" }).click();
  await expect(dialog).toBeHidden();
  expect(await page.locator("iframe").count()).toBe(0);
});

test("Videos page: newest first, responsive grid, modal player with Watch on TikTok fallback", async ({ page }, info) => {
  await stubTikTok(page, true);
  await page.goto("/videos");
  const grid = page.locator("main ul").filter({ has: page.getByRole("button", { name: /Day one weigh-in/ }) }).last();
  const t = tiles(page, grid);
  await expect(t).toHaveCount(4);
  const names = await t.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!.replace(/^Play “(.*)”.*$/, "$1")));
  expect(names).toEqual(["First 5K together", "Walking the trail", "Grocery run with my son", "Day one weigh-in"]);
  const lefts = new Set(await t.evaluateAll((els) => els.slice(0, 3).map((e) => Math.round(e.getBoundingClientRect().top))));
  const firstRow = await t.evaluateAll((els) => { const top = els[0].getBoundingClientRect().top; return els.filter((e) => Math.abs(e.getBoundingClientRect().top - top) < 2).length; });
  expect(firstRow).toBe(info.project.name === "desktop" ? 3 : 2);
  void lefts;
  await expect(page.getByRole("region", { name: /Follow the adventure/ })).toContainText("Featured");
  await noOverflow(page);

  await t.nth(1).click();
  const dialog = page.getByRole("dialog", { name: "Walking the trail" });
  await expect(dialog.getByRole("alert")).toContainText("can't play here");
  await expect(dialog.getByRole("alert").getByRole("link", { name: /Watch on TikTok/ })).toHaveAttribute("href", `https://www.tiktok.com/@operationunchunk/video/${id(4)}`);
  await noOverflow(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("admin manages videos: honest TikTok status, add by URL, duplicates blocked, hide", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Runs once.");
  const { FOUNDER } = await import("./global-setup");
  await page.goto("/login");
  await page.getByLabel("Email").fill(FOUNDER.email);
  await page.getByLabel("Password").fill(FOUNDER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.goto("/admin/videos");
  // No TikTok app keys in this environment: setup steps, no fake Sync button.
  await expect(page.getByText("not set up")).toBeVisible();
  await expect(page.getByText(/\/api\/tiktok\/callback/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Sync TikTok Videos" })).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Videos" }).getByRole("listitem")).toHaveCount(5);

  const form = page.getByRole("form", { name: "Add a TikTok video by URL" });
  await form.getByLabel("TikTok video link").fill(`https://www.tiktok.com/@operationunchunk/video/${id(9)}?is_from_webapp=1`);
  await form.getByLabel("Title").fill("Sunday family walk");
  await form.getByRole("button", { name: "Add video" }).click();
  await expect(page.getByText("Added “Sunday family walk”.")).toBeVisible();

  await form.getByLabel("TikTok video link").fill(`https://www.tiktok.com/@someone/video/${id(9)}`);
  await form.getByLabel("Title").fill("Same video again");
  await form.getByRole("button", { name: "Add video" }).click();
  await expect(page).toHaveURL(/\/admin\/videos\/[^/?]+\?msg=/);
  await expect(page.getByText(/already in your library/)).toBeVisible();

  await page.goto("/admin/videos");
  await form.getByLabel("TikTok video link").fill(`https://www.tiktok.com/@operationunchunk/video/${id(10).slice(0, -3)}404`);
  await form.getByLabel("Title").fill("Missing");
  await form.getByRole("button", { name: "Add video" }).click();
  await expect(page.getByText(/doesn't exist or isn't public/)).toBeVisible();

  const row = page.getByRole("listitem").filter({ hasText: "Sunday family walk" });
  await expect(row).toContainText("added by hand");
  await row.getByRole("button", { name: "Hide" }).click();
  await expect(page.getByText("Hidden from the website.")).toBeVisible();
  await page.goto("/videos");
  await expect(page.getByText("Sunday family walk")).toHaveCount(0);
});
