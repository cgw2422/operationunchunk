import { execSync } from "node:child_process";
import { db } from "@/lib/db";
import { seedBaseline } from "@/lib/seed/baseline";
import { createFounder } from "@/lib/founder";

let migrated = false;
export async function resetDb() {
  if (!/test/i.test(new URL(process.env.DATABASE_URL!).pathname)) throw new Error("Refusing to reset a non-test database.");
  if (!migrated) { execSync("npx prisma migrate deploy", { env: process.env, stdio: "ignore" }); migrated = true; }
  const rows = await db.$queryRawUnsafe<{ tablename: string }[]>(`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations'`);
  if (rows.length) await db.$executeRawUnsafe(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await seedBaseline(db);
  return createFounder({ email: "founder@example.test", name: "Test Founder", password: "integration-password-123" });
}
