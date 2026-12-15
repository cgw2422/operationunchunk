// Server renderer for article/page blocks. All data blocks read ONLY public tables
// (PublishedOperation, PublishedDay, PUBLIC media). Rich text is re-sanitized at render time.
import Link from "next/link";
import type { ArticleBlock } from "@/shared/blocks";
import { sanitizeRich } from "@/lib/sanitize";
import { embedUrl } from "@/shared/video";
import { db } from "@/lib/db";
import { getPublicOperation, getPublishedDay, getPublishedDays, latestPublishedDay, weightSeries, resolveRange, type RangeKey } from "@/lib/public/progress";
import { formatWeight, formatVolume, formatMinutes, fromGrams, round, weightLabel } from "@/shared/units";
import { eachDay } from "@/shared/dates";
import { WeightChart } from "@/components/charts/WeightChart";
import { cx } from "@/components/ui";

type P = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function Blocks({ blocks, preview = false, depth = 0 }: { blocks: ArticleBlock[]; preview?: boolean; depth?: number }) {
  const out = await Promise.all(blocks.map((b) => <Block key={b.id} b={b} preview={preview} depth={depth} />));
  return <>{out}</>;
}

async function Block({ b, preview, depth }: { b: ArticleBlock; preview: boolean; depth: number }) {
  const p = b.props as P;
  switch (b.type) {
    case "heading": {
      const lvl = p.level === 3 ? 3 : 2;
      const Tag = lvl === 3 ? "h3" : "h2";
      return <Tag className={cx("font-heading font-extrabold", lvl === 2 ? "mt-10 text-2xl sm:text-3xl" : "mt-8 text-xl")}>{str(p.text)}</Tag>;
    }
    case "text":
      return <div className="prose-unchunk" dangerouslySetInnerHTML={{ __html: sanitizeRich(str(p.html)) }} />;
    case "image": {
      if (!p.mediaId) return preview ? <Missing what="image" /> : null;
      return (
        <figure className="my-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/media/${str(p.mediaId)}`} alt={str(p.alt)} loading="lazy" className="w-full border-2 border-charcoal" />
          {str(p.caption) && <figcaption className="mt-2 text-sm text-stone-700">{str(p.caption)}</figcaption>}
        </figure>
      );
    }
    case "gallery": {
      let images = (Array.isArray(p.images) ? p.images : []) as { mediaId: string; alt?: string }[];
      if (p.fromDay) {
        const op = await getPublicOperation();
        const d = op ? await getPublishedDay(op.operationId, str(p.fromDay)) : null;
        images = (d?.photoIds ?? []).map((id) => ({ mediaId: id, alt: `Progress photo from day ${d?.dayNumber}` }));
        if (!images.length) return preview ? <Missing what="day photos (appear after the day is approved)" /> : null;
      }
      if (!images.length) return null;
      return (
        <div className={cx("my-8 grid gap-3", images.length > 1 && "grid-cols-2", images.length > 2 && "sm:grid-cols-3")}>
          {images.map((im) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={im.mediaId} src={`/media/${im.mediaId}`} alt={im.alt ?? ""} loading="lazy" className="aspect-[4/5] w-full border-2 border-charcoal object-cover" />
          ))}
        </div>
      );
    }
    case "video": {
      const url = str(p.url);
      const e = url ? embedUrl(url) : null;
      if (!e) return url ? <p className="my-6"><a className="font-semibold text-mission underline" href={url} target="_blank" rel="noopener noreferrer">{str(p.title) || "Watch the video"}</a></p> : preview ? <Missing what="video URL" /> : null;
      return (
        <figure className={cx("my-8", e.vertical ? "mx-auto max-w-[340px]" : "")}>
          <div className={cx("relative w-full overflow-hidden border-2 border-charcoal bg-charcoal", e.vertical ? "aspect-[9/16]" : "aspect-video")}>
            <iframe src={e.src} title={str(p.title) || "Embedded video"} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 h-full w-full" />
          </div>
          {str(p.title) && <figcaption className="mt-2 text-sm text-stone-700">{str(p.title)}</figcaption>}
        </figure>
      );
    }
    case "quote":
      return (
        <blockquote className="my-8 border-l-4 border-signal pl-5">
          <p className="font-heading text-xl font-bold italic">“{str(p.text)}”</p>
          {str(p.cite) && <footer className="mt-1 text-sm text-stone-700">— {str(p.cite)}</footer>}
        </blockquote>
      );
    case "scripture":
      return (
        <figure className="canvas-green my-8 p-6 text-bone">
          <blockquote className="font-heading text-xl font-bold italic leading-snug sm:text-2xl">“{str(p.text)}”</blockquote>
          <figcaption className="eyebrow mt-3 text-signal">{str(p.reference)} (KJV)</figcaption>
        </figure>
      );
    case "button": {
      const href = str(p.href);
      if (!href) return preview ? <Missing what="button link" /> : null;
      const ext = /^https?:/.test(href);
      return <p className="my-6">{ext ? <a href={href} className="btn btn-primary" target="_blank" rel="noopener noreferrer">{str(p.label)}</a> : <Link href={href} className="btn btn-primary">{str(p.label)}</Link>}</p>;
    }
    case "divider":
      return <hr className="my-10 border-t-2 border-dashed border-stone-300" />;
    case "callout":
      return (
        <aside className={cx("my-8 border-l-4 p-5", p.tone === "warning" ? "border-signal bg-[#fdf0e1]" : "border-mission bg-bone-200")}>
          {str(p.title) && <p className="font-heading text-lg font-extrabold">{str(p.title)}</p>}
          <div className="prose-unchunk text-[0.95rem]" dangerouslySetInnerHTML={{ __html: sanitizeRich(str(p.html)) }} />
        </aside>
      );
    case "table": {
      const rows = (Array.isArray(p.rows) ? p.rows : []) as string[][];
      if (!rows.length) return null;
      const [head, ...rest] = p.header ? rows : [null, ...rows];
      return (
        <div className="my-8 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            {head && <thead><tr>{head.map((c, i) => <th key={i} scope="col" className="border-b-2 border-charcoal p-2 text-left font-heading">{c}</th>)}</tr></thead>}
            <tbody>{(rest as string[][]).map((r, i) => <tr key={i} className="border-b border-stone-200">{r.map((c, j) => <td key={j} className="p-2">{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    }
    case "progressStats":
      return <ProgressStats date={str(p.date) || null} fields={(Array.isArray(p.fields) ? p.fields : []) as string[]} preview={preview} />;
    case "chart":
      return <ChartBlock range={(str(p.range) || "90") as RangeKey} />;
    case "foodDiary":
      return <FoodDiary date={str(p.date) || null} preview={preview} />;
    case "reusable": {
      if (depth > 1 || !p.reusableId) return null;
      const r = await db.reusableBlock.findFirst({ where: { id: str(p.reusableId), scope: "article" } });
      if (!r) return null;
      const inner = (Array.isArray(r.block) ? r.block : [r.block]) as unknown as ArticleBlock[];
      return <Blocks blocks={inner} preview={preview} depth={depth + 1} />;
    }
  }
}

function Missing({ what }: { what: string }) {
  return <p className="my-4 border border-dashed border-signal p-3 text-sm text-stone-700">Preview: {what} not set — this block is hidden on the live site.</p>;
}

async function ProgressStats({ date, fields, preview }: { date: string | null; fields: string[]; preview: boolean }) {
  const op = await getPublicOperation();
  if (!op) return preview ? <Missing what="public progress (nothing approved yet)" /> : null;
  const day = date ? await getPublishedDay(op.operationId, date) : await latestPublishedDay(op.operationId);
  if (!day) return preview ? <Missing what="stats (they appear once this day is approved and published)" /> : null;
  const wu = op.weightUnit as "LB" | "KG";
  const s = day.stats as Record<string, number | undefined>;
  // Weight as of this day: this day's weigh-in or the latest approved one before it.
  const asOf = day.weightGrams ?? (await db.publishedDay.findFirst({ where: { operationId: op.operationId, revokedAt: null, weightGrams: { not: null }, localDate: { lte: new Date(`${day.date}T00:00:00Z`) } }, orderBy: { localDate: "desc" } }))?.weightGrams ?? null;
  const showW = op.showWeights;
  const lost = showW && asOf != null && op.startWeightGrams ? op.startWeightGrams - asOf : null;
  const goalP = showW && asOf != null && op.startWeightGrams && op.goalWeightGrams && op.startWeightGrams !== op.goalWeightGrams ? Math.max(0, Math.min(100, ((op.startWeightGrams - asOf) / (op.startWeightGrams - op.goalWeightGrams)) * 100)) : null;
  const all: Record<string, [string, string | null]> = {
    day: ["Day", String(day.dayNumber)],
    start: ["Start", showW && op.startWeightGrams ? formatWeight(op.startWeightGrams, wu) : null],
    current: ["Weight", showW && day.weightGrams != null ? formatWeight(day.weightGrams, wu) : null],
    lost: [lost != null && lost < 0 ? "Change" : "Total lost", lost != null ? `${round(fromGrams(Math.abs(lost), wu), 1)} ${weightLabel(wu)}` : null],
    goal: ["Goal", showW && op.goalWeightGrams ? formatWeight(op.goalWeightGrams, wu) : null],
    goalProgress: ["To goal", goalP != null ? `${Math.round(goalP)}%` : null],
    calories: ["Calories", s.calories != null ? s.calories.toLocaleString() : null],
    protein: ["Protein", s.proteinG != null ? `${s.proteinG} g` : null],
    water: ["Water", s.waterMl != null ? formatVolume(s.waterMl, op.volumeUnit as "OZ" | "ML") : null],
    steps: ["Steps", s.steps != null ? s.steps.toLocaleString() : null],
    exercise: ["Exercise", s.exerciseMinutes != null ? formatMinutes(s.exerciseMinutes) : null],
    sleep: ["Sleep", s.sleepMinutes != null ? formatMinutes(s.sleepMinutes) : null],
  };
  const tiles = (fields.length ? fields : ["day", "current", "lost", "goalProgress"]).map((f) => all[f]).filter((t): t is [string, string] => !!t && t[1] != null);
  if (!tiles.length) return null;
  return (
    <section aria-label={`Day ${day.dayNumber} stats`} className="canvas-dark my-8 grid grid-cols-2 gap-px border-2 border-charcoal bg-charcoal sm:grid-cols-4">
      {tiles.map(([l, v]) => (
        <div key={l} className="bg-charcoal p-4 text-bone"><p className="eyebrow !text-[0.68rem] text-stone">{l}</p><p className="font-display text-3xl text-signal">{v}</p></div>
      ))}
      {s.caloriesEstimated ? <p className="col-span-full bg-charcoal px-4 pb-3 text-xs text-stone">Some food entries were estimated.</p> : null}
    </section>
  );
}

async function ChartBlock({ range }: { range: RangeKey }) {
  const op = await getPublicOperation();
  if (!op || !op.showWeights) return null;
  const r = resolveRange(range, op.timezone);
  const days = await getPublishedDays(op.operationId, r.from, r.to);
  const { points, avg } = weightSeries(days);
  if (!points.length) return null;
  const wu = op.weightUnit as "LB" | "KG";
  const m = new Map(points.map((p, i) => [p.date, [p.grams, avg[i].grams]]));
  const data = eachDay(points[0].date, points.at(-1)!.date).map((d) => ({ date: d, weight: m.has(d) ? round(fromGrams(m.get(d)![0], wu), 1) : null, avg: m.has(d) ? round(fromGrams(m.get(d)![1], wu), 1) : null }));
  return <div className="my-8 border-2 border-charcoal bg-white p-3"><WeightChart data={data} unit={weightLabel(wu)} goal={op.goalWeightGrams ? round(fromGrams(op.goalWeightGrams, wu), 1) : null} /></div>;
}

async function FoodDiary({ date, preview }: { date: string | null; preview: boolean }) {
  const op = await getPublicOperation();
  const day = op && date ? await getPublishedDay(op.operationId, date) : null;
  if (!day?.meals.length) return preview ? <Missing what="meals (appear once this day is approved)" /> : null;
  const cats = [...new Set(day.meals.map((m) => m.category))];
  return (
    <div className="my-6 space-y-3">
      {cats.map((c) => (
        <div key={c}>
          <p className="eyebrow !text-[0.72rem] text-mission">{c}</p>
          <ul className="mt-1 divide-y divide-stone-200 border-y border-stone-200">
            {day.meals.filter((m) => m.category === c).map((m, i) => (
              <li key={i} className="flex justify-between gap-3 py-1.5 text-sm"><span>{m.name}{m.isEstimate ? <span className="text-stone-700"> (estimate)</span> : null}</span>{m.calories != null && <span className="text-stone-700">{m.calories} cal{m.proteinG != null ? ` · ${m.proteinG}g P` : ""}</span>}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
