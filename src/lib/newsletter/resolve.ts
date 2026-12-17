// Resolve newsletter blocks against PUBLIC data only (published articles, PublishedDay,
// PublishedOperation, public media, published videos). Produces warnings and send-blockers.
import { isMissionReport } from "@/shared/mission-report";
import { db } from "../db";
import { siteUrl } from "../env";
import { getSettings, isFeatureEnabled } from "../settings";
import { getPublicOperation, getPublishedDays, latestPublishedDay, weightSeries, type PublicDay } from "../public/progress";
import { PUBLIC_ARTICLE_WHERE } from "../public/content";
import { BLOCK_MAP, utmUrl, type NewsletterBlock } from "@/shared/newsletter";
import { addDays, fromDbDate, daysBetween, todayIn, type LocalDate } from "@/shared/dates";
import { progressSummary } from "@/shared/calculations";

export interface ResolveContext {
  issueNumber: number;
  issueDate: LocalDate;
  campaign: string;
  /** True only for development sample issues, which may reference development sample articles. */
  devSample?: boolean;
}
export interface Problem { blockId: string; level: "warning" | "blocker"; message: string }

export interface ResolvedArticle { id: string; title: string; excerpt: string | null; url: string; imageUrl: string | null; kicker: string; published: boolean; status: string }

const abs = (path: string) => siteUrl(path);
const mediaUrl = (id: string | null | undefined) => (id ? abs(`/media/${id}`) : null);

async function publicMediaOk(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const rows = await db.mediaAsset.findMany({ where: { id: { in: ids }, visibility: "PUBLIC" }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

export async function resolveBlocks(blocks: NewsletterBlock[], ctx: ResolveContext): Promise<{ blocks: NewsletterBlock[]; problems: Problem[] }> {
  const problems: Problem[] = [];
  const settings = await getSettings();
  const op = await getPublicOperation();
  const out: NewsletterBlock[] = [];
  const dayCache = new Map<string, PublicDay | null>();
  const getDay = async (date: string | null) => {
    const key = date ?? "latest";
    if (!dayCache.has(key)) dayCache.set(key, op ? (date ? (await getPublishedDays(op.operationId, date, date))[0] ?? null : await latestPublishedDay(op.operationId)) : null);
    return dayCache.get(key)!;
  };

  for (const b of blocks) {
    const def = BLOCK_MAP[b.type];
    const p = b.props as Record<string, unknown>;
    let data: Record<string, unknown> | null = null;
    if (!def) { problems.push({ blockId: b.id, level: "blocker", message: `Unknown block type ${b.type}.` }); continue; }
    if (b.style?.hidden) { out.push({ ...b, data: null }); continue; }
    if (def.gatedBy && !(await isFeatureEnabled(def.gatedBy))) problems.push({ blockId: b.id, level: "blocker", message: `${def.label} is a future feature and is disabled.` });

    if (b.type === "missionReport" && !isMissionReport(p.report)) problems.push({ blockId: b.id, level: "warning", message: "Mission Report: not filled in yet (block will be skipped). Choose a date and click Fill report." });

    switch (def.source) {
      case "articles": {
        const ids = ((p.articleIds as string[]) ?? []).slice(0, 8);
        if (!ids.length) { problems.push({ blockId: b.id, level: "warning", message: `${def.label}: no article selected (block will be skipped).` }); break; }
        const rows = await db.article.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, slug: true, excerpt: true, featuredImageId: true, status: true, publishedAt: true, type: true, dayNumber: true, canonicalUrl: true, isDevSeed: true } });
        const publicIds = new Set((await db.article.findMany({ where: { id: { in: ids }, ...PUBLIC_ARTICLE_WHERE() }, select: { id: true } })).map((r) => r.id));
        const articles: ResolvedArticle[] = ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r).map((r, i) => {
          const published = publicIds.has(r.id);
          if (r.isDevSeed && !ctx.devSample) problems.push({ blockId: b.id, level: "blocker", message: `“${r.title}” is development sample content and can't go in a real issue.` });
          if (!published) problems.push({ blockId: b.id, level: "blocker", message: `“${r.title}” isn't published yet (${r.status.toLowerCase()}). Its link would be broken — publish it or remove it.` });
          return {
            id: r.id,
            title: i === 0 && typeof p.titleOverride === "string" && p.titleOverride ? p.titleOverride : r.title,
            excerpt: i === 0 && typeof p.excerptOverride === "string" && p.excerptOverride ? p.excerptOverride : r.excerpt,
            // Always link to the article on OperationUnchunk.com, never to an external copy.
            url: utmUrl(abs(`/articles/${r.slug}`), ctx.campaign),
            imageUrl: mediaUrl(r.featuredImageId),
            kicker: r.type === "MISSION_LOG" && r.dayNumber ? `Day ${r.dayNumber}` : r.type === "RECIPE" ? "Recipe" : r.type === "DEVOTIONAL" ? "Faith for the Journey" : "",
            published,
            status: r.status,
          };
        });
        if (articles.length < ids.length) problems.push({ blockId: b.id, level: "blocker", message: `${def.label}: a selected article was deleted.` });
        data = { articles };
        break;
      }
      case "glance": {
        if (!op) { problems.push({ blockId: b.id, level: "warning", message: `${def.label}: no progress has been published yet (block will be skipped).` }); break; }
        const date = (p.date as string) || null;
        const days = await getPublishedDays(op.operationId, undefined, date ?? undefined);
        const weighed = days.filter((d) => d.weightGrams != null);
        const current = weighed.at(-1)?.weightGrams ?? null;
        const s = progressSummary(op.startWeightGrams, current, op.goalWeightGrams);
        const start = fromDbDate(op.startDate);
        data = {
          showWeights: op.showWeights, unit: op.weightUnit, startGrams: op.startWeightGrams, currentGrams: current, goalGrams: op.goalWeightGrams,
          lostGrams: s.lostGrams, goalProgress: s.goalProgress, dayNumber: days.at(-1)?.dayNumber ?? null,
          daysIn: Math.max(0, daysBetween(start, date ?? todayIn(op.timezone)) + 1),
        };
        break;
      }
      case "day": {
        const d = await getDay((p.date as string) || null);
        if (!d) { problems.push({ blockId: b.id, level: "warning", message: `${def.label}: no approved data for ${p.date || "the latest day"} (block will be skipped).` }); break; }
        data = { date: d.date, dayNumber: d.dayNumber, weightGrams: op?.showWeights ? d.weightGrams : null, stats: d.stats, meals: d.meals, unit: op?.weightUnit ?? "LB", volumeUnit: op?.volumeUnit ?? "OZ" };
        break;
      }
      case "week": {
        if (!op) break;
        const end = (p.date as string) || (await latestPublishedDay(op.operationId))?.date;
        if (!end) { problems.push({ blockId: b.id, level: "warning", message: `${def.label}: nothing published yet.` }); break; }
        const days = await getPublishedDays(op.operationId, addDays(end, -6), end);
        const avg = (k: string) => { const v = days.map((d) => d.stats[k]).filter((x): x is number => typeof x === "number"); return v.length ? Math.round(v.reduce((a, c) => a + c, 0) / v.length) : null; };
        const w = days.filter((d) => d.weightGrams != null);
        data = { from: addDays(end, -6), to: end, daysLogged: days.length, weightChangeGrams: op.showWeights && w.length > 1 ? w.at(-1)!.weightGrams! - w[0].weightGrams! : null, avgCalories: avg("calories"), avgProtein: avg("proteinG"), avgWater: avg("waterMl"), avgSteps: avg("steps"), unit: op.weightUnit, volumeUnit: op.volumeUnit };
        break;
      }
      case "chart": {
        if (!op || !op.showWeights) { problems.push({ blockId: b.id, level: "warning", message: "Weight chart: no public weight data (block will be skipped)." }); break; }
        const range = String(p.range || "90");
        const to = todayIn(op.timezone);
        const days = await getPublishedDays(op.operationId, range === "all" ? undefined : addDays(to, -(Number(range) - 1)), to);
        const { points, avg } = await weightSeries(range === "all" ? undefined : addDays(to, -(Number(range) - 1)), to);
        if (points.length < 2) { problems.push({ blockId: b.id, level: "warning", message: "Weight chart: fewer than two published weigh-ins (block will be skipped)." }); break; }
        data = { points, avg, unit: op.weightUnit, goalGrams: op.goalWeightGrams, imageUrl: (b.data as { imageUrl?: string } | null)?.imageUrl ?? null };
        break;
      }
      case "video": {
        const ids = ((p.videoIds as string[]) ?? []).slice(0, 3);
        const vids = ids.length
          ? await db.video.findMany({ where: { id: { in: ids }, isPublished: true } })
          : await db.video.findMany({ where: { isPublished: true }, orderBy: [{ featured: "desc" }, { publishedAt: "desc" }], take: 2 });
        if (!vids.length) { problems.push({ blockId: b.id, level: "warning", message: "Videos: no published videos (block will be skipped)." }); break; }
        data = { videos: vids.map((v) => ({ id: v.id, title: v.title, url: v.url, platform: v.platform, imageUrl: mediaUrl(v.thumbnailId) })) };
        break;
      }
      case "media": {
        const ids = [p.imageId, p.beforeId, p.afterId, ...((p.imageIds as string[]) ?? [])].filter((x): x is string => typeof x === "string" && !!x);
        const ok = await publicMediaOk(ids);
        const bad = ids.filter((i) => !ok.has(i));
        if (bad.length) problems.push({ blockId: b.id, level: "blocker", message: `${def.label}: an image isn't public (private photos can never be emailed).` });
        if (!ids.length) problems.push({ blockId: b.id, level: "warning", message: `${def.label}: no image selected (block will be skipped).` });
        data = { urls: Object.fromEntries(ids.filter((i) => ok.has(i)).map((i) => [i, mediaUrl(i)])) };
        break;
      }
      default:
        if (def.renderer === "section" && typeof p.imageId === "string" && p.imageId) {
          const ok = await publicMediaOk([p.imageId]);
          if (!ok.has(p.imageId)) problems.push({ blockId: b.id, level: "blocker", message: `${def.label}: image isn't public.` });
          data = { urls: { [p.imageId]: mediaUrl(p.imageId) } };
        }
        if (def.renderer === "button") {
          const href = String(p.href || "");
          if (!/^https:\/\//.test(href) && !href.startsWith("/")) problems.push({ blockId: b.id, level: "blocker", message: "Button: add a link (https://… or a site path)." });
          data = { href: href ? utmUrl(href.startsWith("/") ? abs(href) : href, ctx.campaign) : "" };
        }
        if (def.renderer === "social" || def.renderer === "footer" || def.renderer === "header") data = { social: settings.social, site: abs("/"), logoUrl: mediaUrl(settings.brand.logoMediaId) ?? abs("/email/logo.png"), newsletterUrl: utmUrl(abs("/newsletter"), ctx.campaign) };
    }
    out.push({ ...b, data });
  }
  return { blocks: out, problems };
}
