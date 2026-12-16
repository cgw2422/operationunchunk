import { defineConfig, devices } from "@playwright/test";

// E2E runs against a dedicated test database (TEST_DATABASE_URL), never the dev or production DB.
const port = Number(process.env.E2E_PORT || 3100);
// Use a pre-installed Chromium when provided (e.g. CI images with a pinned browser).
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
const testDb = process.env.TEST_DATABASE_URL || "postgresql://unchunk:unchunk@localhost:5432/operationunchunk_test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${port}`, trace: "off", screenshot: "only-on-failure", launchOptions: { executablePath } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [{
    // Mock Beehiiv API: the app talks to this instead of Beehiiv during E2E.
    command: "npx tsx tests/e2e/mock-beehiiv.ts",
    url: "http://127.0.0.1:3199/_health",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  }, {
    command: `npx next dev -p ${port}`,
    url: `http://localhost:${port}/offline.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { DATABASE_URL: testDb, APP_URL: `http://localhost:${port}`, LOCAL_STORAGE_DIR: "./storage-test", STORAGE_DRIVER: "local", SETUP_TOKEN: "e2e-setup-token", CRON_SECRET: "e2e-cron-secret", BEEHIIV_API_BASE: "http://127.0.0.1:3199/v2", BEEHIIV_API_KEY: "e2e-beehiiv-key", BEEHIIV_PUBLICATION_ID: "pub_00000000-0000-4000-8000-000000000001", TIKTOK_AUTH_BASE: "http://127.0.0.1:3199", TIKTOK_API_BASE: "http://127.0.0.1:3199", TIKTOK_CLIENT_KEY: "", TIKTOK_CLIENT_SECRET: "" },
  }],
});
