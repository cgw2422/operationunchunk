import { PUBLIC_ISSUE_WHERE } from "@/lib/newsletter/public";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { Container } from "@/components/site/PageParts";
import { NewsletterForm } from "@/components/site/NewsletterForm";
import { BrandImage } from "@/components/brand/BrandImage";
import { MediaImg } from "@/components/site/MediaImg";
import { formatLongDate, fromDbDate } from "@/shared/dates";

export const metadata: Metadata = {
  title: "The Daily Unchunk Newsletter",
  description: "Real progress. Real life. Delivered daily. Get Cody's progress, meals, wins, struggles and faith-based encouragement free in your inbox.",
  alternates: { canonical: "/newsletter" },
};

const paragraphs = (t: string) => t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

export default async function NewsletterPage() {
  const s = await getSettings();
  const n = s.newsletter;
  const ph = s.photos;
  // Only issues published to the website appear publicly; development samples never do.
  const issues = await db.newsletterIssue.findMany({
    where: PUBLIC_ISSUE_WHERE,
    orderBy: { issueNumber: "desc" },
    take: 30,
    select: { issueNumber: true, subject: true, issueDate: true, previewText: true, coverImageId: true },
  });
  const [featured, ...past] = issues;
  const benefits = n.benefits.split("\n").map((b) => b.trim()).filter(Boolean);
  const artwork = ph.newsletterArtworkId ? `/media/${ph.newsletterArtworkId}?w=1440` : "/brand/og-default.webp";
  const form = (source: string) => <NewsletterForm source={source} dark consentText={n.consentText} buttonLabel={`${n.buttonLabel} →`} />;

  return (
    <>
      {/* MASTHEAD — the publication's own artwork with the signup form up front */}
      <section aria-labelledby="nl-title" className="canvas-dark relative isolate overflow-hidden text-bone">
        <div className="mx-auto grid max-w-[1240px] items-center gap-8 px-4 pb-12 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pb-16">
          <div id="join" className="scroll-mt-28">
            <p className="font-display text-xl text-signal sm:text-2xl">Free · Daily · Unsubscribe anytime</p>
            <h1 id="nl-title" className="font-display mt-1 text-[3.2rem] leading-[0.88] sm:text-7xl">
              <span className="swoosh inline-block pb-[0.18em] [background-size:85%_0.14em]">{n.title}</span>
            </h1>
            <p className="mt-4 font-heading text-xl font-extrabold italic sm:text-2xl">{n.tagline}</p>
            <p className="mt-3 max-w-xl text-bone/90">{n.copy}</p>
            <div className="mt-6 max-w-xl rounded-xl border-2 border-bone/25 bg-charcoal/50 p-4 sm:p-5">
              <h2 className="sr-only">Subscribe</h2>
              {form("newsletter")}
              <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-bone/75">{n.freeNote}</p>
            </div>
          </div>
          <figure className="mx-auto w-full max-w-[560px] lg:max-w-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={artwork}
              alt={ph.newsletterArtworkId ? ph.newsletterArtworkAlt || `${n.title} artwork` : `${n.title} — Less Chunk. More Life. Faith, family, health.`}
              width={1200}
              height={630}
              fetchPriority="high"
              className="w-full rotate-[1.5deg] rounded-lg border-4 border-bone shadow-[0_18px_40px_-16px_rgba(0,0,0,.8)]"
            />
          </figure>
        </div>
      </section>

      {/* PERSONAL INTRODUCTION + WHAT YOU GET */}
      <Container className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <section aria-labelledby="intro-title" className="grid gap-6 sm:grid-cols-[180px_1fr] sm:items-start">
          <div className="mx-auto w-[180px] sm:mx-0">
            {ph.founderImageId ? (
              <figure className="polaroid rotate-[-2deg]">
                <MediaImg id={ph.founderImageId} alt={ph.founderImageAlt || "Cody"} focus={ph.founderImageFocus} sizes="180px" max={640} className="aspect-[4/5] w-full object-cover" />
              </figure>
            ) : (
              <BrandImage asset="circle" height={176} alt="" className="mx-auto" />
            )}
          </div>
          <div>
            <h2 id="intro-title" className="font-display text-4xl"><span className="swoosh inline-block pb-[0.2em] [background-size:100%_0.18em]">{n.introTitle}</span></h2>
            <div className="mt-3 space-y-3 text-[1.02rem] leading-relaxed text-charcoal/90">
              {paragraphs(n.personalIntro).map((p, i) => <p key={i}>{p}</p>)}
            </div>
            <p className="mt-4 font-heading font-extrabold italic text-mission">— Cody</p>
          </div>
        </section>
        <section aria-labelledby="get-title" className="rounded-xl border border-stone-200 bg-[#fffdf8] p-6 shadow-[0_8px_22px_-14px_rgba(32,35,30,.55)] sm:p-7">
          <h2 id="get-title" className="font-display text-3xl sm:text-4xl">What you&apos;ll get</h2>
          <ul className="mt-4 space-y-3">
            {benefits.map((b) => (
              <li key={b} className="flex gap-3">
                <svg viewBox="0 0 24 24" width="22" height="22" className="mt-0.5 shrink-0 text-mission" aria-hidden><circle cx="12" cy="12" r="11" fill="currentColor" /><path d="m7 12.5 3.2 3.2L17.5 8.5" fill="none" stroke="#F5F0E6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <span className="font-semibold">{b}</span>
              </li>
            ))}
          </ul>
          <p className="mt-5 border-t border-stone-200 pt-4 text-sm text-stone-700">{n.freeNote}</p>
        </section>
      </Container>

      {/* REAL LIFE — supporting lifestyle photo */}
      {ph.newsletterLifestyleImageId && (
        <Container className="mt-14 sm:mt-20">
          <section aria-labelledby="life-title" className="paper grid items-center gap-8 rounded-xl border border-stone-200 p-6 shadow-[0_8px_22px_-14px_rgba(32,35,30,.55)] sm:p-8 md:grid-cols-[1.15fr_1fr] md:gap-12">
            <figure className="polaroid relative mx-auto w-full max-w-[560px] rotate-[-1.2deg] !pb-3">
              <span aria-hidden className="tape -top-3 left-8 rotate-[-4deg]" />
              <MediaImg id={ph.newsletterLifestyleImageId} alt={ph.newsletterLifestyleImageAlt} focus={ph.newsletterLifestyleImageFocus} sizes="(min-width: 1024px) 560px, 90vw" className="aspect-[4/3] w-full object-cover" />
            </figure>
            <div>
              <h2 id="life-title" className="font-display text-4xl sm:text-5xl"><span className="swoosh inline-block pb-[0.2em] [background-size:100%_0.18em]">{n.lifestyleTitle}</span></h2>
              <div className="mt-4 space-y-3 text-[1.05rem] leading-relaxed text-charcoal/90">{paragraphs(n.lifestyleText).map((p, i) => <p key={i}>{p}</p>)}</div>
              <Link href="#join" className="btn btn-primary mt-6 rounded-md">{n.buttonLabel}</Link>
            </div>
          </section>
        </Container>
      )}

      {/* FEATURED ISSUE — only once a real issue has been sent */}
      {featured && (
        <section aria-labelledby="feat-title" className="bg-bone-200">
          <div className="mx-auto grid max-w-[1240px] items-center gap-6 px-4 py-12 sm:px-6 md:grid-cols-[1.1fr_1fr]">
            <Link href={`/newsletter/issues/${featured.issueNumber}`} className="block overflow-hidden rounded-lg border-2 border-charcoal" tabIndex={-1} aria-hidden>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={featured.coverImageId ? `/media/${featured.coverImageId}?w=828` : artwork} alt="" loading="lazy" className="aspect-[1200/630] w-full object-cover" />
            </Link>
            <div>
              <p className="font-nav text-mission">Latest issue · #{String(featured.issueNumber).padStart(3, "0")} · {formatLongDate(fromDbDate(featured.issueDate))}</p>
              <h2 id="feat-title" className="mt-1 font-heading text-3xl font-extrabold leading-tight">
                <Link href={`/newsletter/issues/${featured.issueNumber}`} className="hover:text-mission">{featured.subject}</Link>
              </h2>
              {featured.previewText && <p className="mt-2 text-charcoal/85">{featured.previewText}</p>}
              <Link href={`/newsletter/issues/${featured.issueNumber}`} className="btn btn-outline mt-5 rounded-md border-charcoal">Read this issue →</Link>
            </div>
          </div>
        </section>
      )}

      {/* ARCHIVE */}
      <Container narrow>
        <h2 className="font-display text-4xl">{featured ? "Previous Issues" : "The Archive"}</h2>
        {issues.length === 0 ? (
          <p className="mt-3 text-stone-700">Issue #1 is on its way. Subscribe above and it&apos;ll be waiting in your inbox the morning it goes out.</p>
        ) : past.length === 0 ? (
          <p className="mt-3 text-stone-700">More issues are on the way. Subscribe so you don&apos;t miss the next one.</p>
        ) : (
          <ul className="mt-5 divide-y divide-stone-200 border-y-2 border-charcoal">
            {past.map((i) => (
              <li key={i.issueNumber} className="py-3">
                <Link href={`/newsletter/issues/${i.issueNumber}`} className="group block">
                  <span className="eyebrow !text-[0.7rem] text-mission">Issue #{String(i.issueNumber).padStart(3, "0")} · {formatLongDate(fromDbDate(i.issueDate))}</span>
                  <span className="block font-heading text-lg font-extrabold group-hover:text-mission">{i.subject}</span>
                  {i.previewText && <span className="block text-sm text-stone-700">{i.previewText}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <aside aria-label={`Subscribe to ${n.title}`} className="canvas-green mt-12 rounded-xl p-6 text-bone sm:p-8">
          <p className="font-display text-3xl sm:text-4xl">Don&apos;t miss tomorrow&apos;s issue.</p>
          <p className="mt-1 text-bone/90">{n.tagline}</p>
          <div className="mt-4">{form("newsletter")}</div>
        </aside>
      </Container>
    </>
  );
}
