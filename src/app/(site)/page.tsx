import { TikTokCreatorEmbed } from "@/components/site/TikTokCreatorEmbed";
import { parseTikTokProfile } from "@/shared/video";
import Link from "next/link";
import type { Metadata } from "next";
import { jsonLd } from "@/lib/public/jsonld";
import { siteUrl } from "@/lib/env";
import { MediaImg } from "@/components/site/MediaImg";
import { mediaSrcSet } from "@/shared/media-url";
import { getSettings } from "@/lib/settings";
import { latestArticles, latestVideos } from "@/lib/public/content";
import { MissionGlance } from "@/components/site/MissionGlance";
import { ArticleCard, PLATFORM_NAME, fmtDate } from "@/components/site/cards";
import { PillarIcon } from "@/components/site/PillarIcon";
import { NewsletterForm } from "@/components/site/NewsletterForm";
import { getPublicOperation, getPublishedDay } from "@/lib/public/progress";
import { formatWeight, formatVolume } from "@/shared/units";
import { fromDbDate } from "@/shared/dates";

const PILLAR_STYLE = [
  { card: "canvas-green text-bone", icon: "text-bone", swoosh: "swoosh" },
  { card: "canvas-dark text-bone", icon: "text-bone", swoosh: "swoosh" },
  { card: "bg-signal text-charcoal", icon: "text-charcoal", swoosh: "swoosh-bone swoosh" },
];

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function HomePage() {
  const s = await getSettings();
  const h = s.homepage;
  const [log] = h.sections.latestLog ? await latestArticles({ take: 1, type: "MISSION_LOG" }) : [];
  const articles = h.sections.articles ? await latestArticles({ take: 3, homepage: true, excludeIds: log ? [log.id] : [] }) : [];
  const tiktok = parseTikTokProfile(s.videos.tiktokProfileUrl);
  const tiktokEmbed = h.sections.videos && s.videos.homepageEmbed ? tiktok : null;
  const videos = h.sections.videos && !tiktokEmbed ? await latestVideos(3, true) : [];
  const op = await getPublicOperation();
  const logDay = log && op && log.missionDate ? await getPublishedDay(op.operationId, fromDbDate(log.missionDate)) : null;
  const heroAlt = h.heroImageAlt || "";
  const intro = h.intro.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  // Focal points: the phone crop uses the phone photo's focus (or the desktop photo's when there's no phone photo).
  const focus = { "--fd": h.heroImageFocus || "50% 50%", "--fm": h.heroImageMobileId ? h.heroImageMobileFocus || "50% 50%" : h.heroImageFocus || "50% 50%" } as React.CSSProperties;
  const hasPhoto = Boolean(h.heroImageId || h.heroImageMobileId);

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": siteUrl("/#org"), name: "Operation Unchunk", url: siteUrl("/"), logo: siteUrl("/brand/logo-primary-480.png"), sameAs: Object.values(s.social).filter(Boolean) },
      { "@type": "WebSite", "@id": siteUrl("/#site"), name: "Operation Unchunk", url: siteUrl("/"), publisher: { "@id": siteUrl("/#org") } },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(ld)} />
      {/* HERO — with a photo: stacked above the headline below 1280px, filling the right side on wider screens.
          Without one: full-bleed branded landscape artwork. */}
      <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-charcoal text-bone">
        {hasPhoto ? (
          <div className="relative xl:absolute xl:inset-y-0 xl:right-0 xl:-z-20 xl:w-[60%]">
            <picture>
              {h.heroImageMobileId && h.heroImageId && <source media="(max-width: 1279px)" srcSet={mediaSrcSet(h.heroImageMobileId, 1440)} sizes="100vw" />}
              <MediaImg
                id={(h.heroImageId || h.heroImageMobileId)!}
                alt={heroAlt}
                priority
                max={1440}
                sizes="(min-width: 1280px) 60vw, 100vw"
                style={focus}
                className="aspect-[4/3] max-h-[78vh] w-full object-cover object-[var(--fm)] xl:aspect-auto xl:h-full xl:max-h-none xl:object-[var(--fd)]"
              />
            </picture>
            {/* phones, tablets and small laptops: fade the bottom of the photo into the headline area */}
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-[linear-gradient(180deg,rgba(32,35,30,0)_0%,#20231E_100%)] xl:hidden" />
            {/* desktop: dark only along the left edge, where the text runs */}
            <div aria-hidden className="absolute inset-0 hidden bg-[linear-gradient(90deg,#20231E_0%,rgba(32,35,30,.8)_12%,rgba(32,35,30,.25)_34%,rgba(32,35,30,0)_55%),linear-gradient(0deg,rgba(32,35,30,.45)_0%,rgba(32,35,30,0)_30%)] xl:block" />
          </div>
        ) : (
          <>
            <picture className="absolute inset-0 -z-20">
              <source media="(max-width: 767px)" srcSet="/brand/art/hero-landscape-mobile.svg" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/art/hero-landscape.svg" alt="" className="h-full w-full object-cover object-[70%_center] md:object-center" fetchPriority="high" decoding="async" />
            </picture>
            {/* legibility scrim: strongest behind the text column */}
            <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(20,22,18,.88)_0%,rgba(20,22,18,.7)_38%,rgba(20,22,18,.15)_70%,rgba(20,22,18,0)_100%)] max-md:bg-[linear-gradient(180deg,rgba(20,22,18,.55)_0%,rgba(20,22,18,.72)_55%,rgba(20,22,18,.85)_100%)]" />
          </>
        )}
        <div className={hasPhoto ? "relative mx-auto max-w-[1440px] px-5 pb-20 pt-2 sm:px-8 sm:pb-24 lg:px-12 lg:pb-28 xl:pt-20" : "mx-auto max-w-[1440px] px-5 pb-20 pt-12 sm:px-8 sm:pb-24 sm:pt-16 lg:px-12 lg:pb-28 lg:pt-20"}>
          <div className={hasPhoto ? "max-w-[660px]" : "max-w-[640px]"}>
            <p className="font-display text-xl text-signal sm:text-2xl lg:text-[1.75rem]">{h.eyebrow}</p>
            <h1 id="hero-title" className="font-display mt-2 text-[3rem] leading-[0.9] text-bone [text-shadow:0_2px_12px_rgba(0,0,0,.35)] min-[400px]:text-[3.4rem] sm:text-7xl lg:text-[5.4rem]">
              <span className="block">{h.headline1}</span>
              <span className="swoosh inline-block pr-2 pb-[0.18em] [background-size:92%_0.16em]">{h.headline2}</span>
            </h1>
            <p className="mt-5 text-[1.05rem] font-medium text-bone/95 sm:text-xl">{h.secondary}</p>
            <p className="mt-1.5 font-heading text-xl font-extrabold italic sm:text-2xl">{s.brand.slogan}</p>
            {intro.length > 0 && (
              <div className="mt-5 max-w-xl space-y-3 text-[0.98rem] leading-relaxed text-bone/90 sm:text-[1.05rem]">
                {intro.map((p, i) => (
                  <p key={i} className={i === intro.length - 1 && intro.length > 1 ? "font-heading font-bold italic text-bone" : undefined}>{p}</p>
                ))}
              </div>
            )}
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap [&>a]:whitespace-nowrap">
              <Link href="#join" className="btn btn-primary w-full gap-2.5 rounded-md text-[0.95rem] sm:w-auto">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><rect x="3" y="5" width="18" height="14" rx="1.5" /><path d="m3.5 6 8.5 7 8.5-7" /></svg>
                {h.joinCta}
              </Link>
              <Link href="/my-journey" className="btn btn-outline w-full gap-2.5 rounded-md border-bone text-[0.95rem] text-bone hover:bg-bone/10 sm:w-auto">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden><path d="M7 4v16l13-8z" /></svg>
                {h.exploreCta}
              </Link>
            </div>
            {h.ctaSupport && <p className="mt-3 text-sm font-semibold tracking-wide text-bone/85">{h.ctaSupport}</p>}
          </div>
        </div>
      </section>

      {h.sections.mission ? <MissionGlance /> : <div className="h-6" />}

      {/* PILLARS */}
      {h.sections.pillars && (
        <section aria-labelledby="pillars-title" className="mx-auto max-w-[1240px] px-3 pt-5 sm:px-6 sm:pt-6">
          <h2 id="pillars-title" className="sr-only">Three core pillars</h2>
          <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:gap-5">
            {h.pillars.map((p, i) => {
              const st = PILLAR_STYLE[i] ?? PILLAR_STYLE[0];
              return (
                <div key={p.key} className={`flex flex-col items-center rounded-xl px-2 py-4 text-center shadow-[0_6px_18px_-10px_rgba(32,35,30,.6)] sm:px-4 xl:flex-row xl:gap-4 xl:px-6 xl:py-5 xl:text-left ${st.card}`}>
                  <PillarIcon k={p.key} className={`h-9 w-9 shrink-0 sm:h-12 sm:w-12 xl:h-16 xl:w-16 ${st.icon}`} />
                  <h3 className={`font-display mt-1.5 text-[1.55rem] leading-none min-[400px]:text-[1.75rem] sm:text-4xl xl:mt-0 xl:text-[2.6rem] ${st.swoosh} [background-size:100%_0.22em] pb-[0.2em]`}>{p.title}</h3>
                  <p className="mt-2 text-[0.78rem] leading-snug opacity-95 min-[400px]:text-[0.84rem] sm:text-[0.95rem] xl:mt-0 xl:border-l xl:border-current/30 xl:pl-4">{p.text}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* WHY BEHIND THE WEIGHT */}
      {h.sections.why && (
        <section aria-labelledby="why-title" className="mt-6 sm:mt-8">
          <div className="canvas-green relative overflow-hidden text-bone md:grid md:grid-cols-[1fr_1.05fr]">
            {h.whyImageId ? (
              <div className="relative flex items-center justify-center px-8 pb-4 pt-10 sm:px-10 md:min-h-[460px] md:py-12 lg:py-14">
                <figure className="polaroid relative w-[78%] max-w-[360px] rotate-[-2deg] !pb-5 md:w-full">
                  <span aria-hidden className="tape -top-3 left-1/2 -translate-x-1/2 rotate-[2deg]" />
                  <MediaImg id={h.whyImageId} alt={h.whyImageAlt} focus={h.whyImageFocus} sizes="(min-width: 768px) 360px, 78vw" max={1080} className="aspect-[3/4] w-full object-cover" />
                </figure>
              </div>
            ) : (
            <div className="relative h-44 sm:h-60 md:h-auto md:min-h-[340px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/art/cross-landscape.svg" alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
              <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(85,107,47,0)_55%,rgba(85,107,47,1)_100%)] md:bg-[linear-gradient(90deg,rgba(85,107,47,0)_70%,rgba(85,107,47,1)_100%)]" />
            </div>
            )}
            <div className="relative px-5 pb-10 pt-2 text-center sm:px-10 md:py-12 md:pr-12 md:text-left lg:pl-4">
              <h2 id="why-title" className="font-display text-[2.1rem] leading-none sm:text-5xl lg:text-[3.3rem]">
                <span className="swoosh inline-block pb-[0.2em] [background-size:55%_0.2em]">{h.whyTitle}</span>
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-[1.02rem] leading-relaxed text-bone/95 md:mx-0 md:border-l md:border-bone/40 md:pl-5 sm:text-lg">{h.whyText}</p>
              <figure className="mx-auto mt-6 max-w-xl md:mx-0">
                <blockquote className="rounded-lg border-2 border-bone/90 px-5 py-4 text-center font-heading text-[1.05rem] font-bold italic leading-snug sm:text-xl">
                  “{s.scripture.text}”
                </blockquote>
                <figcaption className="relative -mt-3 text-center">
                  <span className="font-nav inline-block rounded bg-signal px-4 py-1 text-[0.95rem] text-charcoal">
                    {s.scripture.reference} {s.scripture.translation ?? "KJV"}
                  </span>
                </figcaption>
              </figure>
              <Link href="/my-why" className="font-nav mt-6 inline-block text-base text-bone underline decoration-signal decoration-2 underline-offset-4 hover:text-signal">
                Read My Why →
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* LATEST MISSION LOG + LATEST VIDEOS */}
      {(h.sections.latestLog || h.sections.videos) && (
        <section className="mx-auto max-w-[1240px] px-4 py-10 sm:px-6 sm:py-14">
          <div className={`grid gap-10 ${h.sections.latestLog && h.sections.videos ? "lg:grid-cols-[1fr_1fr] lg:gap-0 lg:divide-x lg:divide-stone/60" : ""}`}>
            {h.sections.latestLog && (
              <div aria-labelledby="log-title" role="region" className="lg:pr-8">
                <h2 id="log-title" className="font-display text-[1.9rem] sm:text-[2.3rem]">
                  <span className="brush-plate"><BrushTitle text={h.logTitle} /></span>
                </h2>
                {log ? (
                  <article className="mt-5 grid items-center gap-5 sm:grid-cols-[1fr_auto] sm:gap-6">
                    <div className="sm:order-2">
                      <Link href={`/articles/${log.slug}`} tabIndex={-1} aria-hidden className="relative mx-auto block w-[170px] rotate-[3deg] sm:w-[220px] lg:w-[230px]">
                        <span className="tape -top-3 left-1/2 -translate-x-1/2 -rotate-3" />
                        <span className="polaroid block">
                          <span className="block aspect-[4/3.6] overflow-hidden bg-bone-200">
                            {log.featuredImageId ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <MediaImg id={log.featuredImageId} alt="" sizes="(min-width: 768px) 260px, 50vw" max={828} className="h-full w-full object-cover" />
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src="/brand/art/hero-landscape-mobile.svg" alt="" loading="lazy" className="h-full w-full object-cover" />
                            )}
                          </span>
                        </span>
                      </Link>
                    </div>
                    <div className="sm:order-1">
                      <p className="font-nav text-sm text-charcoal/80">
                        {log.dayNumber ? `Day ${log.dayNumber}` : "Mission Log"} · <time dateTime={log.publishedAt?.toISOString()}>{fmtDate(log.publishedAt)}</time>
                      </p>
                      <h3 className="mt-1 font-heading text-2xl font-extrabold italic leading-tight sm:text-[1.75rem]">
                        <Link href={`/articles/${log.slug}`} className="hover:text-mission">{log.title}</Link>
                      </h3>
                      {log.excerpt && <p className="mt-2 text-[0.98rem] leading-relaxed text-charcoal/85">{log.excerpt}</p>}
                      {logDay && op && (
                        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                          {logDay.weightGrams != null && op.showWeights && <MiniStat label="Weigh-in" value={formatWeight(logDay.weightGrams, op.weightUnit as "LB")} />}
                          {typeof logDay.stats.calories === "number" && <MiniStat label="Calories" value={String(logDay.stats.calories)} />}
                          {typeof logDay.stats.waterMl === "number" && <MiniStat label="Water" value={formatVolume(logDay.stats.waterMl as number, "OZ")} />}
                          {typeof logDay.stats.steps === "number" && <MiniStat label="Steps" value={(logDay.stats.steps as number).toLocaleString()} />}
                        </dl>
                      )}
                      <Link href={`/articles/${log.slug}`} className="btn btn-outline mt-5 w-full gap-2 rounded-md border-charcoal sm:w-auto">
                        Read Today&apos;s Full Log <span aria-hidden>→</span>
                      </Link>
                    </div>
                  </article>
                ) : (
                  <div className="mt-5 rounded-lg border-2 border-dashed border-stone px-6 py-7 text-center">
                    <p className="text-charcoal/85">{h.logEmpty}</p>
                    <Link className="btn btn-primary btn-sm mt-4 rounded-md" href="#join">{h.joinCta}</Link>
                  </div>
                )}
              </div>
            )}

            {h.sections.videos && (
              <div aria-labelledby="videos-title" role="region" className="lg:pl-8">
                <div className="flex items-end justify-between gap-3">
                  <h2 id="videos-title" className="font-display text-[1.9rem] sm:text-[2.3rem]">
                    <span className="swoosh inline-block pb-[0.2em] [background-size:100%_0.2em]">{h.videosTitle}</span>
                  </h2>
                  {!tiktokEmbed && <Link href="/videos" className="font-nav mb-2 shrink-0 text-[0.95rem] hover:text-mission">See all videos <span aria-hidden>→</span></Link>}
                </div>
                {tiktokEmbed ? (
                  <div className="mt-5 min-w-0">
                    <TikTokCreatorEmbed username={tiktokEmbed.username} profileUrl={tiktokEmbed.url} />
                    <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                      <a href={tiktokEmbed.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary rounded-md">{s.videos.followLabel || "Follow Me on TikTok"} <span className="sr-only">(opens in a new tab)</span></a>
                      <Link href="/videos" className="btn btn-outline rounded-md border-charcoal">View All Videos <span aria-hidden>→</span></Link>
                    </div>
                  </div>
                ) : videos.length > 0 ? (
                  <ul className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-4">
                    {videos.map((v) => (
                      <li key={v.id}>
                        <a href={v.url} target="_blank" rel="noopener noreferrer" className="group block" aria-label={`Watch “${v.title}” on ${PLATFORM_NAME[v.platform]} (opens in a new tab)`}>
                          <span className="relative block aspect-[4/5] overflow-hidden rounded-lg bg-charcoal sm:aspect-[5/4] lg:aspect-[4/4.2]">
                            {v.thumbnailId ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <MediaImg id={v.thumbnailId} alt="" sizes="(min-width: 768px) 200px, 33vw" max={640} className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src="/brand/art/hero-landscape-mobile.svg" alt="" loading="lazy" className="h-full w-full object-cover opacity-80" />
                            )}
                            <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded bg-charcoal/70 px-1.5 py-0.5 text-[0.7rem] font-bold uppercase tracking-wide text-bone">
                              <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden><path d="M7 4v16l13-8z" /></svg>
                              {PLATFORM_NAME[v.platform]}
                            </span>
                          </span>
                          <span className="mt-2 block font-heading text-[0.82rem] font-bold leading-snug group-hover:text-mission sm:text-[0.95rem]">{v.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-5 rounded-lg border-2 border-dashed border-stone px-6 py-7 text-center">
                    <p className="text-charcoal/85">{h.videosEmpty}</p>
                    {(tiktok?.url ?? s.social.tiktok) ? <a className="btn btn-outline btn-sm mt-4 rounded-md" href={tiktok?.url ?? s.social.tiktok} target="_blank" rel="noopener noreferrer">Follow on TikTok <span className="sr-only">(opens in a new tab)</span></a> : <Link className="btn btn-outline btn-sm mt-4 rounded-md" href="/videos">Visit the videos page</Link>}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* LATEST FIELD NOTES — published articles from the CMS */}
      {h.sections.articles && (
        <section aria-labelledby="articles-title" className="mx-auto max-w-[1240px] px-4 pb-12 sm:px-6">
          <div className="flex items-end justify-between gap-3">
            <h2 id="articles-title" className="font-display text-[1.9rem] sm:text-[2.3rem]">
              <span className="swoosh inline-block pb-[0.2em] [background-size:100%_0.2em]">{h.articlesTitle}</span>
            </h2>
            <Link href="/articles" className="font-nav mb-2 shrink-0 text-[0.95rem] hover:text-mission">View all articles <span aria-hidden>→</span></Link>
          </div>
          {articles.length > 0 ? (
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {articles.map((a) => <ArticleCard key={a.id} a={a} />)}
            </div>
          ) : (
            <div className="mt-5 rounded-lg border-2 border-dashed border-stone px-6 py-7 text-center">
              <p className="text-charcoal/85">{h.articlesEmpty}</p>
              <Link className="btn btn-primary btn-sm mt-4 rounded-md" href="#join">{h.joinCta}</Link>
            </div>
          )}
        </section>
      )}

      {/* THE DAILY UNCHUNK */}
      {h.sections.newsletter && (
        <section id="join" aria-labelledby="nl-title" className="mx-auto max-w-[1240px] scroll-mt-28 px-3 pb-10 sm:px-6 sm:pb-14">
          <div className="canvas-green grid items-center gap-5 rounded-xl px-5 py-6 text-bone shadow-[0_10px_30px_-14px_rgba(32,35,30,.7)] sm:px-8 sm:py-8 md:grid-cols-[auto_1fr] xl:grid-cols-[auto_minmax(14rem,1fr)_minmax(0,1.3fr)] xl:gap-8">
            <div className="flex items-center gap-4">
              <svg viewBox="0 0 64 48" className="h-12 w-16 shrink-0 text-bone sm:h-14 sm:w-[4.6rem]" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" aria-hidden>
                <rect x="3" y="3" width="58" height="42" rx="4" /><path d="m5 6 27 21L59 6" />
              </svg>
              <h2 id="nl-title" className="font-display text-[2.2rem] leading-[0.88] sm:text-[2.7rem]">
                <span className="swoosh inline-block pb-[0.2em] [background-size:100%_0.16em]">{h.signupTitle}</span>
              </h2>
            </div>
            <div className="text-[0.98rem] leading-relaxed text-bone/95 md:border-l md:border-bone/40 md:pl-6">
              <p className="font-display text-xl text-signal">{s.newsletter.title} · Free</p>
              <p className="mt-1">{h.signupText}</p>
            </div>
            <div className="md:col-span-2 xl:col-span-1">
              <NewsletterForm source="homepage" dark consentText={s.newsletter.consentText} buttonLabel={`${s.newsletter.buttonLabel} →`} />
            </div>
          </div>
        </section>
      )}
    </>
  );
}

/** "Latest Mission Log" → "Latest" in bone, the rest in orange, as in the brand mockup. */
function BrushTitle({ text }: { text: string }) {
  const [first, ...rest] = text.split(" ");
  return rest.length ? <>{first} <span className="text-signal">{rest.join(" ")}</span></> : <>{text}</>;
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-stone-200 bg-[#fffdf8] px-2 py-2">
      <dt className="font-nav text-[0.68rem] text-stone-700">{label}</dt>
      <dd className="font-heading text-lg font-extrabold">{value}</dd>
    </div>
  );
}
