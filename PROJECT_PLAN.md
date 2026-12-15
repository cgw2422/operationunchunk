# Project Plan

This plan turns the *Operation Unchunk — Complete Platform Development Brief* into a working platform. Current status is in `DEVELOPMENT_STATUS.md`.

## Guiding rules (from the brief)

* A real application, not a front-end demo. No hard-coded tracking statistics, no invented accomplishments, articles, testimonials or video stats, and no dead buttons or fake links.
* **Publication always requires approval.** Raw private tracking records never become public automatically.
* Server-side authorization on every protected resource. Admins don't get access to other users' private health or faith data.
* No shop, no paid memberships, and public tracking registration stays off until approved.
* Faith-centred and medically responsible: weight never equals worth, faith never replaces medical care, no extreme goals, no fasting prescriptions, no weight targets for children.
* Scripture is KJV. Brand colours: Charcoal #20231E, Mission Green #556B2F, Bone White #F5F0E6, Signal Orange #F28C28, Stone #A49B89. Brand type: Barlow Condensed ExtraBold Italic, Montserrat Bold, Inter.

## Phases

| # | Phase | Scope | Status |
| --- | --- | --- | --- |
| 1 | Foundation | Prisma schema (multi-user), env validation, auth (argon2id, DB sessions, TOTP MFA, rate limits), RBAC, media pipeline (EXIF stripping, signed private URLs, local/S3), settings and feature flags, design system, founder setup | ✅ |
| 2 | Tracking PWA | Weight, nutrition (foods, saved foods, recipes), water, activity, workouts, sleep, health, mood, habits, photos, faith, family/NSV, journal, milestones, measurements, dashboard widgets, history, progress, reports, data export, account deletion, installable PWA | ✅ |
| 3 | Public site and CMS | Homepage (hero, Mission at a Glance, pillars, Why, latest log, articles, videos, signup), all navigation pages, articles with permanent slugs and redirects, block editor, revisions, scheduling, previews, SEO and JSON-LD, sitemap and robots | ✅ |
| 4 | Complete Today's Mission | Complete → choose public fields → mission log draft → preview → approve (now or scheduled) → permanent URL → public progress → newsletter and social hand-off; reopen, republish, unpublish | ✅ |
| 5 | Newsletter | Visual designer (drag-and-drop, templates, reusable blocks, autosave, undo/redo, desktop/mobile preview), email-safe HTML and plain text, UTM links, unpublished-article blockers, immutable approval snapshots, sequential issue numbers, explicit SENT confirmation, welcome email, cover generator, social graphics and captions, Beehiiv subscriptions and optional draft posts, manual export | ✅ |
| 6 | Admin, quality, deploy | Admin dashboard, media library, calendar, analytics (cookieless), users and roles, audit log, jobs, integrations; unit, integration and E2E tests; Docker/Railway; documentation | ✅ |
| 7 | Official branding and pre-launch audit | Approved logos processed (transparent, trimmed, WebP, favicons, PWA and maskable icons), homepage rebuilt from the mockups, editable hero photo slots, branded app, admin and email, thumbnail-based cover generator with saved templates, default and per-article OG images, password recovery by email, dev-only sample newsletter, security and CRUD test suites, screenshot review (`AUDIT_REPORT.md`) | ✅ |

## Next steps (after launch prep)

Ordered by your stated priority: the founder-only tracking app first.

1. **Deploy the tracking app.**
   * Set the Railway variables and create the founder account (the `FOUNDER_*` variables).
   * Turn on two-factor authentication.
   * Add `app.operationunchunk.com`.
   * Enable backups and an uptime monitor on `/api/health`.
2. **Transactional email.** Configure Resend or Postmark and confirm a reset email arrives.
3. **Photos.** Upload the hero (desktop and phone) and "Why" photos in Admin → Settings. Supply a 1024 px app icon.
4. **Legal review.** Have a qualified professional review the privacy policy, terms and health disclaimer (Admin → Pages). The dashboard warns until each page is marked reviewed.
5. **Beehiiv.**
   * Connect and test the integration.
   * Confirm whether your plan includes the Create Post API before enabling `beehiiv_post_creation`.
   * Paste the welcome email into Beehiiv.
   * Send a test issue to check rendering in real inboxes.
6. **Public launch.** Publish your first approved update, then point the root domain at Railway.
7. **Future features (flagged off, intentionally deferred):**
   * public registration ("Start Your Operation");
   * community;
   * premium features (entitlements are modelled, billing is not built);
   * sponsorship blocks;
   * shop and Unchunk Supply Co. (not built).
