// HTTP-level security checks: private areas, APIs and media can't be reached by changing URLs or ids,
// and a site admin without tracking permission can't see the founder's private health/faith data.
import { test, expect, type Page } from "@playwright/test";
import { FOUNDER, ADMIN } from "./global-setup";

test.describe.configure({ mode: "serial" });

async function login(page: Page, who: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(who.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test("anonymous visitors are sent to sign-in for every private page", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  for (const path of ["/app", "/app/mission", "/app/weight", "/app/faith", "/app/e/journal", "/app/log/prayer", "/app/photos", "/admin", "/admin/users", "/admin/newsletters", "/admin/settings"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login/);
  }
  // Made-up ids/paths under the private app are plain 404s that render no tracker data.
  const res = await page.goto("/app/e/journal/cxxxxxxxxxxxxxxxxxxxxxxxx");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("navigation", { name: /tracker|app/i })).toHaveCount(0);
});

test("private APIs refuse anonymous and forged requests", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop");
  expect((await request.get("/api/account/export")).status()).toBe(401);
  for (const p of ["/api/admin/media", "/api/admin/search?q=a", "/api/admin/graphics?spec=%7B%7D"]) {
    expect([401, 403], p).toContain((await request.get(p)).status());
  }
  expect((await request.post("/api/cron/jobs")).status()).toBe(401);
  expect((await request.post("/api/cron/jobs", { headers: { authorization: "Bearer wrong-secret" } })).status()).toBe(401);
  // Media: unknown or private ids and forged signatures are indistinguishable 404s.
  expect((await request.get("/media/doesnotexist12345")).status()).toBe(404);
  expect((await request.get("/api/media/private/doesnotexist12345?e=9999999999&s=forged")).status()).toBe(404);
  expect((await request.get("/api/media/private/doesnotexist12345")).status()).toBe(404);
  // Draft previews require sign-in.
  const prev = await request.get("/preview/articles/someid", { maxRedirects: 0 });
  expect([302, 303, 307, 308, 404]).toContain(prev.status());
});

test("security headers are sent and private routes aren't in the sitemap", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop");
  const res = await request.get("/");
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(h["x-powered-by"]).toBeUndefined();
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const p of ["/app", "/admin", "/preview", "/api/", "/login", "/reset-password"]) expect(sitemap, p).not.toContain(`${p}`);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toMatch(/Disallow: \/app/);
});

test("a site admin can't see the founder's private tracking data", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  // Founder records something private.
  await login(page, FOUNDER);
  await page.goto("/app/log/prayer");
  await page.getByRole("textbox", { name: "Prayer", exact: true }).fill("E2E private prayer — must stay private");
  await page.getByRole("button", { name: "Save prayer" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/app/log/"));
  const ownExport = await page.request.get("/api/account/export");
  expect(await ownExport.text()).toContain("E2E private prayer");
  await page.context().clearCookies();

  // Admin signs in: admin area works, personal tracking does not, and nothing private leaks.
  await login(page, ADMIN);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin/);
  await page.goto("/app");
  await expect(page).not.toHaveURL(/\/app(\/|$)/);
  await page.goto("/app/faith");
  await expect(page).not.toHaveURL(/\/app\/faith/);
  const adminExport = await page.request.get("/api/account/export");
  expect(adminExport.status()).toBe(200);
  const body = await adminExport.text();
  expect(body).not.toContain("E2E private prayer");
  expect(body).not.toContain(FOUNDER.email);
  for (const p of ["/admin/users", "/admin/analytics", "/admin/media"]) {
    await page.goto(p);
    expect(await page.content(), p).not.toContain("E2E private prayer");
  }
});

test("password reset page explains when email isn't configured and never leaks accounts", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/login");
  await page.getByRole("link", { name: /forgot password/i }).click();
  await expect(page).toHaveURL(/\/forgot-password/);
  await expect(page.getByText(/isn't set up on this site yet/i)).toBeVisible();
  await page.goto("/reset-password#token=not-a-real-token-but-long-enough-123456");
  await expect(page).toHaveURL(/\/reset-password$/); // fragment removed from the address bar
  await page.getByLabel("New password", { exact: true }).fill("a long enough password");
  await page.getByLabel("Confirm new password").fill("a long enough password");
  await page.getByRole("button", { name: /save new password/i }).click();
  await expect(page.getByRole("alert").filter({ hasText: /invalid or has expired/i })).toBeVisible();
});
