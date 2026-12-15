// Account recovery from a trusted shell (Railway shell or local). There is no email-based reset
// because no transactional email provider is configured yet.
//   npm run account:reset-password            (prompts)
//   add --disable-mfa to also turn off two-factor authentication for that account
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { db } from "../src/lib/db";
import { hashPassword, passwordProblem } from "../src/lib/auth/password";
import { revokeAllSessions } from "../src/lib/auth/core";

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const email = (process.env.RESET_EMAIL || (await rl.question("Account email: "))).trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email } });
  if (!user) throw new Error("No account with that email.");
  const password = process.env.RESET_PASSWORD || (await rl.question("New password (min 12 chars): "));
  rl.close();
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  const disableMfa = process.argv.includes("--disable-mfa");
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password), ...(disableMfa ? { mfaEnabled: false, mfaSecretEnc: null } : {}) } });
  await revokeAllSessions(user.id);
  await db.auditLog.create({ data: { actorId: null, action: "account.cli_password_reset", entityType: "User", entityId: user.id, metadata: { disableMfa } } });
  console.log(`✔ Password reset${disableMfa ? " and two-factor authentication disabled" : ""}. All sessions were signed out.`);
}
main().catch((e) => { console.error(`✖ ${e.message}`); process.exitCode = 1; }).finally(() => db.$disconnect());
