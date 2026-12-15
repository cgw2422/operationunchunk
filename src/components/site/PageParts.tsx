import Link from "next/link";
import type { ReactNode } from "react";
import { sanitizeRich } from "@/lib/sanitize";
import { ArticleCard } from "./cards";
import type { ArticleCard as ArticleCardT } from "@/lib/public/content";
import { cx, EmptyState } from "@/components/ui";

export function PageHero({ eyebrow, title, subtitle, children }: { eyebrow?: string; title: string; subtitle?: string | null; children?: ReactNode }) {
  return (
    <header className="relative isolate overflow-hidden bg-charcoal text-bone">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/art/hero-landscape.svg" alt="" aria-hidden className="absolute inset-0 -z-20 h-full w-full object-cover object-bottom" />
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

export interface PageSection { id: string; heading: string; body?: string; scriptureRef?: string; scriptureText?: string; imageId?: string | null; imageAlt?: string }

/** Renders editable Page sections. Sections with no body, scripture or image are hidden. */
export function PageSections({ sections }: { sections: PageSection[] }) {
  const visible = sections.filter((s) => (s.body && s.body.replace(/<[^>]+>/g, "").trim()) || s.scriptureText || s.imageId);
  if (!visible.length) return <EmptyState title="Coming soon">This page is being written. Check back soon.</EmptyState>;
  return (
    <div className="space-y-14">
      {visible.map((s) => (
        <section key={s.id} id={s.id} aria-labelledby={`h-${s.id}`} className="scroll-mt-24">
          <h2 id={`h-${s.id}`} className="font-display text-3xl sm:text-4xl"><span className="swoosh inline-block pb-[0.2em] [background-size:100%_0.18em]">{s.heading}</span></h2>
          {s.body && <div className="prose-unchunk mt-3" dangerouslySetInnerHTML={{ __html: sanitizeRich(s.body) }} />}
          {s.imageId && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/media/${s.imageId}`} alt={s.imageAlt ?? ""} loading="lazy" className="mt-5 w-full rounded-lg" />
          )}
          {s.scriptureText && (
            <figure className="canvas-green mt-6 rounded-lg px-5 pb-5 pt-5 text-center text-bone">
              <blockquote className="font-heading text-lg font-bold italic sm:text-xl">“{s.scriptureText}”</blockquote>
              <figcaption className="mt-3"><span className="font-nav inline-block rounded bg-signal px-3 py-0.5 text-charcoal">{s.scriptureRef} KJV</span></figcaption>
            </figure>
          )}
        </section>
      ))}
    </div>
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

export function NewsletterCta() {
  return (
    <aside className="canvas-green mt-16 rounded-xl p-6 text-bone shadow-[0_10px_30px_-14px_rgba(32,35,30,.7)] sm:p-8">
      <p className="font-display text-xl text-signal">The Daily Unchunk</p>
      <p className="mt-1 font-display text-3xl sm:text-4xl">Follow the mission in your inbox.</p>
      <Link href="/newsletter" className="btn btn-primary mt-4 rounded-md">Join the Mission →</Link>
    </aside>
  );
}
