# Visual review: 2026-12-15

Real browser screenshots of the running app (Chromium). Desktop shots are 1440 px wide; mobile shots use an iPhone 13 viewport (390 px). For the full report, see `AUDIT_REPORT.md` §6.

| Folder | Views |
| --- | --- |
| `00-mockup-comparison` | Supplied mockup (left) vs. built homepage (right), desktop and mobile |
| `01-public` | Homepage, article and progress page (desktop and mobile), in the real launch state with nothing published |
| `02-tracking` | Dashboard, Quick Log, nutrition, faith, Complete Today's Mission |
| `03-admin` | Admin dashboard, article editor, newsletter designer, newsletter desktop and mobile preview, cover generator |
| `04-auth` | Sign-in (desktop and mobile) |
| `05-workflow-verification-dev-test-data` | Public pages after a real approve → publish on the **development** database |
| `06-responsive-homepage` | Homepage at 360, 375, 390, 414, 768, 1024, 1366, 1440 and 1920 px |
| `07-production-live` | **Live production** (operationunchunk.com) after the website refinements: every public page, desktop and mobile, plus mockup vs. live homepage. See `LIVE_REVIEW.md`. |
| `09-personal-photos` | Your real photos in place: Homepage, My Journey, My Why, Daily Logs, Videos and Newsletter on desktop (1440) and iPhone 13, plus hero at 360/390/1024/1280/1920, the gallery lightbox and Settings → Photos (development server). `production-live/` has the same six pages on operationunchunk.com after deploy. |
| `08-admin-refinements` | Settings → Photos and Menu, page editor with verse commentary, focal-point control, mobile menu and desktop dropdown (development data) |

**Test data.** Numbers in `02-tracking` and `05-…` (276.4 lb, "Development Test Day") are development test entries, not real data. They were never on a public site, and the test day was unpublished after capture.

**Sample content.** Sample articles and the "[Sample]" newsletter issue are flagged development content. They are hidden in production.
