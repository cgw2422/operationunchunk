// Usage: npm run setup:founder
//   Reads FOUNDER_EMAIL, FOUNDER_NAME, FOUNDER_TIMEZONE from env and prompts for the password
//   (or FOUNDER_PASSWORD for non-interactive use; unset it afterwards).
import "dotenv/config";
import readline from "node:readline/promises";
import { db } from "../src/lib/db";
import { createFounder, founderExists } from "../src/lib/founder";
import { seedBaseline } from "../src/lib/seed/baseline";

async function main() {
  await seedBaseline(db);
  if (await founderExists()) {
    console.log("A founder account already exists. Nothing to do.");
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
