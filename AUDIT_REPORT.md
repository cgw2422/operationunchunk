# Audit Report: Official Branding & Pre-Launch Audit

_Date: 2026-12-15 · Branch: `claude/admiring-rubin-33fp4d`_

This report covers two things:

* applying the official brand assets in `operation-unchunk-brand-assets/`;
* the functional and security audit that followed.

Every status below was checked in a running browser, by an automated test, or both. Anything that needs an outside service says so, and nothing in this report claims an integration works when it hasn't been tested.

---

## 1. Feature status

Statuses:

* **Fully implemented and tested**
* **Requires external configuration**
* **Partially implemented**
* **Not implemented**
* **Intentionally deferred**

| Area | Feature | Status | How it was verified |
| --- | --- | --- | --- |
| Brand | Transparent logos (cream background removed, originals kept), WebP/PNG responsive sizes | Fully implemented and tested | `npm run brand:build`; inspected on light and dark backgrounds |
| Brand | Favicons (ICO 16/32/48, PNG), Apple touch icon, PWA 192/512, maskable 192/512 | Fully implemented and tested | Production smoke test (200s); manifest check |
| Brand | Default social image = the 1200×630 publication thumbnail, unchanged | Fully implemented and tested | `og:image` checked on the production server |
| Brand | Per-article Open Graph image (falls back to the featured image, then the default) | Fully implemented; partly tested | Fallback to the default image is verified. **A custom per-article image has not been exercised with a real upload yet.** |
| Public site | Homepage rebuilt from the desktop and mobile mockups in real HTML/CSS | Fully implemented and tested | Screenshots at 360–1920 px, no overflow or console errors; side-by-side mockup comparison |
| Public site | Editable hero photo slots (desktop and phone), "Why" photo slot, branded landscape art by default | Requires external configuration | Slots work; **your photos still need to be uploaded** in Admin → Settings |
| Public site | Mission at a Glance, latest mission log and progress from approved data only | Fully implemented and tested | E2E plus a manual publish → verify → unpublish run |
| Public site | Inner pages, header, mobile menu and footer re-branded | Fully implemented and tested | Screenshots; E2E navigation on desktop and mobile |
| Tracking app | Logging for every entry type, foods, habits and workouts: create, edit, delete | Fully implemented and tested | `tracking-crud.test.ts` (16 tests) |
| Tracking app | Dashboard, Quick Log, nutrition and faith screens, branded with plain forms | Fully implemented and tested | Screenshots (desktop and phone) |
| Tracking app | Complete Today's Mission: complete → choose → preview → approve → publish → unpublish | Fully implemented and tested | E2E `mission.spec.ts` plus a manual run |
| Tracking app | "Enter once, use everywhere": a logged weight flows to dashboard, mission, public site, newsletter and covers after approval | Fully implemented and tested | E2E, manual run, newsletter tests |
| Admin | Branded admin, dashboard, article editor | Fully implemented and tested | Screenshots; existing E2E |
| Newsletter | Designer, checks, approval, locking, SENT confirmation | Fully implemented and tested | E2E `newsletter.spec.ts`; `newsletter.test.ts` |
| Newsletter | Email-safe branded template (600 px tables, inline CSS, hosted PNG logo) | Fully implemented and tested | Render unit tests, desktop/mobile preview; **not tested in real inboxes or Litmus** |
| Newsletter | Development-only sample issue | Fully implemented and tested | `npm run db:seed:dev` creates issue "[Sample] …", flagged `isDevSeed`; tests show it can't be sent or marked sent in production |
| Covers | Cover generator based on the publication thumbnail, exactly 1200×630 | Fully implemented and tested | Rendered and measured: art, thumbnail and bone backgrounds |
| Covers | Configurable issue, date, headline, subtitle, photo, logo, background and scripture reference | Fully implemented and tested | Manual check in Admin → Social graphics |
| Covers | Saved cover templates; covers saved to the media library | Fully implemented and tested | Browser run: save → reload → apply → delete |
| Accounts | Password recovery: emailed link, 30-minute single-use token, sessions revoked | Requires external configuration | 8 integration tests and E2E using a test outbox. **No real email has been sent.** Delivery is unverified until a provider is configured and tested. |
| Integrations | Beehiiv subscriptions, connection test, optional draft posts | Requires external configuration | Unchanged; **not tested against a live Beehiiv account** (see §7) |
| Deployment | Root domain plus `app.` and `admin.` subdomains, health check, HTTPS | Requires external configuration | Proxy host routing in code; Railway domains and DNS must be added |
| Deployment | Backups and uptime monitoring | Requires external configuration | Documented in `DEPLOYMENT.md`; must be enabled in Railway or a monitor service |
| Legal | Privacy policy, terms, health disclaimer | Partially implemented | Templates only, flagged for professional review; no HIPAA claim |
| Deferred | Shop / Unchunk Supply Co., paid memberships, premium billing, public tracking registration, community | Intentionally deferred | Flags off; shop and premium are locked off in the UI; no billing code |
| Future | Barcode scanning, AI food logging, wearables, automatic video statistics | Not implemented | Modelled only as future entitlements |

---

## 2. Branding changes

* **Assets.** The pipeline `scripts/build-brand-assets.ts` (`npm run brand:build`) reads the originals, which are never modified.
  * **Background removal.** The cream background is flood-filled from the image border, and edge pixels are colour-corrected. The cream lettering *inside* the logos stays intact.
  * **Output.** Assets are trimmed and exported as WebP and PNG at several widths to `public/brand/`.
* **Icons.** Generated from `ou-app-icon.png`:
  * `favicon.ico` (16/32/48) and PNG favicons;
  * a 180 px Apple touch icon;
  * 192/512 "any" icons and 192/512 maskable icons, with the mark kept inside the safe zone.
  * The temporary "OU" SVG icon was removed.
* **Public site.**
  * **Header:** paper header with the shield logo, upright condensed nav, orange "Follow My Journey" button, and a torn-paper edge.
  * **Hero:** full-bleed. It uses your photo if one is uploaded; otherwise a dusk mountain landscape, with a separate phone crop.
  * **Homepage sections:**
    * "Mission at a Glance" plate overlapping the hero;
    * Faith, Family and Health pillars in green, charcoal and orange;
    * "Why Behind the Weight" band with the cross landscape and a KJV verse;
    * "Latest Mission Log" brush plate and polaroid;
    * Latest Videos with no view counts;
    * Daily Unchunk signup band.
  * **Footer:** forest-silhouette footer with the slogan.
* **App and admin.** App header with the OU icon and wordmark; circular badge in the admin. Forms and tracking screens stay plain for fast, one-handed entry.
* **Email.** Hosted transparent shield logo (`/email/logo.png`) in the header of the email-safe template.
* **Metadata.** Favicon, Apple icon, manifest, default OG/Twitter image (the thumbnail), per-article and per-issue OG images, and a corrected page-title template.
* **Placeholder people.** The people in the mockups are **not used anywhere**. No generated image is presented as a photo of your family.

---

## 3. Bugs found and fixed during this work

| # | Bug | Fix |
| --- | --- | --- |
| 1 | Dev-sample articles could be pulled into a real newsletter issue, and a sample issue could be sent to Beehiiv or marked SENT | Blockers in `resolve.ts`; guards in `sendDraftToBeehiiv` and `confirmSent`; tests added |
| 2 | Production build failed: `/reset-password` was prerendered and queried the database at build time (Railway builds have no database) | Page renders on demand |
| 3 | Hydration mismatch in the newsletter designer and article editor (drag-and-drop ids differed between server and browser) | Stable `DndContext` ids |
| 4 | Homepage glance bar wrapped "lb" onto a second line once real numbers were published | Units kept on the number's line |
| 5 | Email field in the Daily Unchunk band was clipped on wide screens | Column widths rebalanced; shorter placeholder |
| 6 | Header logo overlapped the dark hero; 1024 px layout overflowed (pillars, signup copy) | Header height and logo resized; wide layouts start at 1280 px |
| 7 | Footer slogan wrapped at 375 px | `nowrap`, sized rules |
| 8 | Page titles repeated the site name | `title.absolute` / template |
| 9 | Maskable and Apple icons cropped the "OU" mark | Full tile flattened onto the sampled green |
| 10 | Reset page lost its token in development (React effects run twice) | One-time read guard |
| 11 | Next.js warning about `scroll-behavior: smooth` | `data-scroll-behavior` on `<html>` |
| 12 | Password pages weren't sent with `noindex` / `no-store` headers | Added to the private-area rule in `src/proxy.ts` |

---

## 4. Security review

Automated tests now cover these scenarios.

**Record-ID manipulation (`security.test.ts`).** Another user's records can't be read, edited or deleted by changing an id. This covers:

* weight, water, prayer and journal entries;
* habits, food entries and progress photos;
* the account export.

**Role separation.**

* The site admin role has no `tracking.own` permission.
* E2E confirms an admin can't open `/app`, and the admin's export contains none of the founder's data.

**Private media.**

* Signed URLs are bound to one media id and expire.
* Unknown or unsigned media returns 404.
* Uploads are re-encoded, which removes EXIF and GPS data.

**Development content.** Sample articles and issues are excluded from every public query in production, and a production smoke test confirmed the sample article returns 404.

**PWA cache.**

* The service worker caches only static assets (`/_next/static`, `/icons`, `/brand`).
* Pages and API responses always go to the network.
* A static test checks this.

**Anonymous and forged requests (`security.spec.ts`).**

* Private pages redirect to sign-in.
* Private APIs return 401/403.
* Cron requires its secret.
* Preview requires sign-in.

**Headers and robots.**

* CSP, HSTS, frame and referrer policies are set.
* Private areas, previews and password pages are excluded from the sitemap and robots, and sent with `noindex` and `no-store`.

**Password recovery.**

* Only a SHA-256 hash of the token is stored.
* The token travels in the URL fragment, so it never reaches server logs or `Referer` headers, and the page removes it from the address bar.
* Tokens expire after 30 minutes and work once.
* Requesting a new link invalidates the old one.
* Resetting signs out every session.
* The response is identical whether or not an email is registered.
* Rate limits apply per IP and per email, and suspended accounts get no email.

**Logs and audit.**

* Audit entries record ids and counts, never health values, tokens or full email addresses.
* Startup errors name missing variables, never values.

Not done and still recommended before a public launch: an independent penetration test and a dependency audit in CI.

---

## 5. Test results (final run, this commit)

| Check | Result |
| --- | --- |
| `npm run typecheck` | ✅ clean |
| `npm test` (vitest) | ✅ **8 files, 65 tests passed** (see breakdown below) |
| `npm run test:e2e` (Playwright, desktop 1366×900 and mobile Pixel 7) | ✅ **11 passed, 7 skipped, 0 failed.** The skips are deliberate: publishing, newsletter and security flows run once, on desktop. |
| `npm run build` (production) | ✅ succeeds (after fix #2) |
| Production server smoke test | ✅ see below |
| Manual browser checks | ✅ see below |

Vitest breakdown:

* unit: calculations 5, content safety 4, newsletter render 7, units/dates 5;
* integration: newsletter 7, password reset 8, security 13, tracking CRUD 16.

Production smoke test:

* `/`, `/api/health`, `/progress`, `/forgot-password`, `/reset-password`, brand files, favicon, manifest and `sw.js` all return 200.
* `/app` and `/admin` redirect to sign-in.
* The sample article returns 404.

Manual browser checks:

* Homepage at 360, 375, 390, 414, 768, 1024, 1280, 1366, 1440 and 1920 px: no horizontal overflow and no console errors.
* All 16 requested views: no console errors.

---

## 6. Screenshots

All are in `review/screenshots/` and were captured from the running app.

| Folder | Contents |
| --- | --- |
| `00-mockup-comparison/` | Side by side: supplied desktop and mobile mockups (left) vs. the built homepage (right) |
| `01-public/` | Desktop and mobile homepage, desktop and mobile article, desktop and mobile progress page |
| `02-tracking/` | Dashboard (desktop and mobile), **mobile Quick Log**, nutrition, faith, **Complete Today's Mission** (desktop and mobile) |
| `03-admin/` | Admin dashboard, article editor, newsletter designer, **newsletter desktop and mobile preview**, cover generator |
| `04-auth/` | Login (desktop and mobile) |
| `05-workflow-verification-dev-test-data/` | Homepage, mission-log article and progress page **after** a real approve → publish on the development database |
| `06-responsive-homepage/` | Homepage at the nine required widths |

> **About the numbers in the screenshots.** The tracking, mission and `05-…` screenshots use **development test entries** (weight 276.4 lb, "Development Test Day"). They are not your data and are not on any public site. The test day was unpublished after capture.
>
> The `01-public` homepage shows the real launch state: no numbers until you publish your first update.

**Mockup comparison notes.** The structure, order, colours, type, badges and brush/tape details match. Intentional differences:

* Your photographs replace the mockup's AI placeholder people. Branded landscape art is shown until you upload photos.
* No view counts or invented stats appear.
* The phone layout gives text and form fields more room than the mockup's compressed artwork, for readability and touch targets.

---

## 7. Remaining limitations

* **App icon resolution.** `ou-app-icon.png` is only 222×215 px, so the 512 px PWA icons are upscaled and slightly soft. Supply a 1024 px export of the icon and run `npm run brand:build`.
* **Primary logo background.** The tagline ribbon in `primary-logo.png` keeps its cream fill by design, so that logo is used on light backgrounds only. The shield badge is used on dark ones.
* **Email clients.** The newsletter HTML follows email-safe patterns but hasn't been tested in Outlook, Gmail or Apple Mail. Send a Beehiiv test email before the first issue.
* **Beehiiv.** Endpoints follow Beehiiv's published API reference but have **not been called against a live account**. Post creation is plan-restricted and behind a flag (off).
* **Password-reset email.** The code is tested with a captured outbox, but **no message has been delivered through Resend or Postmark**. Until a provider is configured, the forgot-password page says so and points to `npm run account:reset-password`.
* **Video statistics** are never fetched automatically.

---

## 8. Required configuration

See `DEPLOYMENT.md` for exact steps.

1. **Railway variables.**
   * Required: `DATABASE_URL`, `APP_URL`, `SESSION_SECRET`, `MEDIA_SIGNING_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`, plus storage variables.
   * First start only: `FOUNDER_EMAIL` and `FOUNDER_PASSWORD`. Remove the password afterwards.
2. **Domains.**
   * Add `operationunchunk.com`, `app.operationunchunk.com` and `admin.operationunchunk.com` in Railway, which issues HTTPS automatically.
   * Set `APP_HOST`, `ADMIN_HOST` and `COOKIE_DOMAIN=.operationunchunk.com`.
3. **Transactional email.** Set `EMAIL_PROVIDER` (`resend` or `postmark`), `EMAIL_FROM` from a verified sending domain, and the provider key. Then send yourself a reset link and confirm it arrives.
4. **Backups.** Enable Railway Postgres backups, and back up the media bucket or volume.
5. **Monitoring.** Point an uptime monitor at `https://operationunchunk.com/api/health`, and enable Railway deploy and crash notifications.
6. **Cron.** Run `npm run jobs:run` every 5 minutes for scheduled publishing and Beehiiv sync retries.
7. **Beehiiv.** Enter the API key and publication ID in Admin → Integrations, then press **Test connection**.
8. **Photos.** Upload hero photos (desktop and phone) and the "Why" photo in Admin → Settings.

---

## 9. Launch blockers

**Founder-only tracking app (your stated priority).** No code blockers. You need to:

1. deploy;
2. set the variables;
3. create the founder account;
4. turn on two-factor authentication;
5. add the `app.` domain.

Until email is configured, password recovery is the CLI script.

**Public website.** Resolve these before a public launch:

1. **Legal review** of the privacy policy, terms and health disclaimer by a qualified professional.
2. **Real photographs**, or a decision to launch with the landscape artwork.
3. **Transactional email** configured and a reset email actually received, if the "Forgot password?" link should work at launch.
4. **Beehiiv** connected and a test subscription confirmed, before promoting the signup form.
5. **First published update**. Until then, Mission at a Glance shows its honest "just getting started" message.

**Not deployed and not merged.** Nothing has been deployed or merged. This work is on a branch with a pull request for your review.
