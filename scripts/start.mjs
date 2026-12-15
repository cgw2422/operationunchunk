// Production entrypoint: validate configuration, apply migrations, then start Next.js.
// Prints variable NAMES only — never values.
import { spawnSync, spawn } from "node:child_process";

const problems = [];
const v = (k) => (process.env[k] ?? "").trim();
const need = (k, check, hint) => { const val = v(k); if (!val) problems.push(`${k} is not set${hint ? ` — ${hint}` : ""}`); else if (check && !check(val)) problems.push(`${k} is invalid${hint ? ` — ${hint}` : ""}`); };

need("DATABASE_URL", (s) => /^postgres(ql)?:\/\//.test(s), "in Railway: Variables → Add Reference → Postgres → DATABASE_URL");
need("APP_URL", (s) => /^https?:\/\/[^/]+/.test(s), "your public site address, e.g. https://operationunchunk.com");
need("SESSION_SECRET", (s) => s.length >= 32, "at least 32 characters (openssl rand -base64 48)");
need("MEDIA_SIGNING_SECRET", (s) => s.length >= 32, "at least 32 characters (openssl rand -base64 48)");
need("ENCRYPTION_KEY", (s) => Buffer.from(s, "base64").length === 32, "exactly 32 bytes, base64 (openssl rand -base64 32)");
const driver = v("STORAGE_DRIVER") || "local";
if (driver === "s3") for (const k of ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) need(k, null, "required when STORAGE_DRIVER=s3");
else if (!["local", "s3"].includes(driver)) problems.push("STORAGE_DRIVER must be 'local' or 's3'");

if (problems.length) {
  console.error("\n✖ Operation Unchunk can't start — fix these service variables and redeploy:\n");
  for (const p of problems) console.error(`   • ${p}`);
  console.error("\n   See DEPLOYMENT.md (section 2) and .env.example.\n");
  process.exit(1);
}
if (driver === "local") console.warn(`⚠ STORAGE_DRIVER=local: uploads are stored in ${v("LOCAL_STORAGE_DIR") || "./storage"}. Attach a Railway volume there (or use s3), otherwise uploads are lost on every redeploy.`);
{
  const p = v("EMAIL_PROVIDER");
  const keyOk = (p === "resend" && v("RESEND_API_KEY")) || (p === "postmark" && v("POSTMARK_SERVER_TOKEN"));
  if (!p || !keyOk || !v("EMAIL_FROM")) console.warn("⚠ Transactional email is not configured (EMAIL_PROVIDER, EMAIL_FROM and RESEND_API_KEY or POSTMARK_SERVER_TOKEN): \"Forgot password\" can't send reset links. Use npm run account:reset-password meanwhile.");
}
if (!v("CRON_SECRET")) console.warn("⚠ CRON_SECRET is not set: scheduled publishing via /api/cron/jobs is disabled (npm run jobs:run still works).");

console.log("→ Applying database migrations…");
const m = spawnSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit" });
if (m.status !== 0) {
  console.error("✖ Database migrations failed (see above). Check that DATABASE_URL points at the Railway Postgres service and that it is online.");
  process.exit(m.status ?? 1);
}

// Baseline data (roles, categories, flags, KJV scripture, page shells, templates) + founder account
// from FOUNDER_EMAIL / FOUNDER_PASSWORD on first start. Idempotent; never blocks the site from starting.
console.log("→ Checking baseline data and owner account…");
const f = spawnSync("npx", ["tsx", "scripts/setup-founder.ts", "--from-env"], { stdio: "inherit" });
if (f.status !== 0) console.error("✖ Owner account setup failed (see above). The site will still start; fix the variables and redeploy.");

console.log("→ Starting web server…");
const port = v("PORT") || "3000";
const child = spawn("npx", ["next", "start", "-p", port, "-H", "0.0.0.0"], { stdio: "inherit" });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));
