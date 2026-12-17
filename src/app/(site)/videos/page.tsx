import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { PageHero, Container, Pagination, NewsletterCta } from "@/components/site/PageParts";
import { PLATFORM_NAME } from "@/components/site/cards";
import { EmptyState, cx } from "@/components/ui";
import { VideoGallery } from "@/components/site/VideoGallery";
import { videoPage } from "@/lib/public/videos";
import { parseTikTokProfile } from "@/shared/video";
import Link from "next/link";

export const metadata: Metadata = { title: "Videos", description: "Operation Unchunk videos from TikTok and beyond.", alternates: { canonical: "/videos" } };
const PER = 24;
const GRID = "grid grid-cols-1 gap-x-4 gap-y-7 min-[340px]:grid-cols-2 sm:gap-x-6 lg:grid-cols-3";

export default async function Videos({ searchParams }: { searchParams: Promise<{ page?: string; platform?: string }> }) {
  const sp = await searchParams;
  const platform = Object.keys(PLATFORM_NAME).includes(sp.platform ?? "") ? sp.platform : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ videos, total, featured }, platforms, s] = await Promise.all([
    videoPage({ page, per: PER, platform }),
    db.video.groupBy({ by: ["platform"], where: { isPublished: true } }),
    getSettings(),
  ]);
  const profile = parseTikTokProfile(s.videos.tiktokProfileUrl);
  const tiktok = profile?.url ?? (s.social.tiktok || null);
  const follow = s.videos.followLabel || "Follow on TikTok";
  const paras = s.videos.intro.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  return (
    <>
      <PageHero path="/videos" eyebrow="Lights, camera, chunk" title="Videos" subtitle="Daily updates, family adventures and the occasional father-son shenanigans.">
        {tiktok && <a href={tiktok} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-6">{follow} <span className="sr-only">(opens in a new tab)</span></a>}
      </PageHero>
      <Container>
        {page === 1 && !platform && (paras.length > 0 || featured.length > 0) && (
          <section aria-labelledby="featured-title" className="mb-14 grid min-w-0 gap-8 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-start lg:gap-12">
            <div className="min-w-0">
              {profile && <p className="eyebrow">On TikTok · @{profile.username}</p>}
              <h2 id="featured-title" className="mt-1 font-display text-[2rem] leading-tight sm:text-[2.4rem]">
                <span className="swoosh inline-block pb-[0.2em] [background-size:100%_0.2em]">{s.videos.introTitle || "Follow the adventure"}</span>
              </h2>
              {paras.map((t, i) => <p key={i} className="mt-4 leading-relaxed text-charcoal/85">{t}</p>)}
            </div>
            {featured.length > 0 && (
              <div className="min-w-0">
                <p className="mb-3 font-heading text-sm font-extrabold uppercase tracking-wide text-charcoal/70">Featured</p>
                <VideoGallery videos={featured} compact className="grid grid-cols-3 gap-2.5 sm:gap-4" />
              </div>
            )}
          </section>
        )}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-heading text-2xl font-extrabold">{platform ? `${PLATFORM_NAME[platform as keyof typeof PLATFORM_NAME]} videos` : "All videos"} <span className="text-base font-bold text-charcoal/60">· newest first</span></h2>
          {platforms.length > 1 && (
            <nav aria-label="Filter by platform" className="flex flex-wrap gap-2">
              <Link href="/videos" className={cx("btn btn-sm", !platform ? "btn-dark" : "btn-outline")}>All</Link>
              {platforms.map((p) => <Link key={p.platform} href={`/videos?platform=${p.platform}`} className={cx("btn btn-sm", platform === p.platform ? "btn-dark" : "btn-outline")}>{PLATFORM_NAME[p.platform]}</Link>)}
            </nav>
          )}
        </div>
        {videos.length ? <VideoGallery videos={videos} className={GRID} />
          : <EmptyState title="Videos coming soon" action={tiktok ? <a href={tiktok} target="_blank" rel="noopener noreferrer" className="btn btn-outline">Find us on TikTok</a> : undefined}>The camera&apos;s rolling. Follow along on TikTok for the latest, and new videos will show up here too.</EmptyState>}
        <Pagination page={page} pages={Math.max(1, Math.ceil(total / PER))} href={(p) => `/videos?${new URLSearchParams({ ...(platform ? { platform } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`} />
        <NewsletterCta source="videos" title="Get every update in your inbox." text="Videos are the highlight reel. The Daily UnChunk is the whole story: progress, meals, wins and struggles, every day." />
      </Container>
    </>
  );
}
