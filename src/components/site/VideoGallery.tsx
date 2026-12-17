"use client";
// Native, branded video gallery. Thumbnails only (lazy-loaded) until a visitor taps a video; then
// TikTok's official Embed Player loads in a modal. If the player reports an error, or can't be shown,
// a "Watch on TikTok" link is offered (it is always present in the modal too).
import { useEffect, useRef, useState } from "react";
import type { PublicVideo } from "@/shared/video-player";

const PLAYER_ORIGIN = "https://www.tiktok.com";

export function VideoGallery({ videos, className = "", compact = false, headingLevel = 3 }: { videos: PublicVideo[]; className?: string; compact?: boolean; headingLevel?: 2 | 3 }) {
  const [open, setOpen] = useState<PublicVideo | null>(null);
  return (
    <>
      <ul className={className}>
        {videos.map((v) => (
          <li key={v.id} className="min-w-0">
            <VideoTile v={v} compact={compact} headingLevel={headingLevel} onOpen={() => setOpen(v)} />
          </li>
        ))}
      </ul>
      <VideoModal video={open} onClose={() => setOpen(null)} />
    </>
  );
}

function Thumb({ v }: { v: PublicVideo }) {
  // Stored copy → TikTok's (unexpired) cover → branded placeholder. Expired links fall through on error.
  const sources = [v.thumbSrc, v.remoteThumb].filter(Boolean) as string[];
  const [i, setI] = useState(0);
  const src = sources[i];
  const ref = useRef<HTMLImageElement>(null);
  // An image that failed before hydration never fires onError in React; catch that case on mount.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setI((n) => n + 1);
  }, [i]);
  if (!src) {
    return (
      <span className="absolute inset-0 flex flex-col items-center justify-start pt-[12%] bg-[radial-gradient(circle_at_30%_20%,#3d4a35,#20231e_70%)] p-3 text-center" aria-hidden>
        <span className="font-display text-[1.6rem] leading-none text-signal">OU</span>
        <span className="mt-1 font-nav text-[0.65rem] uppercase tracking-[0.18em] text-bone/80">{v.platformName}</span>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      src={src}
      srcSet={i === 0 && v.thumbSrc ? v.thumbSrcSet ?? undefined : undefined}
      sizes="(min-width: 1024px) 380px, (min-width: 640px) 45vw, 50vw"
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setI((n) => n + 1)}
      className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
    />
  );
}

function VideoTile({ v, compact, headingLevel, onOpen }: { v: PublicVideo; compact: boolean; headingLevel: 2 | 3; onOpen: () => void }) {
  const H = `h${headingLevel}` as "h2" | "h3";
  const label = `Play “${v.title}”${v.date ? `, ${v.date}` : ""}`;
  const inner = (
    <>
      <span className="relative block aspect-[9/16] overflow-hidden rounded-lg bg-charcoal shadow-[0_10px_24px_-14px_rgba(32,35,30,.7)]">
        <Thumb v={v} />
        <span className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-charcoal/70 to-transparent" aria-hidden />
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
          <span className={`flex items-center justify-center rounded-full bg-signal text-charcoal shadow-lg ring-4 ring-bone/30 transition group-hover:scale-110 ${compact ? "h-10 w-10 sm:h-14 sm:w-14" : "h-14 w-14 sm:h-16 sm:w-16"}`}>
            <svg viewBox="0 0 24 24" className={compact ? "h-5 w-5 sm:h-7 sm:w-7" : "h-7 w-7"} fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          </span>
        </span>
        {v.featured && !compact && <span className="absolute left-2 top-2 rounded-[2px] bg-signal px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider text-charcoal">Featured</span>}
      </span>
      <H className={`mt-2 line-clamp-2 font-heading font-extrabold leading-snug group-hover:text-mission ${compact ? "text-[0.8rem] sm:text-[0.95rem]" : "text-[0.95rem] sm:text-base"}`}>{v.title}</H>
      {v.date && <time dateTime={v.dateIso ?? undefined} className={`mt-0.5 block text-charcoal/75 ${compact ? "text-[0.7rem] sm:text-xs" : "text-xs sm:text-sm"}`}>{v.date}</time>}
    </>
  );
  if (!v.player) {
    return <a href={v.url} target="_blank" rel="noopener noreferrer" className="group block text-left" aria-label={`${label} on ${v.platformName} (opens in a new tab)`}>{inner}</a>;
  }
  return <button type="button" onClick={onOpen} className="group block w-full text-left" aria-label={label} aria-haspopup="dialog">{inner}</button>;
}

function VideoModal({ video, onClose }: { video: PublicVideo | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed" | "slow">("loading");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (video && !d.open) { setState("loading"); d.showModal(); }
    if (!video && d.open) d.close();
  }, [video]);

  useEffect(() => {
    if (!video?.player) return;
    const fromTikTok = video.player.startsWith(PLAYER_ORIGIN);
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== PLAYER_ORIGIN || e.source !== frame.current?.contentWindow) return;
      let m: { "x-tiktok-player"?: boolean; type?: string; value?: { errorCode?: number } } | null = null;
      try { m = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      if (!m || !m["x-tiktok-player"]) return;
      if (m.type === "onPlayerReady") setState("ready");
      // 3002 = autoplay blocked by the browser: not a failure, the visitor just taps play.
      if ((m.type === "onPlayerError" && m.value?.errorCode !== 3002) || m.type === "onError") setState("failed");
    };
    window.addEventListener("message", onMsg);
    const t = fromTikTok ? setTimeout(() => setState((s) => (s === "loading" ? "slow" : s)), 12000) : undefined;
    return () => { window.removeEventListener("message", onMsg); clearTimeout(t); };
  }, [video]);

  const watch = video ? `Watch on ${video.platformName}` : "";
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      aria-labelledby="video-modal-title"
      className="m-auto max-h-[100dvh] w-[min(100vw-1.5rem,26rem)] overflow-visible bg-transparent p-0 text-bone backdrop:bg-charcoal/95 backdrop:backdrop-blur-sm"
    >
      {video && (
        <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
          <div className="mb-2 flex items-start gap-3">
            <h2 id="video-modal-title" className="line-clamp-2 flex-1 font-heading text-base font-extrabold leading-snug sm:text-lg">{video.title}</h2>
            <button type="button" onClick={onClose} className="shrink-0 rounded-full bg-bone px-3 py-1.5 text-sm font-bold text-charcoal" aria-label="Close video">✕</button>
          </div>
          <div className="relative mx-auto aspect-[9/16] h-[min(78dvh,calc((100vw-1.5rem)*16/9))] max-w-full overflow-hidden rounded-xl bg-charcoal">
            {state !== "failed" && video.player && (
              <iframe
                ref={frame}
                key={video.id}
                src={video.player}
                title={`${video.title} (${video.platformName} player)`}
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                allowFullScreen
                className="absolute inset-0 h-full w-full border-0"
              />
            )}
            {state === "failed" && (
              <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="font-heading text-lg font-extrabold">This video can&apos;t play here.</p>
                <p className="text-sm text-bone/80">It may still be processing, or {video.platformName} isn&apos;t allowing it to be embedded right now.</p>
                <a href={video.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">{watch} <span aria-hidden>↗</span></a>
              </div>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-bone/80">{video.date}{state === "slow" ? " · Taking a while to load?" : ""}</span>
            <a href={video.url} target="_blank" rel="noopener noreferrer" className="font-bold text-signal underline underline-offset-2">{watch} <span aria-hidden>↗</span><span className="sr-only"> (opens in a new tab)</span></a>
          </div>
        </div>
      )}
    </dialog>
  );
}
