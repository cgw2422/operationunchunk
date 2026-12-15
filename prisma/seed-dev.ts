// DEVELOPMENT-ONLY sample content so the site can be explored locally. Everything created here is
// flagged isDevSeed, clearly labelled as sample content, never shown publicly in production, and
// the script refuses to run in production. It creates NO personal tracking statistics.
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { seedBaseline } from "../src/lib/seed/baseline";
import { newBlockId } from "../src/shared/blocks";
import { makeBlock } from "../src/shared/newsletter";

if (process.env.NODE_ENV === "production") throw new Error("seed-dev refuses to run with NODE_ENV=production.");
const url = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1", "postgres", "db"].includes(url.hostname) && process.env.ALLOW_DEV_SEED !== "1") {
  throw new Error(`seed-dev only runs against a local database (got ${url.hostname}). Set ALLOW_DEV_SEED=1 to override for a disposable staging DB.`);
}
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const SAMPLE = "Sample content for local development — not a real post.";

async function main() {
  await seedBaseline(db);
  const founder = await db.user.findFirst({ where: { isFounder: true } });
  if (!founder) throw new Error("Create the founder first: npm run setup:founder");
  const cat = await db.category.findUnique({ where: { slug: "faith-for-the-journey" } });
  const samples = [
    { slug: "sample-article-layout", type: "ARTICLE" as const, title: "[Sample] Article layout preview", excerpt: SAMPLE },
    { slug: "sample-devotional-layout", type: "DEVOTIONAL" as const, title: "[Sample] Devotional layout preview", excerpt: SAMPLE, scriptureRef: "Philippians 4:13", scriptureText: "I can do all things through Christ which strengtheneth me." },
    { slug: "sample-recipe-layout", type: "RECIPE" as const, title: "[Sample] Recipe layout preview", excerpt: SAMPLE, recipe: { servings: 2, prepMinutes: 10, cookMinutes: 15, ingredients: ["Sample ingredient one", "Sample ingredient two"], instructions: ["Sample step one.", "Sample step two."], nutrition: null } },
  ];
  for (const s of samples) {
    await db.article.upsert({
      where: { slug: s.slug },
      update: {},
      create: {
        ...s, isDevSeed: true, authorId: founder.id, status: "PUBLISHED", publishedAt: new Date(), showOnHomepage: false,
        body: [
          { id: newBlockId(), type: "callout", props: { tone: "warning", title: "Sample content", html: `<p>${SAMPLE} It exists only so layouts can be checked locally.</p>` } },
          { id: newBlockId(), type: "text", props: { html: "<p>Lorem ipsum placeholder text for checking typography and spacing.</p>" } },
        ] as never,
        ...(s.type === "DEVOTIONAL" && cat ? { categories: { create: { categoryId: cat.id } } } : {}),
      },
    });
  }
  // A complete sample newsletter issue so the designer → preview → checks → approve → export flow can
  // be exercised locally. Flagged isDevSeed: never listed publicly, never sent to Beehiiv, and it can't be
  // marked SENT in production. Real issues can't include the sample articles.
  let sampleIssue = await db.newsletterIssue.findFirst({ where: { isDevSeed: true } });
  if (!sampleIssue) {
    const article = await db.article.findUnique({ where: { slug: "sample-article-layout" } });
    const max = await db.newsletterIssue.aggregate({ _max: { issueNumber: true } });
    const n = (max._max.issueNumber ?? 0) + 1;
    const blocks = [
      makeBlock("header"),
      makeBlock("intro", { html: "<p><strong>[Sample issue]</strong> This development-only issue exists to test the newsletter workflow. It is not a real newsletter.</p>" }),
      makeBlock("featuredArticle", { articleIds: article ? [article.id] : [], heading: "Sample featured article" }),
      makeBlock("richText", { heading: "Sample section", html: "<p>Placeholder text for checking typography, spacing and the plain-text version.</p>" }),
      makeBlock("scripture"),
      makeBlock("footer"),
    ];
    sampleIssue = await db.newsletterIssue.create({
      data: {
        issueNumber: n, title: "[Sample] Development test issue", subject: "[Sample] The Daily Unchunk — development test", previewText: "Development-only sample issue.",
        issueDate: new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z"), blocks: blocks as never, utmCampaign: `daily-unchunk-${String(n).padStart(3, "0")}`, isDevSeed: true,
      },
    });
  }
  console.log(`✔ Dev sample content ready (${samples.length} articles and sample newsletter #${sampleIssue.issueNumber}, all flagged isDevSeed). No tracking data was created.`);
}
main().finally(() => db.$disconnect());
