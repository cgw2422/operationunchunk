// Edit Operation and daily-mission editing on desktop and mobile.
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

test("edit the operation, keep goal history, pause and resume", async ({ page }, info) => {
  await login(page);
  await page.goto("/app");
  if (await page.getByRole("heading", { name: "Start your operation" }).isVisible()) {
    await page.goto("/app/setup");
    await page.getByLabel("Starting weight").fill("280");
    await page.getByRole("button", { name: /start operation/i }).click();
    await page.waitForURL(/\/app(\?|$)/);
  }
  await page.getByRole("link", { name: "Edit operation" }).click();
  await expect(page).toHaveURL(/\/app\/operations\/[a-z0-9]+/);
  expect(await noOverflow(page)).toBe(true);

  const goal = info.project.name === "desktop" ? "205" : "195";
  await page.getByLabel("Personal motivation & purpose").fill("Be strong and present for my family.");
  await page.getByLabel("Current goal weight (optional)").fill(goal);
  await page.getByLabel("Faith goals").fill("Read a chapter a day");
  await page.getByLabel("Note for your goal history (optional)").fill(`Adjusted on ${info.project.name}`);
  await page.getByRole("button", { name: "Save operation" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Personal motivation & purpose")).toHaveValue("Be strong and present for my family.");
  await expect(page.getByLabel("Current goal weight (optional)")).toHaveValue(goal);
  await expect(page.locator("#history").getByText(`Adjusted on ${info.project.name}`).first()).toBeVisible();

  const ms = page.locator("#milestones details").last();
  await ms.evaluate((d) => { (d as HTMLDetailsElement).open = true; });
  await ms.getByLabel("Milestone", { exact: true }).fill(`First milestone (${info.project.name})`);
  await ms.getByLabel("Target weight (optional)").fill("270");
  await ms.getByRole("button", { name: "Add milestone" }).click();
  await expect(page.locator("#milestones")).toContainText(`First milestone (${info.project.name})`);

  await page.locator("#status").getByRole("button", { name: "Pause operation" }).click();
  await expect(page.getByText(/Operation paused/).first()).toBeVisible();
  await page.goto("/app");
  await expect(page.getByText("Operation paused.")).toBeVisible();
  await page.getByRole("button", { name: "Resume operation" }).click();
  await expect(page.getByText("Operation paused.")).toHaveCount(0);

  await page.goto("/app/operations");
  expect(await noOverflow(page)).toBe(true);
  await expect(page.getByText("Active").first()).toBeVisible();
});

test("a day's entries can be corrected from the mission page", async ({ page }) => {
  await login(page);
  await page.goto("/app/mission");
  await page.locator("#edit-day").evaluate((d) => { (d as HTMLDetailsElement).open = true; });
  const weight = page.locator("#edit-day section", { hasText: "Weight" }).first();
  await weight.getByRole("link", { name: /Add weigh-in/ }).click();
  await page.locator("#f-weight").fill("274.2");
  await page.getByRole("button", { name: /save/i }).first().click();
  await page.waitForURL(/\/app\/mission/);
  await page.locator("#edit-day").evaluate((d) => { (d as HTMLDetailsElement).open = true; });
  await expect(page.locator("#edit-day")).toContainText("274.2");
  await page.locator("#edit-day").getByRole("link", { name: /Edit weight: 274\.2/ }).click();
  await page.locator("#f-weight").fill("274.0");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.waitForURL(/\/app\/mission/);
  await page.locator("#edit-day").evaluate((d) => { (d as HTMLDetailsElement).open = true; });
  await expect(page.locator("#edit-day")).toContainText("274");
  expect(await noOverflow(page)).toBe(true);
});
