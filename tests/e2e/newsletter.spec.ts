// Newsletter: create → design → preview checks → Beehiiv draft (mock API) → update → publish to website.
import { test, expect, type Page } from "@playwright/test";
import { FOUNDER } from "./global-setup";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(FOUNDER.email);
  await page.getByLabel("Password").fill(FOUNDER.password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test("newsletter is saved to Beehiiv as a draft, updated with a warning, and published to the website", async ({ page }, info) => {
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

  // Save Draft to Beehiiv: an unscheduled draft (mock Beehiiv API)
  const panel = page.getByRole("region", { name: "Publish" });
  await panel.getByRole("button", { name: "Save Draft to Beehiiv" }).click();
  await expect(page.getByText(/Draft saved to Beehiiv/)).toBeVisible();
  await expect(panel).toContainText(/last synced/);
  const sent = await (await page.request.get("http://127.0.0.1:3199/_requests")).json() as { requests: { method: string; path: string; body: Record<string, unknown> | null }[]; posts: Record<string, { status: string }> };
  const create = sent.requests.filter((r) => r.method === "POST" && r.path.endsWith("/posts"));
  expect(create.at(-1)!.body!.status).toBe("draft");
  expect(create.at(-1)!.body).not.toHaveProperty("scheduled_at");
  const firstPost = Object.keys(sent.posts).at(-1)!;

  // Open in Beehiiv: one-time link setup, then a direct link that opens a new tab
  await panel.getByRole("button", { name: "Open in Beehiiv" }).click();
  const dlg = page.getByRole("dialog", { name: /Open in Beehiiv/ });
  await dlg.getByLabel("Beehiiv draft address").fill(`https://app.beehiiv.com/posts/${firstPost.replace("post_", "")}/edit`);
  await dlg.getByRole("button", { name: "Save link" }).click();
  await expect(page.getByText(/Open in Beehiiv” now goes straight/)).toBeVisible();
  const open = page.getByRole("region", { name: "Publish" }).getByRole("link", { name: /Open in Beehiiv/ });
  await expect(open).toHaveAttribute("href", `https://app.beehiiv.com/posts/${firstPost.replace("post_", "")}/edit`);
  await expect(open).toHaveAttribute("target", "_blank");

  // Update Beehiiv Draft: warns about overwriting changes made in Beehiiv first
  await page.getByRole("region", { name: "Publish" }).getByRole("button", { name: "Update Beehiiv Draft" }).click();
  const up = page.getByRole("dialog", { name: /Update Beehiiv Draft/ });
  await expect(up).toContainText(/ads, edits and anything else you added in Beehiiv will be lost/);
  await expect(up.getByRole("button", { name: "Replace Beehiiv draft" })).toBeDisabled();
  await up.getByLabel(/I understand/).check();
  await up.getByRole("button", { name: "Replace Beehiiv draft" }).click();
  await expect(page.getByText(/Beehiiv draft updated/)).toBeVisible();
  const after = await (await page.request.get("http://127.0.0.1:3199/_requests")).json() as { posts: Record<string, unknown> };
  expect(Object.keys(after.posts)).not.toContain(firstPost); // replaced, not duplicated

  // Not public until published to the website (independent of Beehiiv)
  const before = await page.request.get("/newsletter");
  expect(await before.text()).not.toContain("E2E Test Issue");
  await page.getByRole("region", { name: "Publish" }).getByRole("button", { name: "Publish to Website" }).click();
  const pub = page.getByRole("dialog", { name: /Publish to Website/ });
  await expect(pub.getByRole("button", { name: "Publish to website" })).toBeDisabled();
  await pub.getByLabel(/I reviewed the preview/).check();
  await pub.getByRole("button", { name: "Publish to website" }).click();
  await expect(page.getByText(/Published to OperationUnchunk.com/)).toBeVisible();
  await expect(page.getByText(/Published on the website, so the content is locked/)).toBeVisible();
  const archive = await page.request.get("/newsletter");
  expect(await archive.text()).toContain("E2E Test Issue");
  const href = await page.getByRole("region", { name: "Publish" }).getByRole("link", { name: /View on website/ }).getAttribute("href");
  await page.goto(new URL(href!).pathname);
  await expect(page).toHaveURL(/\/newsletter\/issues\/\d+/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
