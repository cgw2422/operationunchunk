import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { PageHero, Container, Pagination, NewsletterCta } from "@/components/site/PageParts";
import { VideoCard, PLATFORM_NAME } from "@/components/site/cards";
import { EmptyState, cx } from "@/components/ui";
import { TikTokCreatorEmbed } from "@/components/site/TikTokCreatorEmbed";
import { parseTikTokProfile } from "@/shared/video";
import Link from "next/link";

export const metadata: Metadata = { title: "Videos", description: "Operation Unchunk videos from TikTok and beyond.", alternates: { canonical: "/videos" } };
const PER = 12;

export default async function Videos({ searchParams }: { searchParams: Promise<{ page?: string; platform?: string }> }) {
  const sp = await searchParams;
  const platform = Object.keys(PLATFORM_NAME).includes(sp.platform ?? "") ? sp.platform : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = { isPublished: true, ...(platform ? { platform: platform as never } : {}) };
  const [items, total, platforms, s] = await Promise.all([
    db.video.findMany({ where, orderBy: [{ featured: "desc" }, { publishedAt: "desc" }], skip: (page - 1) * PER, take: PER }),
    db.video.count({ where }),
    db.video.groupBy({ by: ["platform"], where: { isPublished: true } }),
    getSettings(),
  ]);
  const profile = parseTikTokProfile(s.videos.tiktokProfileUrl);
  const tiktok = profile?.url ?? s.social.tiktok;
  const embed = s.videos.videosPageEmbed ? profile : null;
  const follow = s.videos.followLabel || "Follow Me on TikTok";
  const paras = s.videos.intro.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  return (
    <>
      <PageHero path="/videos" eyebrow="Lights, camera, chunk" title="Videos" subtitle="Daily updates, family adventures and the occasional father-son shenanigans.">
        {tiktok && <a href={tiktok} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-6">{follow} <span className="sr-only">(opens in a new tab)</span></a>}
      </PageHero>
      <Container>
        {embed && (
          <section aria-labelledby="tiktok-title" className="mb-14 grid min-w-0 gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-12">
            <div className="min-w-0">
              <p className="eyebrow">On TikTok · @{embed.username}</p>
              <h2 id="tiktok-title" className="mt-1 font-display text-[2rem] leading-tight sm:text-[2.4rem]">
                <span className="swoosh inline-block pb-[0.2em] [background-size:100%_0.2em]">{s.videos.introTitle || "Follow the adventure"}</span>
              </h2>
              {paras.map((t, i) => <p key={i} className="mt-4 leading-relaxed text-charcoal/85">{t}</p>)}
              <a href={embed.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-6 w-full rounded-md sm:w-auto">{follow} <span className="sr-only">(opens in a new tab)</span></a>
            </div>
            <div className="min-w-0">
              <TikTokCreatorEmbed username={embed.username} profileUrl={embed.url} />
            </div>
          </section>
        )}
        {embed && items.length > 0 && <h2 className="mb-6 font-heading text-2xl font-extrabold">More videos</h2>}
        {platforms.length > 1 && (
          <nav aria-label="Filter by platform" className="mb-8 flex flex-wrap gap-2">
            <Link href="/videos" className={cx("btn btn-sm", !platform ? "btn-dark" : "btn-outline")}>All</Link>
            {platforms.map((p) => <Link key={p.platform} href={`/videos?platform=${p.platform}`} className={cx("btn btn-sm", platform === p.platform ? "btn-dark" : "btn-outline")}>{PLATFORM_NAME[p.platform]}</Link>)}
          </nav>
        )}
        {items.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{items.map((v) => <VideoCard key={v.id} v={v} />)}</div>
          : embed ? null : <EmptyState title="Videos coming soon" action={tiktok ? <a href={tiktok} target="_blank" rel="noopener noreferrer" className="btn btn-outline">Find us on TikTok</a> : undefined}>The camera&apos;s rolling. Follow along on TikTok for the latest, and new videos will show up here too.</EmptyState>}
        <Pagination page={page} pages={Math.max(1, Math.ceil(total / PER))} href={(p) => `/videos?${new URLSearchParams({ ...(platform ? { platform } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`} />
        <NewsletterCta source="videos" title="Get every update in your inbox." text="Videos are the highlight reel. The Daily Unchunk is the whole story: progress, meals, wins and struggles, every day." />
      </Container>
    </>
  );
}
