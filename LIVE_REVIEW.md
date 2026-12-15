# Live website refinements: review (2026-12-15)

Covers the "Live Website Refinements" request. All checks below ran against **https://operationunchunk.com** after deployment, unless marked *local*.

## 1. What changed

| Area | Change |
| --- | --- |
| Homepage hero | New introduction (four paragraphs), headline kept. Primary **Join the Mission — Free** jumps to the signup form on the page, secondary **Explore My Journey**, and the line "Real progress. Real life. Delivered daily." Every homepage string, including empty states, is editable in **Settings → Homepage**. |
| Latest Field Notes | Homepage section built from published articles (image, category, title, excerpt, date, real link) with **View all articles**. Nothing is shown that isn't published; until then a warm empty state invites signups. |
| Navigation | Home · My Journey (My Story, My Why) · Progress (Progress Dashboard, Milestones) · Articles (All Articles, Daily Mission Logs, Faith for the Journey, Family and Life, What I Eat, Recipes) · Videos · **Join Free**. Desktop dropdowns follow the WAI-ARIA disclosure pattern (Enter/Space, Escape returns focus, closes on outside click). Mobile uses expandable groups. Editable in **Settings → Menu**; links can only target existing pages. New **/family** page. All earlier routes still work. |
| Public copy | Developer language removed ("verified numbers", "approved records", publishing details). Warm empty states everywhere; Progress uses: "Every mission has a starting point. Mine starts here. Subscribe to follow my progress from day one." |
| My Journey | Editable sections: introduction (founder photo), background, history with weight loss, why this time is different, family (family photo), faith, starting point, goals, hopes, a live progress timeline, how to follow, and a signup. Empty sections stay hidden, so nothing is invented. |
| My Why | Each KJV verse can carry personal commentary, shown beneath it. Sections take photos (founder/family slots by default) with layouts. |
| Newsletter page | Branded masthead with the official artwork, a note from Cody, "What you'll get", free messaging, the featured issue and previous issues once issues are sent, and a closing signup. |
| Contextual signups | Progress "Follow my progress by email." · Daily logs "Get tomorrow's mission log in your inbox." · Faith "Receive daily encouragement for the journey." · Articles "Don't miss the next Field Note." (plus page-specific lines on videos, milestones, what I eat, recipes, family). Inline only, no popups. Each records its signup source. |
| Photos | **Settings → Photos**: founder, family, default article image, newsletter artwork, and a header background per public page. Homepage desktop/phone hero and Why photo stay in Settings → Homepage. Each photo has a click-or-keyboard focal point with desktop and phone crop previews. Branded landscape art is used until photos are uploaded. |
| Progress | Adds 7-day average, days into the mission, progress photos (only photos you shared on a published day, and only with *show photos* on), non-scale victories (published articles in that category), and "last updated". Only published data is used. |
| SEO | robots.txt now uses the live domain (it pointed at localhost). Homepage canonical plus Organization/WebSite structured data. Pages without a meta description use their subtitle and opening text. Article structured data always has an image and publisher logo. |
| Privacy policy | New "Service providers" section (Cloudflare, Railway, beehiiv, transactional email). It is added to the live page without changing anything already edited. The page is still flagged for legal review. |
| Performance | Header logo now downloads at the size shown (phones were fetching the full 928 px artwork). |

## 2. Test results

| Check | Result |
| --- | --- |
| TypeScript | clean |
| Unit + integration (vitest) | 71 / 71 passed (includes new template-sync tests) |
| End-to-end (Playwright) | 12 passed, 8 skipped by design (desktop-only flows). New: dropdown keyboard behaviour, mobile groups, every menu link returns 200. |
| Production build | passed |
| *Local* interactive checks | mobile menu groups, desktop dropdown keyboard, hero CTA reaches the form, page editor commentary + layout, Settings → Photos and Menu, focal point saved and applied to the public page, contact message stored and shown in **Admin → Messages** |

### Live production checks

| Check | Result |
| --- | --- |
| Pages | 14 pages × desktop (1440) and iPhone 13: all HTTP 200, no horizontal overflow |
| Sitemap | 17 URLs, all on operationunchunk.com, all 200 |
| robots.txt | `Sitemap: https://operationunchunk.com/sitemap.xml` |
| Title, meta description, canonical, og:title, og:image, one `<h1>`, image alt text, labelled inputs | all 17 sitemap pages pass |
| Structured data | Homepage Organization/WebSite present. Article JSON-LD can't be checked live yet because no articles are published (it is covered by the build and local pages). |
| Internal links | 0 broken |
| Favicon, apple-touch icon, manifest, service worker, PWA icons | all 200. Manifest: standalone, start `/app`, 192/512 + maskable. |
| Performance (iPhone 13, home) | TTFB ≈ 0.2–0.7 s, LCP ≈ 0.7–1.7 s |
| Newsletter form | invalid email is blocked and consent is required. **No real address was submitted.** |
| Console errors | only the Cloudflare Web Analytics beacon, which Cloudflare injects and the CSP blocks (see blockers) |

### Not tested (and not claimed)

* **Beehiiv sync and the welcome email.** No authorized test address, inbox or Beehiiv access was available here. To test: in **Admin → Integrations** press *Test connection*, subscribe an address you own on /newsletter, then check **Admin → Subscribers** (sync status), your Beehiiv subscriber list and that inbox.
* **Contact form on production.** It was tested locally only (stored and shown in Admin → Messages) to avoid writing test data to production. Send yourself one message to confirm.
* **Password-reset email delivery.** It needs a configured email provider.
* **PWA install prompt** on a real phone. The manifest and service worker are served correctly.

## 3. Screenshots

* `review/screenshots/07-production-live/`: every public page from production, desktop and mobile, plus `desktop-mockup-vs-live.jpg` and `mobile-mockup-vs-live.jpg`.
* `review/screenshots/08-admin-refinements/`: Settings → Photos, Settings → Menu, the My Why page editor, the focal-point control, the mobile menu and the desktop dropdown (local development data).

**Mockup comparison.** The layout, colours, type, pillar cards, Why section and footer match. These differences are deliberate:

* The hero shows branded landscape art until you upload your own photos; the mockup's photo of people isn't used.
* Mission at a Glance shows its empty state until a day is published; the mockup's numbers were examples.
* The hero is taller because it carries the new four-paragraph introduction.

## 4. Remaining launch blockers / your action

1. **Turn off Cloudflare Web Analytics auto-injection.** It throws a console error on every page and conflicts with the privacy policy. See `DEPLOYMENT.md` → Domains.
2. **`www.operationunchunk.com` returns a 404** (Railway). Add a Cloudflare redirect to the root domain (`DEPLOYMENT.md`).
3. **`app.` and `admin.` subdomains have no DNS.** `/app` and `/admin` work on the main domain; add the records only if you want the separate hosts.
4. **Test Beehiiv end to end** with your own address and confirm the welcome email (steps above).
5. **Legal review** of the Privacy Policy (now with providers), Terms and Health Disclaimer.
6. **Content.** Write the My Journey and My Why sections and commentary in your own words, upload your photos in Settings → Photos, and review the newsletter page's default "A note from Cody" text and benefits list (Settings → Newsletter). These are editable starting copy, not statements you have made.
7. Configure the transactional email provider (password reset).
