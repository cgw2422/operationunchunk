// Full workflow: sign in → set up operation → log a day → complete → choose public fields →
// generate mission log → preview → approve → verify public pages → unpublish → verify hidden.
import { test, expect, type Page } from "@playwright/test";
import { FOUNDER } from "./global-setup";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(FOUNDER.email);
  await page.getByLabel("Password").fill(FOUNDER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test.describe.configure({ mode: "serial" });

test("public site renders without private data before anything is published", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /The UnChunk Dashboard/i })).toBeVisible();
  // The database is only empty for the first project (desktop runs first and publishes).
  if (info.project.name === "desktop") {
    await expect(page.getByText(/Every mission has a starting point/i).first()).toBeVisible();
    await page.goto("/progress");
    await expect(page.getByText(/Every mission has a starting point/i).first()).toBeVisible();
  }
  const r = await page.request.get("/app");
  expect(r.url()).toContain("/login");
});

test("daily mission workflow publishes only approved data", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Publishing flow runs once; mobile covers navigation below.");
  await login(page);

  // Operation setup
  await page.goto("/app/setup");
  await page.getByLabel("Starting weight").fill("280");
  await page.getByLabel("Goal weight (optional)").fill("200");
  await page.getByRole("button", { name: /save|start/i }).first().click();
  await page.waitForURL(/\/app(\?|$|\/)/);

  // Log weight + water + a meal
  await page.goto("/app/weight");
  await page.getByLabel(/weigh-in/i).first().fill("276.4");
  await page.getByRole("button", { name: /^log|save/i }).first().click();
  await expect(page.getByText(/276\.4/).first()).toBeVisible();

  await page.goto("/app/water");
  await page.getByRole("button", { name: /Add \d+ ounces of water/ }).first().click();

  await page.goto("/app/nutrition/add");
  await page.getByLabel("Food", { exact: true }).fill("Grilled chicken salad");
  await page.getByLabel("Calories", { exact: true }).fill("520");
  await page.getByLabel("Protein (g)").fill("45");
  await page.getByRole("button", { name: /save|add|log/i }).last().click();
  await page.waitForURL(/\/app\/nutrition/);

  // Complete the day
  await page.goto("/app/mission");
  await page.getByRole("button", { name: "Complete the day" }).click();
  await expect(page.getByText(/Day completed/)).toBeVisible();

  // Choose fields + write log (weight + calories on; sleep stays off)
  await page.getByRole("checkbox", { name: /Grilled chicken salad/ }).check();
  await page.getByLabel("Headline for today").fill("Rain Can't Stop the Mission");
  await page.getByLabel("Biggest win").fill("Walked with the kids after dinner.");
  await page.getByRole("button", { name: /generate mission log/i }).click();
  await expect(page.getByText(/Mission log draft generated/)).toBeVisible();

  // Preview shows the approved weight
  await expect(page.locator("#preview")).toContainText("276.4");

  // Approval requires the confirmation checkbox
  await page.getByRole("button", { name: /Approve & publish/ }).click();
  await expect(page.getByText(/Check the box to confirm/)).toBeVisible();
  await page.getByLabel(/I reviewed the preview/).check();
  await page.getByRole("button", { name: /Approve & publish/ }).click();
  await expect(page.getByText(/Your mission log is live/)).toBeVisible();
  const link = await page.locator("#published code").first().textContent();
  expect(link).toMatch(/\/articles\/day-1-rain-cant-stop-the-mission/);

  // Public pages now show approved data
  const path = new URL(link!).pathname;
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Day 1: Rain Can't Stop the Mission");
  await expect(page.getByText("Walked with the kids after dinner.")).toBeVisible();
  await expect(page.getByText("Grilled chicken salad").first()).toBeVisible();
  await page.goto("/");
  await expect(page.getByText(/276\.4/).first()).toBeVisible();
  await page.goto("/daily-logs");
  await expect(page.getByText(/Rain Can't Stop the Mission/).first()).toBeVisible();

  // Private routes are not reachable anonymously
  const anon = await page.context().browser()!.newContext();
  const ap = await anon.newPage();
  await ap.goto(`${info.project.use.baseURL}/app/mission`);
  await expect(ap).toHaveURL(/\/login/);
  const api = await ap.request.get(`${info.project.use.baseURL}/api/account/export`);
  expect(api.status()).toBe(401);
  await anon.close();

  // Editing a published mission stays private until "Update published mission" is approved
  await page.goto("/app/mission");
  await page.getByLabel("Biggest win").fill("Walked two miles with the kids after dinner.");
  await page.getByRole("button", { name: "Save private changes" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.goto(path);
  await expect(page.getByText("Walked with the kids after dinner.")).toBeVisible();
  await page.goto("/app/mission#public-changes");
  await expect(page.locator("#public-changes table")).toContainText("Walked two miles");
  await page.getByLabel(/I reviewed these changes/).check();
  await page.getByRole("button", { name: "Update published mission" }).click();
  await expect(page.getByText(/Published mission updated/)).toBeVisible();
  await page.goto(path); // same URL
  await expect(page.getByText("Walked two miles with the kids after dinner.")).toBeVisible();

  // Unpublish hides everything again
  await page.goto("/app/mission");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Unpublish mission" }).click();
  await expect(page.getByText(/Unpublished\./)).toBeVisible();
  const gone = await page.goto(path);
  expect(gone?.status()).toBe(404);
});

test("navigation works on this viewport", async ({ page, isMobile }) => {
  await page.goto("/");
  if (isMobile) {
    await page.getByRole("button", { name: /open menu/i }).click();
    const nav = page.getByRole("navigation", { name: "Main" });
    const group = nav.getByRole("button", { name: "Progress" });
    await expect(group).toHaveAttribute("aria-expanded", "false");
    await group.click();
    await expect(group).toHaveAttribute("aria-expanded", "true");
    await nav.getByRole("link", { name: "Progress Dashboard" }).click();
  } else {
    const banner = page.getByRole("banner");
    const group = banner.getByRole("button", { name: "Progress" });
    // Keyboard: open with Enter, close with Escape (focus returns to the button)
    await group.focus();
    await page.keyboard.press("Enter");
    await expect(group).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(group).toHaveAttribute("aria-expanded", "false");
    await expect(group).toBeFocused();
    await group.click();
    await banner.getByRole("link", { name: "Progress Dashboard" }).click();
  }
  await expect(page).toHaveURL(/\/progress/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
});

test("every menu link resolves to a real page", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Same links on every viewport.");
  await page.goto("/");
  const hrefs = await page.locator("header a[href^='/'], footer a[href^='/']").evaluateAll((as) => [...new Set(as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!.split("#")[0]))]);
  expect(hrefs.length).toBeGreaterThan(10);
  for (const h of hrefs) {
    const r = await page.request.get(h);
    expect(r.status(), h).toBe(200);
  }
});
