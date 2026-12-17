// Production-safe baseline data: roles, categories, feature flags, KJV scripture library, page
// shells, default newsletter template. Contains NO personal tracking data and NO fake articles.
import type { PrismaClient } from "@/generated/prisma/client";
import { SYSTEM_ROLES } from "@/shared/permissions";
import { FEATURE_FLAGS } from "../settings";
import { DEFAULT_PAGES, syncPageSections, PAGE_TEMPLATE_VERSION } from "./pages";
import { defaultDailyUnchunkTemplate, welcomeEmailBlocks, WELCOME_DEFAULTS } from "../newsletter/template";

export const DEFAULT_CATEGORIES = [
  ["daily-mission-logs", "Daily Mission Logs"],
  ["faith-for-the-journey", "Faith for the Journey"],
  ["family-and-life", "Family and Life"],
  ["dad-and-eli-adventures", "Dad & Eli Adventures"],
  ["health", "Health"],
  ["nutrition", "Nutrition"],
  ["recipes", "Recipes"],
  ["milestones", "Milestones"],
  ["non-scale-victories", "Non-Scale Victories"],
  ["lessons-learned", "Lessons Learned"],
  ["announcements", "Announcements"],
  ["weekly-debriefs", "Weekly Debriefs"],
  ["monthly-recaps", "Monthly Recaps"],
] as const;

// King James Version (public domain).
export const KJV_SCRIPTURES: [string, string, string][] = [
  ["1 Corinthians 10:31", "Whether therefore ye eat, or drink, or whatsoever ye do, do all to the glory of God.", "stewardship"],
  ["1 Corinthians 6:19-20", "What? know ye not that your body is the temple of the Holy Ghost which is in you, which ye have of God, and ye are not your own? For ye are bought with a price: therefore glorify God in your body, and in your spirit, which are God's.", "stewardship"],
  ["Philippians 4:13", "I can do all things through Christ which strengtheneth me.", "strength"],
  ["Isaiah 40:31", "But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.", "strength"],
  ["Lamentations 3:22-23", "It is of the LORD'S mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.", "grace"],
  ["2 Corinthians 12:9", "And he said unto me, My grace is sufficient for thee: for my strength is made perfect in weakness. Most gladly therefore will I rather glory in my infirmities, that the power of Christ may rest upon me.", "grace"],
  ["Galatians 6:9", "And let us not be weary in well doing: for in due season we shall reap, if we faint not.", "perseverance"],
  ["Hebrews 12:1", "Wherefore seeing we also are compassed about with so great a cloud of witnesses, let us lay aside every weight, and the sin which doth so easily beset us, and let us run with patience the race that is set before us,", "perseverance"],
  ["Philippians 3:13-14", "Brethren, I count not myself to have apprehended: but this one thing I do, forgetting those things which are behind, and reaching forth unto those things which are before, I press toward the mark for the prize of the high calling of God in Christ Jesus.", "perseverance"],
  ["Proverbs 3:5-6", "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths.", "trust"],
  ["Joshua 1:9", "Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.", "courage"],
  ["Psalm 118:24", "This is the day which the LORD hath made; we will rejoice and be glad in it.", "gratitude"],
  ["1 Thessalonians 5:18", "In every thing give thanks: for this is the will of God in Christ Jesus concerning you.", "gratitude"],
  ["Joshua 24:15", "And if it seem evil unto you to serve the LORD, choose you this day whom ye will serve; whether the gods which your fathers served that were on the other side of the flood, or the gods of the Amorites, in whose land ye dwell: but as for me and my house, we will serve the LORD.", "family"],
  ["Psalm 127:3", "Lo, children are an heritage of the LORD: and the fruit of the womb is his reward.", "family"],
  ["Proverbs 22:6", "Train up a child in the way he should go: and when he is old, he will not depart from it.", "family"],
  ["1 Timothy 4:8", "For bodily exercise profiteth little: but godliness is profitable unto all things, having promise of the life that now is, and of that which is to come.", "discipline"],
  ["1 Corinthians 9:27", "But I keep under my body, and bring it into subjection: lest that by any means, when I have preached to others, I myself should be a castaway.", "discipline"],
  ["Galatians 5:22-23", "But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith, Meekness, temperance: against such there is no law.", "discipline"],
  ["Romans 12:1", "I beseech you therefore, brethren, by the mercies of God, that ye present your bodies a living sacrifice, holy, acceptable unto God, which is your reasonable service.", "stewardship"],
  ["Matthew 6:34", "Take therefore no thought for the morrow: for the morrow shall take thought for the things of itself. Sufficient unto the day is the evil thereof.", "trust"],
  ["Psalm 46:1", "God is our refuge and strength, a very present help in trouble.", "strength"],
  ["Proverbs 16:3", "Commit thy works unto the LORD, and thy thoughts shall be established.", "trust"],
  ["Colossians 3:23", "And whatsoever ye do, do it heartily, as to the Lord, and not unto men;", "discipline"],
  ["James 1:2-4", "My brethren, count it all joy when ye fall into divers temptations; Knowing this, that the trying of your faith worketh patience. But let patience have her perfect work, that ye may be perfect and entire, wanting nothing.", "perseverance"],
  ["Psalm 37:23-24", "The steps of a good man are ordered by the LORD: and he delighteth in his way. Though he fall, he shall not be utterly cast down: for the LORD upholdeth him with his hand.", "grace"],
  ["3 John 1:2", "Beloved, I wish above all things that thou mayest prosper and be in health, even as thy soul prospereth.", "health"],
  ["Proverbs 17:22", "A merry heart doeth good like a medicine: but a broken spirit drieth the bones.", "joy"],
  ["Nehemiah 8:10", "Then he said unto them, Go your way, eat the fat, and drink the sweet, and send portions unto them for whom nothing is prepared: for this day is holy unto our Lord: neither be ye sorry; for the joy of the LORD is your strength.", "joy"],
  ["Ecclesiastes 3:1", "To every thing there is a season, and a time to every purpose under the heaven:", "trust"],
];

export async function seedBaseline(db: PrismaClient) {
  for (const r of SYSTEM_ROLES) {
    await db.role.upsert({
      where: { key: r.key },
      create: { key: r.key, name: r.name, description: r.description, permissions: r.permissions, isSystem: true },
      update: { name: r.name, description: r.description, permissions: r.permissions, isSystem: true },
    });
  }
  for (const [i, [slug, name]] of DEFAULT_CATEGORIES.entries()) {
    await db.category.upsert({ where: { slug }, create: { slug, name, sortOrder: i }, update: {} });
  }
  for (const f of FEATURE_FLAGS) {
    await db.featureFlag.upsert({ where: { key: f.key }, create: { key: f.key, description: f.description, enabled: false }, update: { description: f.description } });
  }
  for (const [reference, text, theme] of KJV_SCRIPTURES) {
    await db.scripture.upsert({ where: { reference_translation: { reference, translation: "KJV" } }, create: { reference, text, theme }, update: { text, theme } });
  }
  // Template sync runs once per page per template version, so sections you delete stay deleted.
  const marker = await db.siteSetting.findUnique({ where: { key: "pageTemplateVersions" } });
  const versions = { ...((marker?.value as Record<string, number> | null) ?? {}) };
  for (const p of DEFAULT_PAGES) {
    const existing = await db.page.findUnique({ where: { key: p.key } });
    if (!existing) {
      await db.page.create({ data: p as never });
      versions[p.key] = PAGE_TEMPLATE_VERSION;
      continue;
    }
    if ((versions[p.key] ?? 1) >= PAGE_TEMPLATE_VERSION) continue;
    // Add new template sections and options to existing pages without touching written content.
    const synced = syncPageSections(p.key, Array.isArray(existing.sections) ? (existing.sections as never) : []);
    if (synced) await db.page.update({ where: { key: p.key }, data: { sections: synced as never } });
    versions[p.key] = PAGE_TEMPLATE_VERSION;
  }
  await db.siteSetting.upsert({ where: { key: "pageTemplateVersions" }, create: { key: "pageTemplateVersions", value: versions }, update: { value: versions } });
  const tpl = await db.newsletterTemplate.findFirst({ where: { isDefault: true, kind: "issue" } });
  if (!tpl) {
    await db.newsletterTemplate.create({ data: { name: "The Daily UnChunk — Default", description: "Branded default issue structure. Every section is optional and rearrangeable.", isDefault: true, blocks: defaultDailyUnchunkTemplate() as never } });
  }
  // Welcome email content (editable in Admin → Newsletter → Welcome email; Beehiiv sends it once configured there).
  if (!(await db.newsletterTemplate.findFirst({ where: { kind: "welcome" } }))) {
    await db.newsletterTemplate.create({ data: { kind: "welcome", name: "Welcome email", description: "Sent to new subscribers.", subject: WELCOME_DEFAULTS.subject, previewText: WELCOME_DEFAULTS.previewText, blocks: welcomeEmailBlocks() as never } });
  }
  // Entitlements for future premium features (billing is NOT active).
  for (const featureKey of ["advanced_analytics", "ai_food_logging", "barcode_scanning", "advanced_recipes", "extra_reports", "custom_dashboards", "wearables", "extra_storage", "accountability_groups"]) {
    await db.entitlement.upsert({ where: { plan_featureKey: { plan: "PREMIUM", featureKey } }, create: { plan: "PREMIUM", featureKey }, update: {} });
  }
}
