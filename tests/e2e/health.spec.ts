// Health tracking: 60-second check-in, Mission Control, bottom navigation, app launch, privacy of
// health readings, CSV export and offline queueing.
import { test, expect, type Page } from "@playwright/test";
import { FOUNDER } from "./global-setup";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(FOUNDER.email);
  await page.getByLabel("Password").fill(FOUNDER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe.configure({ mode: "serial" });

test("the installed app opens Mission Control, or sign-in first, without leaving the site", async ({ page, request, baseURL }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.start_url).toBe("/app");
  expect(m.scope).toBe("/");
  // Redirects must be relative so a proxy's internal address never reaches the phone.
  for (const path of ["/launch", "/app"]) {
    const r = await request.get(path, { maxRedirects: 0 });
    expect(r.status()).toBe(307);
    expect(r.headers().location).toMatch(/^\/login\?next=%2Fapp$/);
  }
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login\?next=%2Fapp$/);
  expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
  await page.goto("/launch");
  await expect(page).toHaveURL(/\/login\?next=%2Fapp$/);
  await login(page);
  await page.goto("/launch");
  await expect(page).toHaveURL(/\/app$/);
});

test("check-in saves only what was entered, shows on Mission Control, and stays private", async ({ page }, info) => {
  await login(page);
  await page.goto("/app/check-in");
  expect(await noOverflow(page)).toBe(true);
  const sys = info.project.name === "desktop" ? "131" : "129";
  await page.locator('#ci-systolic').fill(sys);
  await page.locator('#ci-diastolic').fill("84");
  await page.locator('#ci-glucose').fill("97");
  await expect(page.locator('#ci-weight')).toHaveValue("");
  await page.getByRole("button", { name: "Save check-in" }).click();
  await expect(page.getByRole("heading", { name: /Saved/ })).toBeVisible();

  await page.goto("/app");
  if (await page.getByRole("heading", { name: "Start your operation" }).isVisible()) {
    await page.goto("/app/setup");
    await page.getByLabel("Starting weight").fill("280");
    await page.getByRole("button", { name: /start operation/i }).click();
    await page.waitForURL(/\/app(\?|$)/);
  }
  await expect(page.getByRole("heading", { name: "Recent measurements" })).toBeVisible();
  await expect(page.getByText(`${sys}/84`).first()).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
  if (info.project.name === "mobile") {
    const nav = page.getByRole("navigation", { name: "App" });
    for (const l of ["Home", "Check-In", "Progress", "Journal", "More"]) await expect(nav.getByRole("link", { name: l })).toBeVisible();
    await nav.getByRole("link", { name: "Journal" }).click();
    await expect(page).toHaveURL(/\/app\/journal$/);
  }

  // Health readings are private by default: nothing reaches the public dashboard.
  const home = await (await page.request.get("/")).text();
  expect(home).not.toContain(`${sys}/84`);
  const share = await page.goto("/app/share");
  expect(share?.ok()).toBe(true);
  await expect(page.getByText(/Private metrics with readings: .*Blood pressure/)).toBeVisible();
});

test("CSV export contains real readings only and requires sign-in", async ({ page, request }) => {
  const anon = await request.get("/api/app/export?metric=bloodPressure");
  expect(anon.status()).toBe(401);
  await login(page);
  const r = await page.request.get("/api/app/export?metric=bloodPressure");
  expect(r.ok()).toBe(true);
  expect(r.headers()["content-type"]).toContain("text/csv");
  const csv = await r.text();
  expect(csv.split("\n")[0]).toBe("metric,date,time,value,diastolic,unit");
  expect(csv).toMatch(/Blood pressure,\d{4}-\d{2}-\d{2},\d{2}:\d{2},1\d\d,84,mmHg/);
});

test("offline check-in is queued on the device and synced when back online", async ({ page, context }, info) => {
  test.skip(info.project.name !== "mobile", "Runs once.");
  await login(page);
  await page.goto("/app/check-in");
  await context.setOffline(true);
  await page.locator('#ci-ketones').fill("1.4");
  await page.getByRole("button", { name: "Save check-in" }).click();
  await expect(page.getByText(/Saved on this phone\. Not synced yet\./)).toBeVisible();
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText(/waiting to sync/)).toHaveCount(0, { timeout: 15000 });
  await page.goto("/app/check-in");
  await expect(page.getByText(/1\.4 mmol\/L/).first()).toBeVisible();
});

test("fasting log has safety guidance and no streaks", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Runs once.");
  await login(page);
  await page.goto("/app/fasting");
  await expect(page.getByRole("heading", { name: /Health & safety/ })).toBeVisible();
  await page.getByRole("button", { name: "Start fast now" }).click();
  await expect(page.getByText("Fast started.")).toBeVisible();
  await page.getByRole("button", { name: "End fast now" }).click();
  await expect(page.getByText("Fast ended.")).toBeVisible();
  await expect(page.getByText(/longest fast|day streak|personal (best|record)|badge/i)).toHaveCount(0);
});
