// Newsletter: create → design → preview checks → approve (locks) → confirm SENT → public archive.
import { test, expect, type Page } from "@playwright/test";
import { FOUNDER } from "./global-setup";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(FOUNDER.email);
  await page.getByLabel("Password").fill(FOUNDER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test("newsletter issue is approved, locked and only archived after SENT confirmation", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Runs once.");
  await login(page);
  await page.goto("/admin/newsletters");
  await page.getByRole("button", { name: "Create issue" }).click();
  await page.waitForURL(/\/admin\/newsletters\/[a-z0-9]+$/);
  const issueUrl = page.url();
  await expect(page.getByRole("heading", { level: 1, name: /Issue #\d{3}/ })).toBeVisible();

  await page.getByLabel("Subject line").fill("E2E Test Issue");
  await expect(page.getByText(/^Saved \d/)).toBeVisible({ timeout: 20_000 });

  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.frameLocator('iframe[title="Email preview"]').getByText("The Daily Unchunk", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Checks" })).toContainText("will be skipped");

  // Approval requires the review checkbox
  await page.getByRole("button", { name: "Approve issue" }).click();
  await expect(page.getByText(/Confirm you've reviewed/)).toBeVisible();
  await page.getByLabel(/I reviewed the preview/).check();
  await page.getByRole("button", { name: "Approve issue" }).click();
  await expect(page.getByText(/Approved/).first()).toBeVisible();
  await page.goto(issueUrl);
  await expect(page.getByText(/Approved content is locked/)).toBeVisible();

  // Not public until SENT is confirmed
  const before = await page.request.get("/newsletter");
  expect(await before.text()).not.toContain("E2E Test Issue");
  await page.getByLabel(/Type SENT/).fill("nope");
  await page.getByRole("button", { name: "Mark as sent" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /actually sent/ })).toBeVisible();
  await page.getByLabel(/Type SENT/).fill("SENT");
  await page.getByRole("button", { name: "Mark as sent" }).click();
  await expect(page.getByText(/Marked as sent/)).toBeVisible();
  await page.getByRole("link", { name: "View in the public archive" }).click();
  await expect(page).toHaveURL(/\/newsletter\/issues\/\d+/);
});
