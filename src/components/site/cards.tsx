import Link from "next/link";
import { MediaImg } from "./MediaImg";
import type { ArticleCard as ArticleCardT } from "@/lib/public/content";
import { MountainArt } from "@/components/brand/Art";
import { cx } from "@/components/ui";
import { getSettings } from "@/lib/settings";

export function fmtDate(d: Date | null | undefined) {
  if (!d) return "";
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
}

const TYPE_LABEL: Record<string, string> = {
  MISSION_LOG: "Mission Log",
  DEVOTIONAL: "Faith for the Journey",
  RECIPE: "Recipe",
  WEEKLY_DEBRIEF: "Weekly Debrief",
  MONTHLY_RECAP: "Monthly Recap",
};

export function articleKicker(a: Pick<ArticleCardT, "type" | "categories" | "dayNumber">) {
  if (a.type === "MISSION_LOG" && a.dayNumber) return `Mission Log · Day ${a.dayNumber}`;
  return a.categories[0]?.category.name ?? TYPE_LABEL[a.type] ?? "Article";
}

export function ImageOrArt({ id, alt, className, seed, style }: { id?: string | null; alt?: string; className?: string; seed?: number; style?: React.CSSProperties }) {
  if (id)
    return <MediaImg id={id} alt={alt ?? ""} sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw" max={1080} style={style} className={cx("h-full w-full object-cover", className)} />;
  return <MountainArt seed={seed} className={cx("h-full w-full bg-bone-200 [&>svg]:h-full [&>svg]:w-full", className)} />;
}

export async function ArticleCard({ a, large = false }: { a: ArticleCardT; large?: boolean }) {
  const ph = (await getSettings()).photos;
  const imgId = a.featuredImageId ?? ph.defaultArticleImageId;
  return (
    <article className={cx("group flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-[#fffdf8] shadow-[0_8px_22px_-14px_rgba(32,35,30,.55)]", large && "md:flex-row")}>
      <Link href={`/articles/${a.slug}`} className={cx("block aspect-[16/10] overflow-hidden", large && "md:aspect-auto md:w-1/2")} tabIndex={-1} aria-hidden>
        <ImageOrArt id={imgId} seed={a.title.length} style={a.featuredImageId ? undefined : { objectPosition: ph.defaultArticleImageFocus }} className="transition duration-300 group-hover:scale-[1.03]" />
      </Link>
      <div className={cx("flex flex-1 flex-col p-4 sm:p-5", large && "md:justify-center md:p-8")}>
        <p className="font-nav text-[0.85rem] text-mission">{articleKicker(a)}</p>
        <h3 className={cx("mt-1.5 font-heading font-extrabold leading-tight", large ? "text-2xl sm:text-3xl" : "text-lg")}>
          <Link href={`/articles/${a.slug}`} className="hover:text-mission">{a.title}</Link>
        </h3>
        {a.excerpt && <p className="mt-2 line-clamp-3 text-sm text-stone-700">{a.excerpt}</p>}
        <div className="mt-auto flex items-center justify-between gap-3 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-700">
            <time dateTime={a.publishedAt?.toISOString()}>{fmtDate(a.publishedAt)}</time>
          </p>
          <Link href={`/articles/${a.slug}`} className="text-sm font-bold uppercase tracking-wider text-mission hover:underline">
            Read Article <span aria-hidden>→</span><span className="sr-only">: {a.title}</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

export const PLATFORM_NAME: Record<string, string> = { TIKTOK: "TikTok", YOUTUBE: "YouTube", INSTAGRAM: "Instagram", FACEBOOK: "Facebook" };

export function VideoCard({ v }: { v: { id: string; title: string; description: string | null; platform: string; url: string; thumbnailId: string | null; viewCount: number | null; viewCountAsOf: Date | null } }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-[#fffdf8] shadow-[0_8px_22px_-14px_rgba(32,35,30,.55)]">
      <a href={v.url} target="_blank" rel="noopener noreferrer" className="relative block aspect-[4/5] overflow-hidden sm:aspect-[9/12]" aria-label={`Watch “${v.title}” on ${PLATFORM_NAME[v.platform]} (opens in a new tab)`}>
        <ImageOrArt id={v.thumbnailId} alt="" seed={v.title.length + 3} />
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-signal text-charcoal shadow-lg">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          </span>
        </span>
        <span className="absolute left-2 top-2 rounded-[2px] bg-charcoal px-2 py-1 text-[0.7rem] font-bold uppercase tracking-wider text-bone">{PLATFORM_NAME[v.platform]}</span>
      </a>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-heading font-extrabold leading-tight">{v.title}</h3>
        {v.description && <p className="mt-1.5 line-clamp-2 text-sm text-stone-700">{v.description}</p>}
        {v.viewCount != null && v.viewCountAsOf && (
          <p className="mt-2 text-xs text-stone-700">{v.viewCount.toLocaleString()} views as of {fmtDate(v.viewCountAsOf)}</p>
        )}
        <a href={v.url} target="_blank" rel="noopener noreferrer" className="mt-auto pt-3 text-sm font-bold uppercase tracking-wider text-mission hover:underline">
          Watch on {PLATFORM_NAME[v.platform]} →
        </a>
      </div>
    </article>
  );
}
