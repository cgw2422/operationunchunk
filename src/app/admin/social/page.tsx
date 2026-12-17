import { requireAdminPage } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/env";
import { GRAPHIC_BACKDROPS, GRAPHIC_LOGOS, GRAPHIC_SIZES, GRAPHIC_TEMPLATES, GRAPHIC_THEMES } from "@/lib/graphics";
import { readDraft, socialCaptions } from "@/lib/mission";
import { getPublicOperation, getPublishedDay } from "@/lib/public/progress";
import { AdminHeader } from "@/components/admin/ui";
import { Alert } from "@/components/ui";
import { SocialStudio, type Preset, type Spec } from "@/components/admin/SocialStudio";
import { formatLongDate, fromDbDate } from "@/shared/dates";
import { formatWeight, formatVolume } from "@/shared/units";

export const metadata = { title: "Social graphics" };

export default async function SocialPage({ searchParams }: { searchParams: Promise<{ article?: string; issue?: string }> }) {
  const u = await requireAdminPage("/admin/social");
  if (!can(u, "articles.manage") && !can(u, "newsletters.manage")) redirect("/admin/forbidden");
  const { article: articleId, issue: issueId } = await searchParams;
  let spec: Spec = { template: "dayStats", size: "square", theme: "dark", kicker: "", title: "", subtitle: "", quote: "", reference: "", stats: [], imageId: null, showArt: true, logo: "badge", backdrop: "art", issueLabel: "", dateLabel: "", pillars: true };
  let captions: { label: string; text: string }[] = [];
  let note: string | null = null;
  let issueForCover: string | null = null;

  if (issueId) {
    const i = await db.newsletterIssue.findUnique({ where: { id: issueId }, select: { id: true, issueNumber: true, issueDate: true, subject: true, title: true, status: true } });
    if (i) {
      issueForCover = i.id;
      spec = { ...spec, template: "brandCover", size: "landscape", kicker: "The Daily UnChunk", issueLabel: `Issue #${String(i.issueNumber).padStart(3, "0")}`, dateLabel: formatLongDate(fromDbDate(i.issueDate)), title: i.subject.replace(/^The Daily UnChunk #\d+\s*[—–-]?\s*/i, "") || "The Daily UnChunk", subtitle: "" };
      if (i.status !== "DRAFT") note = "This issue is approved and locked; a new cover will be saved to the library but won't replace the issue's cover unless you reopen it.";
    }
  } else if (articleId) {
    const a = await db.article.findUnique({ where: { id: articleId }, select: { id: true, title: true, slug: true, excerpt: true, type: true, status: true, dayNumber: true, missionDate: true, featuredImageId: true, isDevSeed: true, dailySummary: { select: { publishDraft: true } } } });
    if (a) {
      const url = siteUrl(`/articles/${a.slug}`);
      if (a.status !== "PUBLISHED") note = "This article isn't published yet. Graphics are fine to prepare, but don't post links until it's live.";
      if (a.isDevSeed) note = "This is development seed content — don't post it.";
      if (a.type === "MISSION_LOG" && a.dayNumber) {
        const stats: { label: string; value: string }[] = [];
        const op = await getPublicOperation();
        const day = op && a.missionDate ? await getPublishedDay(op.operationId, fromDbDate(a.missionDate)) : null;
        if (op && day) {
          if (op.showWeights && day.weightGrams != null && op.startWeightGrams != null && op.startWeightGrams - day.weightGrams > 0) stats.push({ label: "Total lost", value: formatWeight(op.startWeightGrams - day.weightGrams, op.weightUnit, 1) });
          if (typeof day.stats.steps === "number") stats.push({ label: "Steps", value: day.stats.steps.toLocaleString("en-US") });
          if (typeof day.stats.calories === "number") stats.push({ label: "Calories", value: day.stats.calories.toLocaleString("en-US") });
          if (typeof day.stats.waterMl === "number") stats.push({ label: "Water", value: formatVolume(day.stats.waterMl, op.volumeUnit) });
        }
        spec = { ...spec, template: "dayStats", kicker: `Day ${a.dayNumber}`, title: a.title.replace(/^Day \d+:\s*/i, ""), subtitle: "", stats: stats.slice(0, 4), imageId: a.featuredImageId };
        if (a.status === "PUBLISHED" && a.dailySummary) captions = socialCaptions(a.dayNumber, readDraft(a.dailySummary.publishDraft), url);
      } else {
        spec = { ...spec, template: "article", size: "portrait", kicker: a.type === "RECIPE" ? "Recipe" : a.type === "DEVOTIONAL" ? "Faith for the Journey" : "New on the blog", title: a.title, subtitle: a.excerpt?.slice(0, 160) ?? "", imageId: a.featuredImageId };
      }
      if (a.status === "PUBLISHED" && !captions.length) captions = [
        { label: "Short", text: `${a.title}\n\nLess Chunk. More Life. 🫡\n#OperationUnchunk` },
        { label: "With link", text: `${a.title}${a.excerpt ? `\n\n${a.excerpt}` : ""}\n\nRead it here: ${url}` },
      ];
    }
  }
  const presets: Preset[] = (await db.graphicPreset.findMany({ orderBy: { name: "asc" }, take: 100 })).map((p) => ({ id: p.id, name: p.name, spec: p.spec as Partial<Spec> }));
  return (
    <div className="space-y-4">
      <AdminHeader title={issueForCover ? "Cover generator" : "Social graphics"} description="Branded images in every common size. Numbers are prefilled from published data only and are fully editable — check them before posting." />
      {note && <Alert tone="warning">{note}</Alert>}
      <SocialStudio initial={spec} sizes={GRAPHIC_SIZES as never} templates={GRAPHIC_TEMPLATES} themes={GRAPHIC_THEMES} logos={GRAPHIC_LOGOS} backdrops={GRAPHIC_BACKDROPS} presets={presets} captions={captions} issueId={issueForCover} />
    </div>
  );
}
