import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { latestArticles, latestVideos } from "@/lib/public/content";
import { MissionGlance } from "@/components/site/MissionGlance";
import { ArticleCard, ImageOrArt, VideoCard, fmtDate } from "@/components/site/cards";
import { PillarIcon } from "@/components/site/PillarIcon";
import { NewsletterForm } from "@/components/site/NewsletterForm";
import { MountainArt } from "@/components/brand/Art";
import { SectionHeading } from "@/components/ui";
import { getPublicOperation, getPublishedDay } from "@/lib/public/progress";
import { formatWeight, formatVolume } from "@/shared/units";
import { fromDbDate } from "@/shared/dates";

export default async function HomePage() {
  const s = await getSettings();
  const h = s.homepage;
  const [log] = h.sections.latestLog ? await latestArticles({ take: 1, type: "MISSION_LOG" }) : [];
  const articles = h.sections.articles ? await latestArticles({ take: 3, homepage: true, excludeIds: log ? [log.id] : [] }) : [];
  const videos = h.sections.videos ? await latestVideos(3, true) : [];
  const op = await getPublicOperation();
  const logDay = log && op && log.missionDate ? await getPublishedDay(op.operationId, fromDbDate(log.missionDate)) : null;

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden border-b-2 border-charcoal">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 pb-10 pt-8 sm:px-6 md:grid-cols-[1.05fr_1fr] md:gap-10 md:py-16">
          <div className="relative z-10">
            <p className="eyebrow text-mission">{h.eyebrow}</p>
            <h1 className="font-display mt-3 text-[3.4rem] text-charcoal sm:text-7xl lg:text-[5.6rem]">
              <span className="block">{h.headline1}</span>
              <span className="block text-mission">{h.headline2}</span>
            </h1>
            <p className="mt-4 font-heading text-base font-extrabold uppercase tracking-[0.08em] text-charcoal sm:text-lg">{h.secondary}</p>
            <p className="mt-4 max-w-xl text-[1.05rem] leading-relaxed text-charcoal/90">{h.supporting}</p>
            <p className="font-display mt-5 text-3xl text-signal [text-shadow:1px_1px_0_#20231E]">{s.brand.slogan}</p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link href="/my-journey" className="btn btn-primary w-full sm:w-auto">{h.primaryCta}</Link>
              <Link href="#newsletter" className="btn btn-dark w-full sm:w-auto">{h.secondaryCta}</Link>
            </div>
          </div>
          <div className="relative">
            <div className="relative aspect-[4/5] overflow-hidden border-2 border-charcoal bg-bone-200 shadow-[8px_8px_0_#20231E] sm:aspect-[5/5] md:aspect-[4/5]">
              {h.heroImageId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/media/${h.heroImageId}`} alt={h.heroImageAlt || "Cody and family on the trail"} className="h-full w-full object-cover" fetchPriority="high" />
              ) : (
                <MountainArt className="h-full w-full bg-[linear-gradient(#f6c48c,#f9e3c4_45%,#f5f0e6)] [&>svg]:h-full [&>svg]:w-full" height={900} seed={4} />
              )}
            </div>
          </div>
        </div>
      </section>

      {h.sections.mission && <MissionGlance />}

      {/* PILLARS */}
      {h.sections.pillars && (
        <section aria-labelledby="pillars-title" className="mx-auto max-w-7xl px-5 py-14 sm:px-6">
          <h2 id="pillars-title" className="sr-only">Three core pillars</h2>
          <div className="grid gap-5 md:grid-cols-3">
            {h.pillars.map((p, i) => (
              <div key={p.key} className={`relative overflow-hidden border-2 border-charcoal p-6 ${i === 1 ? "canvas-green text-white" : i === 2 ? "canvas-dark text-bone" : "bg-[#fffdf8]"}`}>
                <PillarIcon k={p.key} className={`h-12 w-12 ${i === 0 ? "text-mission" : "text-signal"}`} />
                <h3 className="font-display mt-3 text-5xl">{p.title}</h3>
                <p className={`mt-2 text-[1.02rem] ${i === 0 ? "text-charcoal/85" : "opacity-90"}`}>{p.text}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* WHY */}
      {h.sections.why && (
        <section aria-labelledby="why-title" className="canvas-green relative overflow-hidden text-white">
          <div className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-6 md:grid-cols-2 md:items-center">
            <div>
              <p className="eyebrow text-signal">My Why</p>
              <h2 id="why-title" className="font-display mt-2 text-5xl sm:text-6xl">{h.whyTitle}</h2>
              <p className="mt-4 text-lg leading-relaxed text-white/90">{h.whyText}</p>
              <Link href="/my-why" className="btn btn-primary mt-6">Read My Why</Link>
            </div>
            <figure className="border-l-4 border-signal bg-charcoal/25 p-6 sm:p-8">
              <blockquote className="font-heading text-2xl font-bold italic leading-snug sm:text-3xl">“{s.scripture.text}”</blockquote>
              <figcaption className="eyebrow mt-4 text-signal">— {s.scripture.reference} KJV</figcaption>
            </figure>
          </div>
        </section>
      )}

      {/* LATEST MISSION LOG */}
      {h.sections.latestLog && (
        <section aria-labelledby="log-title" className="mx-auto max-w-7xl px-5 py-14 sm:px-6">
          <SectionHeading eyebrow="Daily Mission Logs" title="Latest Mission Log" />
          <h2 id="log-title" className="sr-only">Latest Mission Log</h2>
          {log ? (
            <article className="grid border-2 border-charcoal bg-[#fffdf8] md:grid-cols-2">
              <Link href={`/articles/${log.slug}`} className="block aspect-[16/10] overflow-hidden border-b-2 border-charcoal md:aspect-auto md:border-b-0 md:border-r-2" tabIndex={-1} aria-hidden>
                <ImageOrArt id={log.featuredImageId} seed={2} />
              </Link>
              <div className="flex flex-col p-6 sm:p-8">
                <p className="eyebrow text-mission">{log.dayNumber ? `Day ${log.dayNumber}` : "Mission Log"} · <time dateTime={log.publishedAt?.toISOString()}>{fmtDate(log.publishedAt)}</time></p>
                <h3 className="mt-2 font-heading text-2xl font-extrabold leading-tight sm:text-3xl">{log.title}</h3>
                {log.excerpt && <p className="mt-3 text-charcoal/85">{log.excerpt}</p>}
                {logDay && op && (
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                    {logDay.weightGrams != null && op.showWeights && <MiniStat label="Weigh-in" value={formatWeight(logDay.weightGrams, op.weightUnit as "LB")} />}
                    {typeof logDay.stats.calories === "number" && <MiniStat label="Calories" value={String(logDay.stats.calories)} />}
                    {typeof logDay.stats.waterMl === "number" && <MiniStat label="Water" value={formatVolume(logDay.stats.waterMl as number, "OZ")} />}
                    {typeof logDay.stats.steps === "number" && <MiniStat label="Steps" value={(logDay.stats.steps as number).toLocaleString()} />}
                  </dl>
                )}
                <div className="mt-auto pt-6">
                  <Link href={`/articles/${log.slug}`} className="btn btn-primary w-full sm:w-auto">Read Today&apos;s Full Log</Link>
                </div>
              </div>
            </article>
          ) : (
            <p className="border-2 border-dashed border-stone px-6 py-8 text-center text-stone-700">The first Mission Log is coming soon. <Link className="font-bold text-mission underline" href="#newsletter">Get it by email</Link> when it drops.</p>
          )}
        </section>
      )}

      {/* LATEST ARTICLES */}
      {h.sections.articles && articles.length > 0 && (
        <section aria-labelledby="articles-title" className="border-y-2 border-charcoal bg-bone-200/60">
          <div className="mx-auto max-w-7xl px-5 py-14 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <SectionHeading eyebrow="From the journey" title="Latest Articles" />
              <Link href="/articles" className="mb-6 font-bold uppercase tracking-wider text-mission hover:underline">All articles →</Link>
            </div>
            <h2 id="articles-title" className="sr-only">Latest Articles</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {articles.map((a) => <ArticleCard key={a.id} a={a} />)}
            </div>
          </div>
        </section>
      )}

      {/* VIDEOS */}
      {h.sections.videos && videos.length > 0 && (
        <section aria-labelledby="videos-title" className="mx-auto max-w-7xl px-5 py-14 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SectionHeading eyebrow="Father-son adventures & more" title="Latest Videos" />
            <Link href="/videos" className="mb-6 font-bold uppercase tracking-wider text-mission hover:underline">All videos →</Link>
          </div>
          <h2 id="videos-title" className="sr-only">Latest Videos</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((v) => <VideoCard key={v.id} v={v} />)}
          </div>
        </section>
      )}

      {/* NEWSLETTER */}
      {h.sections.newsletter && (
        <section id="newsletter" aria-labelledby="nl-title" className="canvas-dark relative scroll-mt-20 overflow-hidden text-bone">
          <MountainArt className="pointer-events-none absolute inset-x-0 bottom-0 opacity-25 [&>svg]:h-40 [&>svg]:w-full" sun={false} colors={{ far: "#556B2F", mid: "#353a31", near: "#111310" }} seed={9} />
          <div className="relative mx-auto max-w-3xl px-5 py-16 text-center sm:px-6">
            <p className="eyebrow text-signal">Free daily newsletter</p>
            <h2 id="nl-title" className="font-display mt-2 text-5xl sm:text-6xl">{s.newsletter.title}</h2>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-bone/90">{s.newsletter.copy}</p>
            <div className="mx-auto mt-6 max-w-xl text-left">
              <NewsletterForm source="homepage" dark consentText={s.newsletter.consentText} buttonLabel={s.newsletter.buttonLabel} />
            </div>
          </div>
        </section>
      )}
    </>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-stone-200 bg-bone px-2 py-2">
      <dt className="text-[0.65rem] font-bold uppercase tracking-wider text-stone-700">{label}</dt>
      <dd className="font-display text-xl">{value}</dd>
    </div>
  );
}
