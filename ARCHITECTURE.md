# Architecture

Operation Unchunk is one Next.js 16 application (App Router, React 19, TypeScript) backed by PostgreSQL through Prisma 7. Three surfaces share one codebase, one database and one permission model:

| Surface | Path (and optional host) | Audience |
| --- | --- | --- |
| Public website | `/` (operationunchunk.com) | Everyone |
| Personal tracking PWA | `/app` (`APP_HOST`, e.g. app.operationunchunk.com) | Signed-in users with `tracking.own` |
| Admin / CMS / newsletter | `/admin` (`ADMIN_HOST`, optional) | Signed-in users with admin permissions |

`src/proxy.ts` (Next 16's replacement for middleware) rewrites subdomains onto those paths and keeps `/app`, `/admin`, `/preview` and `/api` out of search engines. Security headers (CSP, HSTS, frame and referrer policies) are set in `next.config.ts`.

## Code layout

```
prisma/                 schema, migrations, baseline seed, dev-only seed
src/shared/             pure, client-safe logic: units, dates, calculations, permissions,
                        article blocks, newsletter block registry, artwork, chart SVG, nav
src/lib/                server-only modules
  auth/                 sessions, passwords (argon2id), TOTP MFA, guards
  tracking/             owner-scoped tracking operations and reports
  public/               the ONLY modules the public site reads from
  newsletter/           resolve (public data) → render (email HTML/text) → issues (lifecycle)
  integrations/beehiiv  verified Beehiiv API calls
  mission.ts            Complete Today's Mission: complete → draft → approve → publish
  cms.ts                articles, revisions, slugs/redirects, scheduling
  media.ts, storage.ts  image processing (EXIF/GPS stripped), local or S3 storage, signed URLs
  graphics.tsx          covers and social graphics (next/og)
src/app/(site)/         public pages
src/app/app/            tracking app
src/app/admin/          admin, CMS, newsletter designer, integrations
src/app/api/            media, account export, cron, health, admin lookups, newsletter signup
tests/                  unit, integration (test DB), Playwright E2E
```

## Data model highlights

* **Canonical units.** Weight in grams, water in ml, lengths in cm, distance in metres. Converted only for display, per user preference.
* **Local dates.** Each entry stores the user's local date (`YYYY-MM-DD`, saved as a UTC-midnight `DATE`). The time zone comes from the user's preferences, so "today" is always the user's day.
* **Multi-user from day one.** Every tracking row has `userId`. Every tracking query goes through `src/lib/tracking/*`, which always filters by the signed-in owner. Registration stays off behind the `public_registration` flag.

## Public/private separation (the core rule)

Raw tracking data never reaches public pages. Public pages read only:

* `PublishedOperation`: the public-safe operation summary (start and goal weight, units, show-weights flag).
* `PublishedDay`: a frozen, approved snapshot for a day (stats, meals and photo copies chosen by the owner). Revoking a day sets `revokedAt`.
* `PublicMilestone`, published `Article`s (`status = PUBLISHED`, `publishedAt <= now`, never dev seed in production), published `Video`s and `PUBLIC` media.

These rows exist only because the owner **approved** them in Complete Today's Mission. Approval freezes an `ApprovedPayload` and runs a `PublishingJob` immediately or at a scheduled time. The job creates public copies of the selected photos, upserts `PublishedDay`, `PublishedOperation` and `PublicMilestone`, and publishes the mission-log article. Unpublishing reverses each step and deletes the public photo copies.

The newsletter follows the same rule: `src/lib/newsletter/resolve.ts` resolves blocks from the public tables only, and private media is a hard blocker.

## Media

* Uploads are re-encoded with sharp, which also removes EXIF, GPS and camera metadata.
* Private media is served only through short-lived HMAC-signed URLs, and the server re-checks that the viewer is the owner.
* Making a photo public creates a separate public copy with `sourceId` set; revoking deletes that copy. A private storage key is never exposed.
* Storage is local disk (development, or a Railway volume) or any S3-compatible bucket.

## Auth and authorization

* Database sessions use an httpOnly, SameSite=Lax cookie (`ou_session`) with a 30-day sliding expiry.
* Passwords are hashed with argon2id. TOTP MFA is optional per user (strongly recommended for the founder).
* Login, contact, signup and other sensitive actions are rate-limited in the database.
* Permissions are set per role (`src/shared/permissions.ts`). The `admin` role deliberately lacks `tracking.own` and `content.approve_own`, so administrators cannot read anyone's private health or faith data.
* Every server action and route checks permissions on the server (`assertPermission`, `assertTracker`, `requirePermissionPage`).
* Sensitive changes are written to `AuditLog`, which records ids and counts, never health values.

## Content (CMS)

* Articles are block documents (`src/shared/blocks.ts`). Rich text is sanitized on save and again on render.
* Blocks can carry a semantic `role` (`biggestWin`, `gratitude` and so on). This is how newsletters import mission-log sections.
* Slugs are permanent once published. Changing one writes a `Redirect`, and redirect chains are flattened.
* Revisions are de-duplicated. Scheduling uses `PublishingJob`.

## Newsletter

1. **Designer.** `NewsletterDesigner.tsx` edits `NewsletterBlock[]` with drag-and-drop, undo/redo and autosave.
2. **Resolve.** Fills each block's `data` from public sources only. It returns *warnings* (block skipped) and *blockers* (an unpublished article, a non-public image, a disabled future block, a missing button link).
3. **Render.** `render.ts` produces email-safe HTML (600 px tables, inline CSS, no scripts) plus a plain-text version. Weight charts become PNGs at approval because email clients don't render SVG.
4. **Approve.** Stores an immutable snapshot (`snapshot`, `html`, `text`) through a conditional update. Edits are refused until the issue is reopened.
5. **Send.** The issue is copied into Beehiiv, or sent as a Beehiiv draft post when the flag-gated, plan-restricted API is enabled. It is marked **SENT** only after a person types `SENT`.

Issue numbers are `max + 1` with a retry on unique conflict, and are independent of operation day numbers. Only the newest never-approved draft can be deleted, so numbers stay sequential.

## Background jobs

`runDueJobs()` claims due `PublishingJob`s atomically (PENDING → RUNNING via `updateMany`). It recovers jobs stuck for more than 10 minutes and retries up to 5 times. It runs from:

* `POST /api/cron/jobs` with `Authorization: Bearer $CRON_SECRET`, or
* `npm run jobs:run`.

The same run retries pending Beehiiv subscription syncs.

## Analytics

First-party and cookieless. Each event records path, referrer host, UTM fields and a daily-rotating salted visitor hash. No IP addresses, no third-party trackers, and no events on `/app` or `/admin`.
