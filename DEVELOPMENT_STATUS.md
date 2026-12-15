# Development Status

_Last updated: 2026-12-15_

## Summary

All six phases in `PROJECT_PLAN.md` are implemented. The **official branding** (from `operation-unchunk-brand-assets/`) is applied across the public site, the tracking app, the admin, the newsletter email and the cover generator.

A pre-launch functional and security audit was completed. **`AUDIT_REPORT.md` has the full feature-by-feature status**, the bugs found and fixed, the security tests, screenshots and launch blockers.

The platform runs end to end:

* the personal tracking PWA;
* approval-gated publishing to the public site;
* the CMS;
* the newsletter designer and approval workflow;
* covers and social graphics;
* password recovery (once an email provider is configured);
* admin tools and deployment configuration.

## Verification performed (2026-12-15)

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ clean |
| `npm test` (vitest: 8 files, 65 tests; unit plus integration against a test DB) | ✅ all pass |
| `npm run test:e2e`: desktop (1366×900) and mobile (Pixel 7) | ✅ 11 passed, 7 deliberately skipped (desktop-only flows), 0 failed |
| `npm run build` (production) | ✅ succeeds |
| Production server smoke test | ✅ public pages, health, brand assets, password pages 200; `/app` and `/admin` redirect to login; dev sample content 404 |
| Visual review | ✅ 16 requested views plus a responsive homepage set (360–1920 px) in `review/screenshots/`; no overflow or console errors |

The automated suites cover:

* **Mission workflow:** complete → choose → preview → approve → public pages show only approved data → unpublish → 404.
* **Newsletter workflow:** approval, locking and SENT confirmation; the dev sample issue can never be sent.
* **Tracking CRUD:** create, edit and delete for every tracking entry type, foods, habits and workouts.
* **Record-ID manipulation:** another user's weight, water, prayer, journal, habit, food, photo and export can't be reached by changing an id.
* **Roles:** the site admin can't see the founder's private data.
* **Private media:** signed URLs are bound to one file and expire.
* **Service worker:** caches only static assets.
* **Password recovery:** hashed, single-use, 30-minute tokens; no account enumeration; rate limits; sessions revoked.
* **Anonymous and forged requests**, security headers, sitemap and robots.

## Needs your action

> The live-site review of 2026-12-15 (`LIVE_REVIEW.md`) adds: turn off Cloudflare Web Analytics auto-injection, redirect `www` to the root domain, and test Beehiiv with your own address. Those items are listed there with steps.

1. **Photos.** Upload your hero photos (desktop and phone) and the "Why" photo in **Admin → Settings → Homepage**, and your founder, family and page-header photos in **Settings → Photos**. Until then the site shows branded landscape artwork. The mockups' placeholder people are not used.
2. **App icon source.** `ou-app-icon.png` is 222 px, so the 512 px PWA icons are upscaled. Add a 1024 px export of the icon and run `npm run brand:build`.
3. **Legal pages.** The Privacy Policy, Terms and Health Disclaimer are starting templates, flagged *needs legal review*. A qualified professional must review them before launch. The platform does **not** claim HIPAA compliance.
4. **Transactional email.** Set `EMAIL_PROVIDER`, `EMAIL_FROM` and the provider key (see `DEPLOYMENT.md`), then send yourself a reset link. **Password-reset delivery has not been tested with a real provider.**
5. **Beehiiv.**
   * The endpoints follow Beehiiv's official API reference. This environment could only reach those docs through search results, so confirm them against your account:
     * `POST /v2/publications/{publicationId}/subscriptions` ([Create subscription](https://developers.beehiiv.com/api-reference/subscriptions/create))
     * `GET /v2/publications/{publicationId}` (connection test)
     * `POST /v2/publications/{publicationId}/posts` ([Create post](https://developers.beehiiv.com/api-reference/posts/create))
   * Create post is **plan-restricted and asynchronous** ([Beehiiv help](https://beehiivhelp.zendesk.com/hc/en-us/articles/36759164012439-Using-the-Send-API-and-Create-post-endpoint)). It is behind the `beehiiv_post_creation` flag (off) and only ever creates a *draft*.
   * The integration has **not been tested against a live Beehiiv account**. It shows as "connected" only after **Test connection** succeeds.
   * Welcome emails are configured in Beehiiv itself. Copy the content from Admin → Newsletter → Welcome email.
6. **Founder setup.** Create the founder account (the `FOUNDER_*` variables, `/setup`, or `npm run setup:founder`) and turn on two-factor authentication.
7. **Domains, cron, backups and monitoring.** See `DEPLOYMENT.md` §2, §4 and §6.

## Known limitations / not built (by design or pending decisions)

* **Password-reset email needs a provider.** Until `EMAIL_PROVIDER` is set, the forgot-password page says so, and recovery is `npm run account:reset-password` from a trusted shell.
* **Email-client testing.** The newsletter HTML is email-safe but hasn't been tested in real inboxes. Send a Beehiiv test email before the first issue.
* **No shop, paid membership, community, or public registration.** These are behind feature flags that are off. The shop and premium flags are locked off in the UI, and no billing code exists.
* **No barcode scanning, AI food logging or wearables.** These are modelled as future entitlements only.
* **Video statistics** are never fetched. Optional view counts are entered by hand with an "as of" date.
* **Newsletter open/click stats** appear only when Beehiiv is connected. The app stores no invented numbers.
* **Railway config** (`railway.json`) follows Railway's config-as-code format. Double-check field names against current Railway docs on first deploy.

## Repository map of key docs

* `AUDIT_REPORT.md`: branding and pre-launch audit: statuses, bugs, security, tests, screenshots, launch blockers
* `review/screenshots/`: visual review
* `PROJECT_PLAN.md`: scope and phases
* `ARCHITECTURE.md`: how it fits together, and the public/private separation
* `DEPLOYMENT.md`: Railway, environment, first-run, cron, backups, local dev, tests
* `USER_GUIDE.md`: day-to-day use
* `.env.example`: every environment variable, no secrets
