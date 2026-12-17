import Link from "next/link";
import type { ReactNode } from "react";
import { sanitizeRich } from "@/lib/sanitize";
import { ArticleCard } from "./cards";
import type { ArticleCard as ArticleCardT } from "@/lib/public/content";
import { cx, EmptyState } from "@/components/ui";
import { getSettings, slotPhoto as settingsSlotPhoto, galleryPhotos, type PhotoSlot, type GallerySlot } from "@/lib/settings";
import { MediaImg } from "./MediaImg";
import { PhotoGallery } from "./PhotoGallery";
import { NewsletterForm } from "./NewsletterForm";
import { db } from "@/lib/db";
import { latestArticles } from "@/lib/public/content";
import { getPublicOperation } from "@/lib/public/progress";
import { formatShortDate } from "@/shared/dates";

/**
 * Page header. Shows the page's header photo from Admin → Settings → Photos (keyed by `path`) with its
 * focal point, or the branded landscape artwork when there is no photo.
 */
export async function PageHero({ eyebrow, title, subtitle, children, path }: { eyebrow?: string; title: string; subtitle?: string | null; children?: ReactNode; path?: string }) {
  const photo = path ? (await getSettings()).photos.pageHeaders[path] : undefined;
  return (
    <header className="relative isolate overflow-hidden bg-charcoal text-bone">
      {photo?.imageId ? (
        <MediaImg id={photo.imageId} alt="" priority sizes="100vw" focus={photo.focus} className="absolute inset-0 -z-20 h-full w-full object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/brand/art/hero-landscape.svg" alt="" aria-hidden className="absolute inset-0 -z-20 h-full w-full object-cover object-bottom" />
      )}
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(20,22,18,.9)_0%,rgba(20,22,18,.72)_50%,rgba(20,22,18,.35)_100%)]" />
      <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-12 sm:px-6 sm:pb-20 sm:pt-16">
        {eyebrow && <p className="font-display text-xl text-signal sm:text-2xl">{eyebrow}</p>}
        <h1 className="font-display mt-1 text-5xl leading-[0.9] sm:text-7xl"><span className="swoosh inline-block pb-[0.18em] [background-size:80%_0.14em]">{title}</span></h1>
        {subtitle && <p className="mt-4 max-w-2xl font-heading text-lg font-bold text-bone/90 sm:text-xl">{subtitle}</p>}
        {children}
      </div>
    </header>
  );
}

export interface PageSection {
  id: string;
  heading: string;
  body?: string;
  scriptureRef?: string;
  scriptureText?: string;
  /** Personal commentary shown beneath the scripture. */
  commentary?: string;
  imageId?: string | null;
  imageAlt?: string;
  imageFocus?: string;
  imageLayout?: "wide" | "left" | "right";
  /** Falls back to a named photo from Settings → Photos. */
  photoSlot?: PhotoSlot;
  /** Gallery sections show a gallery from Settings → Photos. */
  gallerySlot?: GallerySlot;
  kind?: "text" | "timeline" | "newsletter" | "gallery";
  /** Kept in the editor but not shown on the site. */
  hidden?: boolean;
  /** Writing ideas shown only in the editor. */
  prompt?: string;
}

const hasText = (html?: string) => !!html && !!html.replace(/<[^>]+>/g, "").trim();

/**
 * Renders editable Page sections. Text sections with no words, scripture or photo are hidden, so a page
 * only shows what has actually been written. Timeline and newsletter sections are live blocks.
 */
export async function PageSections({ sections, source = "other" }: { sections: PageSection[]; source?: string }) {
  const { photos } = await getSettings();
  const slotPhoto = (s: PageSection) => (s.imageId ? { id: s.imageId, alt: s.imageAlt ?? "", focus: s.imageFocus ?? "50% 50%" } : settingsSlotPhoto(photos, s.photoSlot));
  const gallery = (s: PageSection) => galleryPhotos(photos, s.gallerySlot);
  const visible = sections.filter((s) => !s.hidden && (s.kind === "timeline" || s.kind === "newsletter" || (s.kind === "gallery" ? gallery(s).length > 0 : hasText(s.body) || s.scriptureText || hasText(s.commentary) || slotPhoto(s))));
  const written = visible.filter((s) => !s.kind || s.kind === "text" || s.kind === "gallery");
  return (
    <div className="space-y-16">
      {!written.length && <EmptyState title="This story is still being written">Check back soon — or subscribe and you&apos;ll hear it first.</EmptyState>}
      {visible.map((s) => {
        if (s.kind === "newsletter") return <NewsletterCta key={s.id} title={s.heading} text={hasText(s.body) ? s.body!.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : undefined} source={source} className="!mt-0" />;
        const heading = (
          <h2 id={`h-${s.id}`} className="font-display text-3xl sm:text-4xl"><span className="swoosh inline-block pb-[0.2em] [background-size:100%_0.18em]">{s.heading}</span></h2>
        );
        if (s.kind === "gallery") return (
          <section key={s.id} id={s.id} aria-labelledby={`h-${s.id}`} className="scroll-mt-28">
            {heading}
            {hasText(s.body) && <div className="prose-unchunk mt-3" dangerouslySetInnerHTML={{ __html: sanitizeRich(s.body!) }} />}
            <PhotoGallery items={gallery(s)} label={s.heading || "Photos"} />
            {s.gallerySlot === "adventures" && <AdventureStories />}
          </section>
        );
        if (s.kind === "timeline") return <section key={s.id} id={s.id} aria-labelledby={`h-${s.id}`} className="scroll-mt-28">{heading}{hasText(s.body) && <div className="prose-unchunk mt-3" dangerouslySetInnerHTML={{ __html: sanitizeRich(s.body!) }} />}<ProgressTimeline /></section>;
        const photo = slotPhoto(s);
        const layout = photo ? s.imageLayout ?? "wide" : "wide";
        const img = photo && (
          <figure className={cx("polaroid relative", layout === "wide" ? "mt-6 !pb-3" : "mx-auto w-full max-w-[340px] md:mx-0", layout === "left" && "md:rotate-[-1.5deg]", layout === "right" && "md:rotate-[1.5deg]")}>
            {layout !== "wide" && <span aria-hidden className="tape -top-3 left-1/2 -translate-x-1/2 rotate-[-3deg]" />}
            <MediaImg id={photo.id} alt={photo.alt} focus={photo.focus} sizes={layout === "wide" ? "(min-width: 896px) 860px, 92vw" : "(min-width: 768px) 340px, 92vw"} className={cx("w-full object-cover", layout === "wide" ? "aspect-[3/2]" : "aspect-[4/5]")} />
          </figure>
        );
        const text = (
          <>
            {hasText(s.body) && <div className="prose-unchunk mt-3" dangerouslySetInnerHTML={{ __html: sanitizeRich(s.body!) }} />}
            {layout === "wide" && img}
            {s.scriptureText && (
              <figure className="canvas-green mt-6 rounded-lg px-5 pb-5 pt-5 text-center text-bone">
                <blockquote className="font-heading text-lg font-bold italic sm:text-xl">“{s.scriptureText}”</blockquote>
                <figcaption className="mt-3"><span className="font-nav inline-block rounded bg-signal px-3 py-0.5 text-charcoal">{s.scriptureRef} KJV</span></figcaption>
              </figure>
            )}
            {hasText(s.commentary) && <div className="prose-unchunk mt-5 border-l-4 border-signal pl-5" dangerouslySetInnerHTML={{ __html: sanitizeRich(s.commentary!) }} />}
          </>
        );
        return (
          <section key={s.id} id={s.id} aria-labelledby={`h-${s.id}`} className="scroll-mt-28">
            {layout === "wide" ? <>{heading}{text}</> : (
              <div className={cx("grid gap-6 md:items-start md:gap-10", layout === "left" ? "md:grid-cols-[minmax(0,300px)_1fr]" : "md:grid-cols-[1fr_minmax(0,300px)]")}>
                <div className={layout === "left" ? "md:order-2" : undefined}>{heading}{text}</div>
                <div className={layout === "left" ? "md:order-1 md:pt-2" : "md:pt-2"}>{img}</div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export const ADVENTURES_CATEGORY = "dad-and-eli-adventures";

/** Published Dad & Eli Adventures stories, shown under the gallery once there are any. */
async function AdventureStories() {
  const stories = await latestArticles({ take: 3, category: ADVENTURES_CATEGORY });
  if (!stories.length) return null;
  return (
    <div className="mt-10">
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{stories.map((a) => <ArticleCard key={a.id} a={a} />)}</div>
      <p className="mt-5"><Link href={`/articles?category=${ADVENTURES_CATEGORY}`} className="font-nav text-sm underline decoration-signal decoration-2 underline-offset-4">More Dad &amp; Eli Adventures →</Link></p>
    </div>
  );
}

/** Live timeline of the public journey: the start, published mission logs and milestones. */
export async function ProgressTimeline() {
  const op = await getPublicOperation();
  const [logs, milestones] = await Promise.all([
    latestArticles({ take: 8, type: "MISSION_LOG" }),
    db.publicMilestone.findMany({ where: { revokedAt: null }, orderBy: { achievedOn: "desc" }, take: 8, select: { id: true, title: true, achievedOn: true } }),
  ]);
  type Ev = { key: string; date: string; label: string; title: string; href?: string; tone: "start" | "log" | "milestone" };
  const ev: Ev[] = [
    ...logs.map((l) => ({ key: l.id, date: (l.publishedAt ?? new Date()).toISOString().slice(0, 10), label: l.dayNumber ? `Day ${l.dayNumber}` : "Mission log", title: l.title, href: `/articles/${l.slug}`, tone: "log" as const })),
    ...milestones.map((m) => ({ key: m.id, date: m.achievedOn.toISOString().slice(0, 10), label: "Milestone", title: m.title, href: "/milestones", tone: "milestone" as const })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  if (op) ev.push({ key: "start", date: op.startDate.toISOString().slice(0, 10), label: "Day 1", title: "The mission begins", tone: "start" });
  if (!ev.length) {
    return (
      <div className="mt-5 rounded-lg border-2 border-dashed border-stone px-6 py-7 text-center">
        <p className="text-charcoal/85">The timeline starts on day one. Every log and milestone will be added here as the journey unfolds.</p>
        <Link href="/newsletter#join" className="btn btn-primary btn-sm mt-4 rounded-md">Follow from day one</Link>
      </div>
    );
  }
  return (
    <ol className="mt-6 border-l-4 border-mission pl-6">
      {ev.map((e) => (
        <li key={e.key} className="relative pb-6 last:pb-0">
          <span aria-hidden className={cx("absolute -left-[2.15rem] top-1 h-5 w-5 rounded-full border-4 border-bone", e.tone === "milestone" ? "bg-signal" : e.tone === "start" ? "bg-charcoal" : "bg-mission")} />
          <p className="font-nav text-sm text-stone-700">{e.label} · {formatShortDate(e.date)}</p>
          <p className="font-heading text-lg font-extrabold">{e.href ? <Link href={e.href} className="hover:text-mission">{e.title}</Link> : e.title}</p>
        </li>
      ))}
    </ol>
  );
}

export function ArticleGrid({ items, empty }: { items: ArticleCardT[]; empty: { title: string; description: string } }) {
  if (!items.length) return <EmptyState title={empty.title}>{empty.description}</EmptyState>;
  return <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{items.map((a) => <ArticleCard key={a.id} a={a} />)}</div>;
}

export function Pagination({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-2">
      {page > 1 ? <Link className="btn btn-outline btn-sm" href={href(page - 1)} rel="prev">← Newer</Link> : <span />}
      <span className="px-3 text-sm font-semibold">Page {page} of {pages}</span>
      {page < pages ? <Link className="btn btn-outline btn-sm" href={href(page + 1)} rel="next">Older →</Link> : <span />}
    </nav>
  );
}

export function Container({ children, narrow, className }: { children: ReactNode; narrow?: boolean; className?: string }) {
  return <div className={cx("mx-auto px-4 py-12 sm:px-6 sm:py-16", narrow ? "max-w-3xl" : "max-w-6xl", className)}>{children}</div>;
}

/**
 * Contextual newsletter signup with the form inline (no popups). `title` speaks to the page it's on,
 * e.g. "Follow my progress by email." on the progress page.
 */
export async function NewsletterCta({ title = "Follow along with The Daily UnChunk.", text, source = "other", className }: { title?: string; text?: string; source?: string; className?: string }) {
  const s = await getSettings();
  return (
    <aside aria-label={`Subscribe to ${s.newsletter.title}`} className={cx("canvas-green mt-16 grid gap-5 rounded-xl p-6 text-bone shadow-[0_10px_30px_-14px_rgba(32,35,30,.7)] sm:p-8 md:grid-cols-[1fr_1.1fr] md:items-center md:gap-8", className)}>
      <div>
        <p className="font-display text-xl text-signal">{s.newsletter.title} · Free</p>
        <p className="mt-1 font-display text-3xl leading-[0.95] sm:text-4xl">{title}</p>
        <p className="mt-2 text-[0.98rem] text-bone/90">{text || s.newsletter.tagline}</p>
      </div>
      <NewsletterForm source={source} dark consentText={s.newsletter.consentText} buttonLabel={`${s.newsletter.buttonLabel} →`} />
    </aside>
  );
}
