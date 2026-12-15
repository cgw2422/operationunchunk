// Usage: npm run setup:founder
//   Reads FOUNDER_EMAIL, FOUNDER_NAME, FOUNDER_TIMEZONE from env and prompts for the password
//   (or FOUNDER_PASSWORD for non-interactive use; unset it afterwards).
import "dotenv/config";
import readline from "node:readline/promises";
import { db } from "../src/lib/db";
import { createFounder, founderExists } from "../src/lib/founder";
import { seedBaseline } from "../src/lib/seed/baseline";
import { importPersonalPhotos } from "../src/lib/seed/photos";

async function main() {
  await ensureFounder();
  // Cody's own photos (Photos/) → media library, once. Never blocks startup.
  try {
    const r = await importPersonalPhotos(db, { log: (m) => console.log(m) });
    if (r.imported) console.log(`✔ Personal photos are in the media library (${r.imported}).`);
  } catch (e) {
    console.error("✖ Photo import failed (the site still starts):", (e as Error).message);
  }
}

async function ensureFounder() {
  await seedBaseline(db);
  if (await founderExists()) {
    console.log("A founder account already exists. Nothing to do.");
    if (process.env.FOUNDER_PASSWORD) console.warn("⚠ FOUNDER_PASSWORD is still set. It is no longer used — delete it from your variables.");
    return;
  }
  // Non-interactive (server startup): only act when the variables are provided.
  if (!process.stdin.isTTY || process.argv.includes("--from-env")) {
    if (!process.env.FOUNDER_EMAIL || !process.env.FOUNDER_PASSWORD) {
      console.log("No founder account yet. Set FOUNDER_EMAIL and FOUNDER_PASSWORD (and optionally FOUNDER_NAME, FOUNDER_TIMEZONE) and redeploy, or use /setup.");
      return;
    }
    await createFounder({
      email: process.env.FOUNDER_EMAIL,
      name: process.env.FOUNDER_NAME || "Cody Woods",
      password: process.env.FOUNDER_PASSWORD,
      timezone: process.env.FOUNDER_TIMEZONE || "America/Chicago",
    });
    console.log("✔ Founder account created from FOUNDER_EMAIL / FOUNDER_PASSWORD. Delete FOUNDER_PASSWORD from your variables now, then sign in and turn on two-factor authentication.");
    return;
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const email = process.env.FOUNDER_EMAIL || (await rl.question("Founder email: "));
  const name = process.env.FOUNDER_NAME || (await rl.question("Founder name: "));
  const timezone = process.env.FOUNDER_TIMEZONE || (await rl.question("Time zone (e.g. America/Chicago): ")) || "America/Chicago";
  const password = process.env.FOUNDER_PASSWORD || (await rl.question("Password (min 12 chars): "));
  rl.close();
  const u = await createFounder({ email, name, password, timezone });
  console.log(`✔ Founder account created for ${u.email}. Sign in at /login and enable two-factor authentication in Settings.`);
}

main()
  .catch((e) => {
    console.error("✖", e.message);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
