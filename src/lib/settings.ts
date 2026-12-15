import { cache } from "react";
import { db } from "./db";

export const FOUNDATIONAL_SCRIPTURE = {
  reference: "1 Corinthians 10:31",
  text: "Whether therefore ye eat, or drink, or whatsoever ye do, do all to the glory of God.",
  translation: "KJV",
};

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
    supporting:
      "I'm a husband, dad, and follower of Jesus on a mission to become healthier, honor God with my life, and make more memories with my family. Follow along for the real journey — the victories, struggles, laughs, and everything in between.",
    primaryCta: "Follow My Journey",
    secondaryCta: "Get The Daily Unchunk",
    /** Desktop / wide hero photo (landscape, ideally 2400×1200 or larger). */
    heroImageId: null as string | null,
    /** Optional separate phone hero photo (portrait, ideally 1200×1500). Falls back to heroImageId. */
    heroImageMobileId: null as string | null,
    heroImageAlt: "",
    sections: { mission: true, pillars: true, why: true, latestLog: true, articles: true, videos: true, newsletter: true },
    pillars: [
      { key: "faith", title: "Faith", text: "Putting God first and honoring Him through how I live." },
      { key: "family", title: "Family", text: "Being present, making memories, and leading by example." },
      { key: "health", title: "Health", text: "Building healthier habits and reclaiming an active life." },
    ],
    /** Optional photo for "The Why Behind the Weight" band (landscape). Branded artwork is used if empty. */
    whyImageId: null as string | null,
    whyImageAlt: "",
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
  contact: { email: "", note: "Have a question, a story, or just want to say hi? Send me a note." },
  newsletter: {
    title: "The Daily Unchunk",
    copy: "Get my daily progress, meals, victories, struggles, faith-based encouragement, and everything in between delivered straight to your inbox.",
    buttonLabel: "Join the Mission",
    consentText: "I agree to receive The Daily Unchunk by email. It's free, and I can unsubscribe at any time.",
    description:
      "The Daily Unchunk is my free email newsletter: daily progress, what I ate, the wins, the struggles, faith for the journey, and plenty of father-son shenanigans.",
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

export type SiteSettings = typeof DEFAULT_SETTINGS;
export type SettingKey = keyof SiteSettings;

/** Routes that the navigation editor may link to (guarantees no broken nav links). */
export const NAVIGABLE_ROUTES = [
  "/", "/my-journey", "/my-why", "/progress", "/daily-logs", "/faith", "/what-i-eat", "/recipes", "/videos",
  "/newsletter", "/articles", "/milestones", "/contact",
];

function merge<T>(base: T, over: unknown): T {
  if (over == null || typeof over !== "object" || Array.isArray(over) || typeof base !== "object" || base == null || Array.isArray(base)) {
    return (over ?? base) as T;
  }
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) out[k] = k in out ? merge(out[k], v) : v;
  return out as T;
}

export const getSettings = cache(async (): Promise<SiteSettings> => {
  const rows = await db.siteSetting.findMany();
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const r of rows) if (r.key in out) out[r.key] = merge((DEFAULT_SETTINGS as Record<string, unknown>)[r.key], r.value);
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
  { key: "beehiiv_post_creation", description: "Send approved issues to Beehiiv as draft posts via API (requires a plan that supports the Create Post endpoint)." },
  { key: "shop", description: "Unchunk Supply Co. storefront (future). Not built — keep OFF." },
];
