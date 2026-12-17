# Deployment (Railway)

The app ships as a Docker image (`Dockerfile`). Railway's settings are in `railway.json`: Dockerfile builder, health check on `/api/health`, and restart on failure. The container runs `prisma migrate deploy` before it starts, so database migrations are applied automatically.

> Before going live, check `railway.json` against Railway's current config-as-code docs. Field names can change.

## 1. Create the services

1. **PostgreSQL:** add Railway's Postgres plugin. Its `DATABASE_URL` becomes available as a reference variable.
2. **Web service:** deploy from this GitHub repository. Railway detects `railway.json` and builds the Dockerfile.
3. **Media storage (pick one):**
   * **S3-compatible bucket (recommended).** Cloudflare R2, AWS S3, or a Railway bucket. Set `STORAGE_DRIVER=s3` and the `S3_*` variables. The bucket must be **private**: the app serves every file itself, after its own permission checks.
   * **Railway volume.** Mount it at `/app/storage` and set `STORAGE_DRIVER=local` and `LOCAL_STORAGE_DIR=/app/storage`.

## 2. Environment variables (web service)

See `.env.example` for the full list. Minimum:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `APP_URL` | `https://operationunchunk.com` |
| `SESSION_SECRET` | `openssl rand -base64 48` |
| `MEDIA_SIGNING_SECRET` | `openssl rand -base64 48` |
| `ENCRYPTION_KEY` | `openssl rand -base64 32` (exactly 32 bytes; **keep it safe**, it decrypts the stored Beehiiv key) |
| `CRON_SECRET` | `openssl rand -base64 24` |
| `SETUP_TOKEN` | `openssl rand -base64 24` (only needed until the founder account exists) |
| `STORAGE_DRIVER` + storage vars | see above |

### Domains and HTTPS (root, `app.` and `admin.`)

One web service serves all three hostnames:

| Domain | What it shows |
| --- | --- |
| `operationunchunk.com` | Public website |
| `app.operationunchunk.com` | Tracking app (internally `/app`) |
| `admin.operationunchunk.com` | Admin (internally `/admin`) |

1. In the web service, open **Settings → Networking → Custom domains** and add all three. Railway shows the DNS record for each.
2. Create those records at your DNS provider. Railway issues and renews HTTPS certificates automatically once DNS resolves. HSTS is already sent by the app.
3. Set these variables:
   * `APP_URL=https://operationunchunk.com`
   * `APP_HOST=app.operationunchunk.com`
   * `ADMIN_HOST=admin.operationunchunk.com`
   * `COOKIE_DOMAIN=.operationunchunk.com` (one sign-in works on all three hosts)
   * `ACCOUNT_URL=https://app.operationunchunk.com` (optional: links in account emails then open on the app host)

**`www`.** `www.operationunchunk.com` currently answers with Railway's 404 page because it isn't attached to the service. Recommended: create a Cloudflare **Redirect Rule**: hostname equals `www.operationunchunk.com` → 301 to `https://operationunchunk.com${path}` (keep query string). Keep a proxied (orange-cloud) DNS record for `www` so the rule can run. Adding `www` to Railway instead would serve a duplicate copy of the site; the canonical tags point at the root domain, but a redirect is cleaner.

**Subdomains not live yet.** As of the 2026-12-15 live review, `app.` and `admin.` have no DNS records. The app and admin still work at `operationunchunk.com/app` and `/admin`. Add the records only when you want the separate hostnames.

**Cloudflare.** The domain is proxied through Cloudflare, which had **Web Analytics automatic injection** turned on. The injected beacon script is blocked by the site's Content Security Policy (it shows as a console error on every page), and it would contradict the privacy policy's "no third-party analytics" statement. Turn it off: Cloudflare dashboard → **Analytics & Logs → Web Analytics** → the site → **Manage site** → disable **automatic setup** (or delete the site entry). Don't loosen the CSP to let it load. Also leave Rocket Loader and email obfuscation off; both rewrite pages and conflict with the CSP.

**Founder-only first.** You can launch just the app: add only `app.operationunchunk.com` and set `APP_HOST`. Leave the root domain until the public site is ready.

### Transactional email (password reset)

"Forgot password?" emails a one-time link that is valid for 30 minutes. It needs one provider:

| Variable | Value |
| --- | --- |
| `EMAIL_PROVIDER` | `resend` or `postmark` |
| `EMAIL_FROM` | e.g. `Operation Unchunk <no-reply@operationunchunk.com>`. The domain must be verified with the provider. |
| `RESEND_API_KEY` | from resend.com → API Keys (if `resend`) |
| `POSTMARK_SERVER_TOKEN` | from Postmark → Server → API Tokens (if `postmark`) |

Set up the provider:

1. Create an account with the provider.
2. Add `operationunchunk.com` as a sending domain, and add the SPF, DKIM (and, for Postmark, Return-Path) DNS records it lists. Wait for verification.
3. Set the variables above and redeploy. The startup log stops warning that email isn't configured.

Then **test it.** Open `/forgot-password`, request a link for your own account, and confirm the email arrives and the link works. Check spam as well.

* A provider accepting a message is **not** proof of delivery. Only a received email is.
* Until this is done, the forgot-password page says email isn't set up, and recovery is `npm run account:reset-password` in a Railway shell.

Beehiiv credentials go in Railway variables `BEEHIIV_API_KEY` and `BEEHIIV_PUBLICATION_ID` (server-only; never sent to the browser). A key saved in Admin → Integrations is used only when these are empty.

TikTok video sync (optional) needs `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET` from a TikTok developer app with Login Kit + Display API (scopes `user.info.basic,video.list`, redirect URI `<APP_URL>/api/tiktok/callback`, sandbox mode with your own account as target user). Then Admin → Videos → Connect TikTok. Access tokens are stored encrypted with `ENCRYPTION_KEY`. Copied cover images live in the media storage volume (`/app/storage`).

### If the deployment shows "Crashed"

Open the deployment's **Deploy Logs**. On start, the app checks its configuration and lists every missing or invalid variable by name, for example `DATABASE_URL is not set`. It never prints values.

The usual fix is to add the variables in the table above, then redeploy. For the database: **Variables → New Variable → Add Reference → Postgres → `DATABASE_URL`**.

## 3. First deploy

1. Deploy. The health check passes once the database is reachable.
2. Seed the baseline data: roles, categories, feature flags (all off), the KJV scripture library, page shells and the newsletter templates. Run it in a Railway shell:
   ```bash
   npm run db:seed
   ```
3. Create the founder account. The simplest way is to set `FOUNDER_EMAIL`, `FOUNDER_PASSWORD` (12+ characters) and optionally `FOUNDER_NAME` and `FOUNDER_TIMEZONE` on the service before deploying. The first start creates the account and seeds baseline data. **Then delete `FOUNDER_PASSWORD`.** Alternatively:
   * open `https://operationunchunk.com/setup` and enter `SETUP_TOKEN`, or
   * in a Railway shell, run:
     ```bash
     npm run setup:founder
     ```
     It prompts for email, name, time zone and password.
4. Sign in, open **Settings → Security**, and **turn on two-factor authentication**.
5. Remove `SETUP_TOKEN`. `/setup` refuses to run once a founder exists, regardless.

### Health tracking release (migrations `20261217010000_health_tracking`, `20261217020000_water_presets`)
Both run automatically on start (`prisma migrate deploy`) and only add things: ketones, the public-readings table, fasting, sync receipts, structured journal fields and milestone rule keys. The first migration copies the numbers from missions you've **already published** into the public dashboard, so nothing that was public disappears and nothing private is added. The second changes the water quick-add defaults to 8/12/16/20/32 oz only for anyone who never changed them. No new environment variables are needed.

After deploying: enter the operation numbers (Operation → Edit), height (Settings), then choose visibility and approve readings at `/app/share`. The installed app's start page changed to `/launch`; on phones that installed it earlier, remove and re-add the home-screen icon to pick up the new start page and splash screen.

**Never** run `npm run db:seed:dev` in production. It refuses `NODE_ENV=production` and non-local databases, and its content is hidden publicly in production anyway.

## 4. Scheduled jobs (required for scheduled publishing)

Scheduled mission logs and articles publish when the job runner runs. Create a Railway **Cron** service (same repo and image), with:

* Schedule: `*/5 * * * *`
* Start command: `npm run jobs:run`
* The same `DATABASE_URL` and secrets as the web service.

An alternative is any external scheduler that calls the web service:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://operationunchunk.com/api/cron/jobs
```

Admin → Scheduled jobs shows failed or retrying jobs.

## 5. Beehiiv

Set `BEEHIIV_API_KEY` and `BEEHIIV_PUBLICATION_ID` (`pub_…`) in Railway → Variables, redeploy, then in **System → Integrations** press **Test Connection** and **Check draft support**. Newsletter signups are always stored locally first and synced to Beehiiv; failed syncs retry on every job run, and the job also refreshes subscriber statuses from Beehiiv.

Creating posts through Beehiiv's API is beta and Enterprise-only according to Beehiiv. If your plan doesn't include it, the check says so and the newsletter's manual export (copy HTML) still works.

## 6. Backups, monitoring and operations

**Backups.**

* Enable **Railway Postgres backups** (database service → Backups), or schedule `pg_dump` to a private bucket.
* Test a restore once.
* Back up the media bucket (bucket versioning or replication) or the Railway volume.

**Monitoring.**

* `GET /api/health` returns `{"status":"ok"}`, or 503 when the database is unreachable. Railway already uses it as the deploy health check.
* Add an external uptime monitor (any HTTP monitor) on `https://operationunchunk.com/api/health`, and on the app host if you use it.
* Turn on Railway's deploy-failure and crash notifications.
* Check **Admin → Scheduled jobs** for failed jobs, and **Admin → Audit log** for sign-ins and sensitive changes.

**Operations.**

* Rotating `ENCRYPTION_KEY` makes the stored Beehiiv key unreadable. Re-enter the key in Admin → Integrations afterwards.
* Logs never contain health values, passwords, tokens or full email addresses. Keep it that way when adding logging.

## 7. Brand assets

The original approved files live in `operation-unchunk-brand-assets/` and are never modified. The processed versions in `public/brand/`, `public/icons/`, `public/email/` and `public/favicon.ico` are committed.

* If you replace an original (for example a higher-resolution app icon), run `npm run brand:build`.
* Then bump `VERSION` in `public/sw.js`, so installed apps fetch the new icons.

## Local development

```bash
cp .env.example .env
```
Fill in local values, then:

```bash
npm install
```
```bash
npm run db:migrate
```
```bash
npm run db:seed
```
```bash
npm run setup:founder
```
```bash
npm run db:seed:dev
```
`db:seed:dev` is optional. It adds clearly labelled sample articles and a sample newsletter issue for local use. All are flagged as development content: hidden publicly in production, never sendable, and never allowed into a real issue. Then start the server:

```bash
npm run dev
```

## Tests

```bash
npm run typecheck
```
```bash
npm test
```
`npm test` runs unit and integration tests and needs `TEST_DATABASE_URL`; the database name must contain "test".

```bash
npm run test:e2e
```
The Playwright suite runs desktop and mobile projects against a fresh test database on port 3100.
