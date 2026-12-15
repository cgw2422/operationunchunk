// Test environment: ALWAYS a dedicated test database and test-only secrets.
const testDb = process.env.TEST_DATABASE_URL || "postgresql://unchunk:unchunk@localhost:5432/operationunchunk_test";
if (!/test/i.test(new URL(testDb).pathname)) throw new Error("Tests must use a database whose name contains 'test'.");
Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: testDb,
  APP_URL: "https://test.operationunchunk.local",
  SESSION_SECRET: "test-session-secret-test-session-secret-0000",
  ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  MEDIA_SIGNING_SECRET: "test-media-signing-secret-test-media-signing",
  STORAGE_DRIVER: "local",
  LOCAL_STORAGE_DIR: "./storage-test",
  CRON_SECRET: "test-cron-secret",
});
