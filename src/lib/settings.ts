import { cache } from "react";
import { db } from "./db";

export const FOUNDATIONAL_SCRIPTURE = {
  reference: "1 Corinthians 10:31",
  text: "Whether therefore ye eat, or drink, or whatsoever ye do, do all to the glory of God.",
  translation: "KJV",
};

export interface GalleryPhoto { imageId: string; alt: string; caption?: string; focus?: string }

/** Named photo slots that page sections can use (Settings → Photos). */
export const PHOTO_SLOTS = ["founder", "family", "journey", "marriage", "growingFamily", "humor"] as const;
export type PhotoSlot = (typeof PHOTO_SLOTS)[number];
export const GALLERY_SLOTS = ["family", "adventures"] as const;
export type GallerySlot = (typeof GALLERY_SLOTS)[number];

export const DEFAULT_SETTINGS = {
  brand: {
    logoMediaId: null as string | null,
    logoAlt: "Operation Unchunk",
    slogan: "Less Chunk. More Life.",
    statement: "Rooted in Faith. Driven by Family. Committed to Change.",
  },
  homepage: {
    eyebrow: "Faith. Family. One Mission.",
    headline1: "Losing Weight.",
    headline2: "Gaining Life.",
    secondary: "Rooted in Faith. Driven by Family. Committed to Change.",
    /** Hero introduction. Blank lines separate paragraphs. */
    intro:
      "I'm Cody, a husband, dad, follower of Jesus Christ, and a guy with a whole lot of chunk.\n\nI'm on a mission to reclaim my health, honor God with the life He's given me, and make more memories with my family.\n\nI'm documenting everything from day one. The victories, the struggles, the laughs, and everything in between.\n\nYou're not watching a finished transformation. You're watching one happen.",
    /** Primary call to action: jumps to the newsletter signup form on the homepage. */
    joinCta: "Get The Daily UnChunk",
    /** Heading and text right above the hero buttons. */
    followTitle: "Follow along with The Daily UnChunk.",
    followText: "Get my daily progress, honest updates, lessons learned, and encouragement delivered straight to your inbox.",
    /** Secondary call to action: links to My Journey. */
    exploreCta: "Explore My Journey",
    ctaSupport: "",
    glanceEmpty: "Every mission has a starting point. Progress numbers will appear here once they're recorded and approved.",
    logTitle: "Latest Mission Update",
    logEmpty: "Day one is coming. Subscribe and the first Mission Log will land in your inbox the morning it's posted.",
    videosTitle: "Latest Videos",
    videosEmpty: "The camera's rolling. Follow along on TikTok for the latest videos.",
    articlesTitle: "Latest Field Notes",
    articlesEmpty: "The first Field Notes are being written right now. Subscribe and you'll be the first to read them.",
    signupTitle: "The Daily UnChunk",
    signupText: "The Daily UnChunk is a free daily email newsletter documenting my personal weight-loss journey: the day's progress, what I ate, the wins, the struggles, lessons learned, and a little encouragement for your own journey.",
    /** Legacy fields (pre-2026-12 hero). Kept so older saved settings still load. */
    supporting: "",
    primaryCta: "",
    secondaryCta: "",
    /** Desktop / wide hero photo (landscape, ideally 2400×1200 or larger). */
    heroImageId: null as string | null,
    /** Optional separate phone hero photo (portrait, ideally 1200×1500). Falls back to heroImageId. */
    heroImageMobileId: null as string | null,
    heroImageAlt: "",
    /** Focal points ("x% y%") keep the important part of a photo in frame when it is cropped. */
    heroImageFocus: "50% 50%",
    heroImageMobileFocus: "50% 50%",
    sections: { mission: true, pillars: true, why: true, latestLog: true, articles: true, videos: true, newsletter: true },
    pillars: [
      { key: "faith", title: "Faith", text: "Putting God first and honoring Him through how I live." },
      { key: "family", title: "Family", text: "Being present, making memories, and leading by example." },
      { key: "health", title: "Health", text: "Building healthier habits and reclaiming an active life." },
    ],
    /** Optional photo for "The Why Behind the Weight" band (landscape). Branded artwork is used if empty. */
    whyImageId: null as string | null,
    whyImageAlt: "",
    whyImageFocus: "50% 50%",
    whyTitle: "The Why Behind the Weight",
    whyText:
      "This isn't just about the number on the scale. It's about honoring God, being there for my family, and making the most of the life I've been given.",
  },
  scripture: FOUNDATIONAL_SCRIPTURE,
  mission: {
    statement:
      "Operation Unchunk is about more than losing weight. It's about reclaiming life and becoming a better steward of what God has given me.",
  },
  social: {
    tiktok: "https://www.tiktok.com/@operationunchunk",
    youtube: "",
    instagram: "",
    facebook: "",
  },
  /** TikTok profile link and Videos page intro (Admin → Settings → Videos). Videos themselves are managed in Admin → Videos. */
  videos: {
    tiktokProfileUrl: "https://www.tiktok.com/@operationunchunk",
    introTitle: "Follow the adventure",
    /** Videos page introduction. Blank lines separate paragraphs. */
    intro:
      "This is where the mission happens on camera: daily updates, father-son adventures with Eli, plenty of laughs, a little faith along the way, and the honest ups and downs of my journey.\n\nFollow along on TikTok and you'll never miss a day.",
    followLabel: "Follow Me on TikTok",
  },
  contact: { email: "", note: "Have a question, a story, or just want to say hi? Send me a note." },
  newsletter: {
    title: "The Daily UnChunk",
    copy: "Get my daily progress, meals, victories, struggles, faith-based encouragement, and everything in between delivered straight to your inbox.",
    buttonLabel: "Subscribe for Free",
    consentText: "I agree to receive The Daily UnChunk by email. It's free, and I can unsubscribe at any time.",
    description:
      "The Daily UnChunk is my free email newsletter: daily progress, what I ate, the wins, the struggles, faith for the journey, and plenty of father-son shenanigans.",
    tagline: "Real progress. Real life. Delivered daily.",
    introTitle: "A note from Cody",
    /** Personal introduction on the newsletter page. Blank lines separate paragraphs. */
    personalIntro:
      "I started Operation Unchunk because I needed to change, and I didn't want to do it quietly.\n\nThe Daily UnChunk is where I share the whole thing with you: the numbers, the meals, the good days and the hard ones, and what God is teaching me along the way. If you're working on your own health, I hope it reminds you that you're not alone.",
    /** One benefit per line. */
    benefits:
      "Today's progress and what's next\nWhat I ate, and what I learned from it\nThe wins, the struggles, and the family moments\nKJV scripture and encouragement for your own journey",
    freeNote: "Always free. No spam. Unsubscribe anytime with one click.",
    lifestyleTitle: "Real life, every day",
    lifestyleText:
      "Not a highlight reel. The Daily UnChunk follows our ordinary days: the car rides, the meals, the busy weeknights, and the small choices that add up. Pull up a seat and come along for the ride.",
  },
  footer: { tagline: "Faith first. Family always. Progress every day." },
  seo: {
    titleSuffix: " | Operation Unchunk",
    defaultTitle: "Operation Unchunk — Less Chunk. More Life.",
    defaultDescription:
      "One dad's faith-centered weight-loss journey. Rooted in Faith. Driven by Family. Committed to Change. Follow along for free.",
    ogImageId: null as string | null,
  },
  progress: { showWeights: true, showGoal: true, showPhotos: true },
  /** Photo slots managed in Admin → Settings → Photos. Branded artwork is used for any empty slot. */
  photos: {
    founderImageId: null as string | null,
    founderImageAlt: "",
    founderImageFocus: "50% 30%",
    familyImageId: null as string | null,
    familyImageAlt: "",
    familyImageFocus: "50% 40%",
    /** Used on article cards and pages when an article has no featured image. */
    defaultArticleImageId: null as string | null,
    defaultArticleImageFocus: "50% 50%",
    /** Newsletter artwork. The official Daily UnChunk thumbnail is used when empty. */
    newsletterArtworkId: null as string | null,
    newsletterArtworkAlt: "",
    /** Prominent photo on My Journey (portrait works best). */
    journeyImageId: null as string | null,
    journeyImageAlt: "",
    journeyImageFocus: "50% 30%",
    /** My Why → Marriage and Family. */
    marriageImageId: null as string | null,
    marriageImageAlt: "",
    marriageImageFocus: "50% 30%",
    /** Optional "Our Growing Family" section. */
    growingFamilyImageId: null as string | null,
    growingFamilyImageAlt: "",
    growingFamilyImageFocus: "50% 40%",
    /** Light-hearted "We Don't Take Ourselves Too Seriously" section. */
    humorImageId: null as string | null,
    humorImageAlt: "",
    humorImageFocus: "50% 40%",
    /** Supporting lifestyle photo on the newsletter page. */
    newsletterLifestyleImageId: null as string | null,
    newsletterLifestyleImageAlt: "",
    newsletterLifestyleImageFocus: "50% 40%",
    /** Optional supporting photo on the Daily Mission Logs page (never added to individual logs). */
    dailyLogsImageId: null as string | null,
    dailyLogsImageAlt: "",
    dailyLogsImageFocus: "50% 40%",
    /** "The People Behind My Why" gallery (My Journey). */
    familyGallery: [] as GalleryPhoto[],
    /** "Dad & Eli Adventures" gallery (My Journey). */
    adventuresGallery: [] as GalleryPhoto[],
    /** Header background photos for individual pages, keyed by path. Landscape artwork otherwise. */
    pageHeaders: {} as Record<string, { imageId: string | null; focus?: string }>,
  },
  /** Main menu (header, mobile menu and footer). Links can only point at real pages (NAVIGABLE_ROUTES). */
  menu: {
    items: [
      { label: "Home", href: "/", children: [] },
      { label: "My Journey", href: "/my-journey", children: [{ label: "My Story", href: "/my-journey" }, { label: "My Why", href: "/my-why" }] },
      { label: "Progress", href: "/progress", children: [{ label: "Progress Dashboard", href: "/progress" }, { label: "Milestones", href: "/milestones" }] },
      {
        label: "Articles",
        href: "/articles",
        children: [
          { label: "All Articles", href: "/articles" },
          { label: "Daily Mission Logs", href: "/daily-logs" },
          { label: "Faith for the Journey", href: "/faith" },
          { label: "Family and Life", href: "/family" },
          { label: "What I Eat", href: "/what-i-eat" },
          { label: "Recipes", href: "/recipes" },
        ],
      },
      { label: "Videos", href: "/videos", children: [] },
      { label: "The Daily UnChunk", href: "/newsletter", children: [] },
    ] as MenuItem[],
    joinLabel: "Subscribe Free",
  },
  navigation: {
    items: [
      { href: "/", label: "Home", visible: true },
      { href: "/my-journey", label: "My Journey", visible: true },
      { href: "/my-why", label: "My Why", visible: true },
      { href: "/progress", label: "Progress", visible: true },
      { href: "/daily-logs", label: "Daily Logs", visible: true },
      { href: "/faith", label: "Faith for the Journey", visible: true },
      { href: "/what-i-eat", label: "What I Eat", visible: true },
      { href: "/videos", label: "Videos", visible: true },
      { href: "/newsletter", label: "Newsletter", visible: true },
    ],
  },
  newsletterProvider: {
    // Beehiiv owns delivery, unsubscribes and the welcome automation.
    welcomeManagedBy: "beehiiv" as "beehiiv" | "none",
  },
};

export interface MenuLink { label: string; href: string }
export interface MenuItem extends MenuLink { children: MenuLink[] }

export type SiteSettings = typeof DEFAULT_SETTINGS;
export type SettingKey = keyof SiteSettings;

/** Routes that the navigation editor may link to (guarantees no broken nav links). */
export const NAVIGABLE_ROUTES = [
  "/", "/my-journey", "/my-why", "/progress", "/daily-logs", "/faith", "/what-i-eat", "/recipes", "/videos",
  "/newsletter", "/articles", "/milestones", "/contact", "/family",
];

/** Public pages whose header background can be replaced with a photo (Admin → Settings → Photos). */
export const PAGE_HEADER_ROUTES: [string, string][] = [
  ["/my-journey", "My Journey"], ["/my-why", "My Why"], ["/progress", "Progress"], ["/milestones", "Milestones"],
  ["/articles", "Articles"], ["/daily-logs", "Daily Mission Logs"], ["/faith", "Faith for the Journey"], ["/family", "Family and Life"],
  ["/what-i-eat", "What I Eat"], ["/recipes", "Recipes"], ["/videos", "Videos"], ["/newsletter", "The Daily UnChunk"], ["/contact", "Contact"],
];

function merge<T>(base: T, over: unknown): T {
  if (over == null || typeof over !== "object" || Array.isArray(over) || typeof base !== "object" || base == null || Array.isArray(base)) {
    return (over ?? base) as T;
  }
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) out[k] = k in out ? merge(out[k], v) : v;
  return out as T;
}

/**
 * Saved settings that still hold an earlier built-in default are moved to the current default, so a wording change
 * reaches the live site. Anything the owner actually typed is left alone.
 */
const LEGACY_DEFAULTS: Record<string, Record<string, string[]>> = {
  homepage: {
    joinCta: ["Join the Mission — Free", "Join the Mission"],
    ctaSupport: ["Real progress. Real life. Delivered daily."],
    glanceEmpty: ["Every mission has a starting point. Mine starts here. Subscribe to follow my progress from day one."],
    logTitle: ["Latest Mission Log"],
    signupTitle: ["Join the Mission"],
    signupText: ["Real progress. Real life. Delivered daily. Get The Daily Unchunk free in your inbox: the day's progress, what I ate, the wins, the struggles, and a little encouragement for your own journey."],
  },
  newsletter: { buttonLabel: ["Join the Mission"] },
  menu: { joinLabel: ["Join Free", "Join the Mission"] },
};

export function upgradeLegacySettings(key: string, value: Record<string, unknown>): Record<string, unknown> {
  const out = { ...value };
  const defaults = (DEFAULT_SETTINGS as Record<string, Record<string, unknown>>)[key];
  for (const [field, olds] of Object.entries(LEGACY_DEFAULTS[key] ?? {})) {
    if (typeof out[field] === "string" && olds.includes(out[field] as string)) out[field] = defaults[field];
  }
  // "The Daily Unchunk" → "The Daily UnChunk" in any saved text.
  for (const [field, v] of Object.entries(out)) if (typeof v === "string" && v.includes("Daily Unchunk")) out[field] = v.replaceAll("Daily Unchunk", "Daily UnChunk");
  if (key === "menu" && Array.isArray(out.items)) {
    const items = out.items as MenuItem[];
    out.items = items.map((i) => (i.label === "The Daily Unchunk" ? { ...i, label: "The Daily UnChunk" } : i));
    if (!items.some((i) => i.href === "/newsletter" || i.children?.some((c) => c.href === "/newsletter")) && items.length < 8) {
      out.items = [...(out.items as MenuItem[]), { label: "The Daily UnChunk", href: "/newsletter", children: [] }];
    }
  }
  return out;
}

export const getSettings = cache(async (): Promise<SiteSettings> => {
  const rows = await db.siteSetting.findMany();
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const r of rows) {
    if (!(r.key in out)) continue;
    const v = r.value && typeof r.value === "object" && !Array.isArray(r.value) ? upgradeLegacySettings(r.key, r.value as Record<string, unknown>) : r.value;
    out[r.key] = merge((DEFAULT_SETTINGS as Record<string, unknown>)[r.key], v);
  }
  return out as SiteSettings;
});

export async function saveSetting<K extends SettingKey>(key: K, value: SiteSettings[K]) {
  await db.siteSetting.upsert({ where: { key }, create: { key, value: value as never }, update: { value: value as never } });
}

export async function isFeatureEnabled(key: string): Promise<boolean> {
  const f = await db.featureFlag.findUnique({ where: { key } });
  return !!f?.enabled;
}

export const FEATURE_FLAGS: { key: string; description: string }[] = [
  { key: "public_registration", description: "Allow adults to register for their own personal operation (Start Your Operation). Keep OFF until approved." },
  { key: "premium_membership", description: "Premium membership features. Billing is not implemented; keep OFF." },
  { key: "community", description: "The Unchunk Crew community features (future)." },
  { key: "newsletter_sponsorship_blocks", description: "Allow sponsorship / advertisement blocks in newsletter issues." },
  { key: "shop", description: "Unchunk Supply Co. storefront (future). Not built — keep OFF." },
];

/** Resolve a named photo slot to the photo chosen in Settings → Photos (null when empty). */
export function slotPhoto(photos: SiteSettings["photos"], slot: PhotoSlot | undefined | null): { id: string; alt: string; focus: string } | null {
  if (!slot) return null;
  const p = photos as unknown as Record<string, string | null>;
  const id = p[`${slot}ImageId`];
  return id ? { id, alt: p[`${slot}ImageAlt`] ?? "", focus: p[`${slot}ImageFocus`] ?? "50% 50%" } : null;
}

export function galleryPhotos(photos: SiteSettings["photos"], slot: GallerySlot | undefined | null): GalleryPhoto[] {
  if (slot === "family") return photos.familyGallery ?? [];
  if (slot === "adventures") return photos.adventuresGallery ?? [];
  return [];
}
