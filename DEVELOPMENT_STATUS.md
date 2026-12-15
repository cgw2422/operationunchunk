# Development Status

_Last updated: 2026-12-15_

## Summary

All six phases in `PROJECT_PLAN.md` are implemented. The platform runs end to end:

* the personal tracking PWA,
* approval-gated publishing to the public site,
* the CMS,
* the newsletter designer and approval workflow,
* covers and social graphics,
* admin tools and deployment configuration.

Several items below **need your input or verification before launch**.

## Verification performed

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ clean |
| `npm test` (vitest: 5 files, 27 tests; unit + integration against a test DB) | ✅ all pass |
| `npm run test:e2e`: desktop (1366×900) and mobile (Pixel 7) | ✅ 6 passed (the publishing and newsletter flows run once, on desktop) |
| `npm run build` (production) | ✅ succeeds |
| Production server smoke test | ✅ `/`, `/api/health`, `/progress`, `/newsletter` return 200; `/app` and `/admin` redirect to login; dev sample articles return 404 |

The E2E suite covers:

* **Empty public state:** the public site shows nothing private before anything is published.
* **Mission workflow:** set up an operation, log weight, water and food, complete the day, choose public fields, generate the mission log, then preview.
  * Approval is refused without the review confirmation.
  * Once approved, the public article, homepage and daily logs show **only** the approved data.
  * Anonymous `/app` redirects to login, and the data-export API returns 401.
  * Unpublishing takes the article down (404).
* **Newsletter workflow:** create, edit, preview with checks, approve (requires the confirmation), and the issue locks.
  * It does not appear publicly before SENT, and a wrong confirmation is refused.
  * After the SENT confirmation it appears in the public archive.
* **Navigation:** every nav item resolves, with no horizontal overflow, on both viewports.

## Needs your action

1. **Brand artwork.** The brand reference images and logo were **not attached** to the brief, so none were used.
   * The site uses the brand colours and fonts, plus generated vintage mountain/pine/sunrise SVG artwork.
   * Logo, hero photo and other imagery are upload slots in **Admin → Settings**.
   * The PWA icons (`public/icons/`) are a temporary "OU" emblem. Replace them with approved artwork.
   * No generated image is presented as a photo of your family.
2. **Legal pages.** The Privacy Policy, Terms and Health Disclaimer are starting templates, flagged *needs legal review*. A qualified professional must review them before launch. The platform does **not** claim HIPAA compliance.
3. **Beehiiv.**
   * The endpoints used were checked against Beehiiv's official API reference. This environment could only reach those docs through search results, so confirm them against your account:
     * `POST /v2/publications/{publicationId}/subscriptions` ([Create subscription](https://developers.beehiiv.com/api-reference/subscriptions/create))
     * `GET /v2/publications/{publicationId}` (connection test)
     * `POST /v2/publications/{publicationId}/posts` ([Create post](https://developers.beehiiv.com/api-reference/posts/create))
   * Create post is **plan-restricted and asynchronous** ([Beehiiv help](https://beehiivhelp.zendesk.com/hc/en-us/articles/36759164012439-Using-the-Send-API-and-Create-post-endpoint)). It is behind the `beehiiv_post_creation` flag (off) and only ever creates a *draft*.
   * The integration has **not been tested against a live Beehiiv account**. It shows as "connected" only after **Test connection** succeeds.
   * Welcome emails are configured in Beehiiv itself. Copy the content from Admin → Newsletter → Welcome email.
4. **Founder setup.** Create the founder account (`/setup` or `npm run setup:founder`) and turn on two-factor authentication.
5. **Scheduled jobs.** Configure the Railway cron (see `DEPLOYMENT.md`), or scheduled publishing won't run.

## Known limitations / not built (by design or pending decisions)

* **No transactional email.** There is no email-based password reset yet. Recovery is `npm run account:reset-password` from a trusted shell.
* **No shop, paid membership, community, or public registration.** These are behind feature flags that are off. The shop and premium flags are locked off in the UI, and no billing code exists.
* **No barcode scanning, AI food logging or wearables.** These are modelled as future entitlements only.
* **Video statistics** are never fetched. Optional view counts are entered by hand with an "as of" date.
* **Newsletter open/click stats** appear only when Beehiiv is connected. The app stores no invented numbers.
* **Railway config** (`railway.json`) follows Railway's config-as-code format. Double-check field names against current Railway docs on first deploy.

## Repository map of key docs

* `PROJECT_PLAN.md`: scope and phases
* `ARCHITECTURE.md`: how it fits together, and the public/private separation
* `DEPLOYMENT.md`: Railway, environment, first-run, cron, backups, local dev, tests
* `USER_GUIDE.md`: day-to-day use
* `.env.example`: every environment variable, no secrets
