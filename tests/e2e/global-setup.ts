// Resets the TEST database and creates a test founder. Refuses to run against anything that
// doesn't look like a test database.
import { execSync } from "node:child_process";
import pg from "pg";

export const FOUNDER = { email: "e2e-founder@example.test", password: "e2e-password-123456", name: "Test Founder" };
/** Site admin WITHOUT personal-tracking permissions, used to prove admins can't see private data. */
export const ADMIN = { email: "e2e-admin@example.test", password: "e2e-admin-password-1234" };

export default async function globalSetup() {
  const url = process.env.TEST_DATABASE_URL || "postgresql://unchunk:unchunk@localhost:5432/operationunchunk_test";
  if (!/test/i.test(new URL(url).pathname)) throw new Error("E2E must run against a database whose name contains 'test'.");
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "inherit" });
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  const { rows } = await c.query(`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations'`);
  if (rows.length) await c.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await c.end();
  execSync("npx tsx scripts/setup-founder.ts", { env: { ...process.env, DATABASE_URL: url, FOUNDER_EMAIL: FOUNDER.email, FOUNDER_PASSWORD: FOUNDER.password, FOUNDER_NAME: FOUNDER.name, FOUNDER_TIMEZONE: "America/Chicago" }, stdio: "inherit" });
  execSync(`npx tsx tests/e2e/create-user.ts ${ADMIN.email} ${ADMIN.password} admin`, { env: { ...process.env, DATABASE_URL: url }, stdio: "inherit" });
}
