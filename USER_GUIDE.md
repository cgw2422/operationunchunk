# User Guide

A practical guide for Cody, and for anyone helping run Operation Unchunk.

## The big idea

**Logging something never publishes it.** Everything you track in the app is private. Nothing reaches the website, the newsletter or social media until you choose it in *Complete Today's Mission*, preview it and approve it. You can unpublish at any time.

---

## 1. Your tracking app (`/app`, or app.operationunchunk.com)

Install it on your phone (step-by-step for iPhone and Android: **More → Install the app**). The installed app opens straight to Mission Control while you're signed in, and visitors who aren't signed in see the public site.

### First-time setup
1. **Operation → Edit operation:** start date **December 16, 2026**, starting weight **324 lb**, goal **180 lb** (the 144 lb total is calculated).
2. **Settings → Preferences:** height **67 in** (5′7″). BMI is calculated from your height and your recorded weight.
3. **Public dashboard & privacy (`/app/share`):** choose which metrics can be public, whether their charts and dates show, and whether unrecorded metrics say "Not yet recorded" or are hidden.

### Daily logging
* **Mission Control (Home).** Day number, start/current/goal/lost/to go, progress, today's check-in status, big quick-action buttons, your latest measurements (each with its own date) and recent milestones. Extra widgets can be chosen in **Settings → Dashboard**.
* **Daily check-in (`/app/check-in`).** One screen for weight, waist, blood pressure (both numbers), glucose (mg/dL), ketones (mmol/L), resting heart rate, sleep, steps, water, calories, protein, energy, mood and notes. Every field is optional and empty; the last value and its date are shown underneath but never copied in. Save one section or the whole check-in; change the date and time to log something from earlier. Each item becomes its own entry you can edit or delete in History. A weight far from your recent weigh-ins asks you to confirm.
* **Offline.** With no signal, a check-in is kept on that phone and a yellow banner shows it's waiting. It syncs automatically when you're back online (it can't be saved twice). If the app can't load at all, the offline page offers a quick check-in.
* **Water.** Quick-add +8, +12, +16, +20 and +32 oz (change sizes in Settings), or a custom amount. Set an optional daily goal on your operation.
* **Fasting (`/app/fasting`).** Start and end a fast, see elapsed time, add notes, edit history. There are no streaks, targets or records on purpose; read the safety notes on that page.
* **Journal (`/app/journal`).** Energy, mood, victories, challenges, lessons, faith reflection, notes. Private. *Turn into an article* copies only the sections you tick into a draft article.
* **Milestones (`/app/milestones`).** First 5, first 10, under 300, 25, 50, under 250, 75, 100, under 200 and goal weight are dated automatically from the weigh-ins you record (a corrected weigh-in moves the date). Add personal milestones. Each can be made public separately.
* **Progress photos.** Take a photo or choose from your library; leave weight blank to link that day's weigh-in. Location data is removed. Compare any two side by side. Private until you make one public.
* **Progress (`/app/progress`).** Charts for every metric (7 days to all time, or custom), each with a table, plus CSV export.
* **Weight.** Log as often as you like. The *daily weight* is your first weigh-in of the day, and the trend line is a 7-day average of the days you actually weighed in.
* **Nutrition.** Add foods to breakfast, lunch, dinner, snack or drinks. Save foods you eat often and build recipes. Numbers you estimate are marked as estimates.
* **Water, activity, workouts, sleep, health, mood, habits, photos, faith, family moments, journal, milestones.** Each has its own page. Hide the categories you don't use in **Settings → Preferences**.
* **History.** A calendar of every day you logged. Tap a day to see everything you recorded.
* **Progress and Reports.** Weekly, monthly, annual and custom reports. A report can also start a *Weekly Debrief* or *Monthly Recap* article draft for you to edit.

### Privacy controls
* **Health numbers never go public on their own.** The public UnChunk Dashboard shows only readings you approve: either on **Public dashboard & privacy** (tick the latest readings to share) or in *Complete Today's Mission*. Blood pressure, glucose, ketones, heart rate, sleep and BMI are private until you make them public there. Making a metric private hides it everywhere immediately; *Remove* takes a single reading down.
* Progress photos are private files. Only short-lived signed links can open them, and only for you.
* **Settings → Your data** lets you download everything as JSON, or delete your account.
* **Settings → Security** covers your password, two-factor authentication and signing out everywhere.
* **Forgot your password?** Use the link on the sign-in page. You'll get an email with a link that works once, within 30 minutes, and signs you out everywhere else. This only works once an email provider is set up (see `DEPLOYMENT.md`). Until then, the page tells you to use `npm run account:reset-password`.

---

## 2. Complete Today's Mission (`/app/mission`)

The bridge between your private log and the public site:

1. **Review the day.** Check what you logged, then press **Complete the day**. This takes a snapshot of the numbers. You can reopen the day later.
2. **Choose what's public.** Tick the numbers to share (weight, calories, macros, water, steps, exercise; sleep and habits are off by default), the meals, the photos, and the wins and milestones. Write the mission log: title, biggest win, what was hard, the lesson, family moment, gratitude, scripture (KJV), prayer focus, tomorrow's mission. Each field is optional.
3. **Generate the mission log.** This creates a draft article. Polish it in the article editor if you like.
4. **Preview.** You see exactly the data that will become public.
5. **Approve.** Publish now, or schedule a date and time. You must tick *"I reviewed the preview"*.
6. **Published.** You get the permanent link (with a Copy button), ready-made social captions, and shortcuts to start a newsletter issue or make social graphics.

**Unpublish** removes the day from the public site and deletes the public photo copies. Your private data stays untouched.

---

## 3. Website content (Admin → Content)

* **Articles.** Add blocks, drag to reorder, and the editor autosaves. **Save version** keeps a restorable revision. **Preview** shows the real page. Publish now or schedule it. Once published, the link is permanent: changing the slug automatically redirects the old link.
* **Pages.** Edit My Journey, My Why, the legal pages and others. Empty sections are hidden on the site, so leave a section blank until you're ready to write it in your own words.
  * **My Journey** comes with sections for your introduction, background, weight-loss history, why this time is different, family, faith, starting point, goals, a live **progress timeline** and a **newsletter signup**. Rename, reorder, remove or add sections freely.
  * **My Why**: every section can carry a KJV verse **and your commentary**, shown beneath the verse.
  * **Photos in sections.** Open *Photo* on a section to choose an image, set its focal point, and place it full width or beside the text. Sections marked for your founder or family photo use the photos from **Settings → Photos** until you pick a different one.
  * The **progress timeline** and **newsletter signup** sections fill themselves in. You only edit the heading and an optional intro line.
* **Videos.** Admin → Videos manages the video gallery shown on the homepage (3 newest), the Videos page (newest first) and in articles. Visitors see branded 9:16 thumbnails; TikTok's player loads only when they tap a video, and every video has a *Watch on TikTok* link in case playback fails.
  * **Sync TikTok Videos** imports your public TikTok videos through TikTok's official Display API. It only appears once a TikTok developer app is set up and connected (steps are on the page). Automatic sync, when turned on, checks about every 6 hours. Covers are copied into the media library because TikTok's cover links expire.
  * **Add a TikTok video by URL** works without any TikTok app. A title is required because TikTok doesn't share titles for hand-added links. The same video is never added twice.
  * Per video: **Feature**, **Hide/Show**, **On/Off homepage** and **Edit** (title, custom thumbnail). Edited titles and custom thumbnails are never overwritten by sync. Deleting a synced video brings it back on the next sync, so use **Hide** instead.
  * YouTube, Instagram and Facebook links are added with **Add other video**. View counts are optional. Only enter numbers you checked yourself, and they show with an *as of* date.
* **Media library.** Public images only, and alt text is required. Location and camera data is stripped automatically.
* **Scripture library.** All verses are KJV.
* **Public milestones.** Edit how an approved milestone appears on the site.
* **Publishing calendar.** Everything scheduled or published, by month, week or list.

---

## 4. The Daily Unchunk newsletter (Admin → Newsletter)

**Today's Mission Report block.** Add it from the Progress group, pick a date, click *Choose what to include*, tick the stats, milestones, journal sections and public photos you want, then *Fill report*. Values come from your own records for that date; anything not recorded that day says "Not recorded on this date". The values are frozen until you refill. Only the tracking account owner can fill it.

1. **Start an issue.** Pick a template, and optionally import a published mission log. Importing fills in the featured log, the day's approved numbers, and matching sections such as Biggest Win, Gratitude and Scripture.
2. **Design.**
   * Add blocks from the palette, then drag or use ↑ ↓ to reorder them.
   * Select a block to edit its content and style. ⊘ hides a block, ⧉ duplicates it.
   * Undo/redo with the buttons or Ctrl/⌘+Z. Changes autosave.
3. **Preview Newsletter.** Desktop and mobile views, a plain-text version, and a **Checks** list.
   * ⛔ items must be fixed first, for example a linked article that isn't published yet, or a private photo.
   * ℹ️ items are blocks that will simply be skipped.
4. **Save Draft to Beehiiv.** Creates an editable **draft** in Beehiiv with your title, subject line, preview text, cover image and design. Each section of the design becomes its own block in Beehiiv, so you can add ads between sections. Unchunk HQ never schedules or sends anything.
   * **Open in Beehiiv** opens that draft in a new tab. The first time, Beehiiv doesn't give the app a link to its editor, so paste the draft's address once and every later draft links straight there.
   * **Update Beehiiv Draft** sends your latest design. Beehiiv's API can't edit a post, so this replaces the draft after a warning: anything you changed in Beehiiv (ads included) is lost. A draft that's already scheduled or sent is never touched.
5. **In Beehiiv:** add ads, make final edits, send a test, then schedule or send. When Beehiiv asks where to publish, choose **email only**: your articles and archive live on OperationUnchunk.com.
6. **Publish to Website.** Adds the issue to the public archive on OperationUnchunk.com (issue number, date, cover image, content, featured article links and a signup form). This is separate from Beehiiv and locks the content; **Unpublish from website** removes it again.
* **Manual export (backup).** In Preview, Copy HTML or Download HTML still works if Beehiiv's API isn't available on your plan.

Also in this area:

* **Generate cover.** Creates a 1200×630 cover in brand colors.
* **Templates & blocks.** Save layouts and favourite blocks for reuse.
* **Welcome email.** Edit it here, preview it, and paste it into Beehiiv's welcome email settings.
* **Subscribers.** Emails are masked until you choose to reveal them.

Issue numbers (#001, #002…) are separate from operation day numbers.

## 5. Covers and social graphics (Admin → Social graphics)

**Daily Unchunk cover.** The default template matches the publication thumbnail and comes out at exactly 1200×630.

* **Opening it from an issue.** Press **Generate cover** on the issue. The issue number, date and headline are prefilled.
* **What you can set:**
  * issue and date;
  * headline and subtitle;
  * a photo from the media library;
  * logo: shield, primary or circular badge;
  * background: mountain artwork, the original thumbnail, or a solid brand colour;
  * an optional KJV scripture reference;
  * the "Faith • Family • Health" bar.
* **Saving.** **Save & use as issue cover** stores it in the media library and sets it as the issue's cover and social image.

**Templates.**

* Under **Save this look as a template**, name and save the current look: template, size, colours, logo and background.
* **Start from a saved template** applies a saved look. It keeps this issue's own headline, date and numbers.

**Other graphics.**

* Daily numbers, scripture/quote, milestone and article promo.
* Sizes: square, portrait, story and landscape.
* Numbers are prefilled from **published** data only, and you can edit them.
* Captions for published articles are ready to copy.

## 6. Settings and integrations

* **Site settings.** Hero text, navigation (it can link only to pages that exist), social links, progress display (show or hide weights and the goal) and SEO defaults.
  * **Homepage.** Every piece of homepage text is editable: hero introduction, button labels, the line under the buttons, section titles and every empty-state message. The desktop hero photo, the optional phone hero photo and the "Why Behind the Weight" photo live here too, each with a focal point.
  * **Photos.** Grouped by where each photo appears:
    * *You:* the founder portrait (empty until you add a solo photo; nothing shows until then).
    * *My Journey:* the church photo, "The People Behind My Why" gallery, the Dad & Eli Adventures gallery and the "We Don't Take Ourselves Too Seriously" photo.
    * *My Why:* the family photo, Marriage and Family photo and Our Growing Family photo.
    * *Newsletter and Daily Logs:* the "real life" photo on the newsletter page, the optional Daily Logs photo and the newsletter artwork.
    * *Articles:* the default article image. Also an optional header background for each page.

    Every photo has a description (alt text) for screen readers and search engines, and a focal point. **Change** swaps a photo everywhere it is used; **Remove** empties the slot, and an empty slot simply disappears from the site.
  * **Galleries.** Add photos with **+ Add photo**, reorder with the arrows, give each one a description and an optional caption, or **Remove from gallery**. Visitors can click a photo to see it larger.
  * **Our Growing Family.** This is an ordinary editable section on My Why. After your daughter is born, change the heading, text and photo in Content → Pages → My Why, or tick **Hide this section on the site**. Nothing about the pregnancy is built into the site itself.
  * **Page sections.** In Content → Pages, each section can use a photo from Settings → Photos, show a gallery, or be hidden. The grey "Ideas for this section" box is only visible to you.
  * **Media library.** Admin → Media has folders (Founder, Family, Father & son, Homepage, Faith, Lifestyle, Newsletter, Progress). Your original photos were imported from the `Photos` folder with location data removed. Uploading again never overwrites them.
  * **Dad & Eli Adventures.** Articles in this category appear under the adventures gallery on My Journey.
  * **Focal points.** After choosing a photo, click the part that must stay in view (or use the arrow keys). The previews show how the photo is cropped on desktop and on a phone.
  * **Menu.** Reorder the main menu, rename items and choose which pages go in each dropdown. Links can only point to pages that exist. The footer uses the same menu.
  * **Progress photos.** Photos from a published day show on the Progress page only when *Public progress → show photos* is on.
  * **Logo.** The approved logo is built in. The logo upload is only an override.
  * **Share image.** The default share image is the Daily Unchunk thumbnail. A different one can be set under SEO, and each article can have its own.
* **Integrations.** Beehiiv connection status, publication name and ID, last sync, and what the API can do. Credentials come from Railway variables `BEEHIIV_API_KEY` and `BEEHIIV_PUBLICATION_ID`. Press **Test Connection**, then **Check draft support** (it creates and immediately deletes a labelled test draft; nothing is sent).
* **Feature flags.** Public registration, membership, community and shop are all **off**. The shop and paid membership can't be turned on in this version.
* **Users & roles.** Editors and assistants get only the permissions they need. Administrators never see anyone's private tracking data.

## Health and faith reminders

The site and app never tie your worth to your weight. They don't prescribe diets, fasting or medical decisions, and they say plainly that faith doesn't replace medical care. Talk with your doctor before big changes. The privacy policy, terms and health disclaimer are templates and **must be reviewed by a qualified professional** before launch.
