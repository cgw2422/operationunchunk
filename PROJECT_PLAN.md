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

## Next steps (after launch prep)

1. **Brand assets.** Upload the approved logo and hero photography (Admin → Settings). Replace the temporary "OU" PWA icons in `public/icons/`.
2. **Legal review.** Have a qualified professional review the privacy policy, terms and health disclaimer (Admin → Pages). The dashboard warns until each page is marked reviewed.
3. **Beehiiv.** Connect and test the integration. Confirm whether your plan includes the Create Post API before enabling `beehiiv_post_creation`. Paste the welcome email into Beehiiv.
4. **Transactional email.** Add a provider for password-reset emails (currently a CLI script: `npm run account:reset-password`).
5. **Future features (flagged off):** public registration ("Start Your Operation"), community, premium features (entitlements are modelled, billing is not built), sponsorship blocks, shop (not built).
