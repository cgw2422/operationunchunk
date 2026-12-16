"use client";
import { useEffect, useRef, useState } from "react";

const SCRIPT_SRC = "https://www.tiktok.com/embed.js";
const SCRIPT_ID = "tiktok-embed-js";

declare global {
  interface Window { tiktokEmbed?: { lib?: { render?: (els: Element[]) => void } } }
}

/** Load TikTok's embed script once per page. After a client-side navigation the script is already
 *  loaded, so the new blockquote is rendered by asking the loaded script (or, if that isn't
 *  available, by swapping in a fresh copy of the same script so it scans the page again). */
function loadEmbedScript(el: Element) {
  const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  if (existing?.dataset.loaded === "1") {
    const render = window.tiktokEmbed?.lib?.render;
    if (typeof render === "function") { try { render([el]); return; } catch {} }
    existing.remove();
  } else if (existing) {
    return; // still loading; it will scan the page when it runs
  }
  const s = document.createElement("script");
  s.id = SCRIPT_ID;
  s.src = SCRIPT_SRC;
  s.async = true;
  s.onload = () => { s.dataset.loaded = "1"; };
  document.body.appendChild(s);
}

/**
 * TikTok's official Creator Profile Embed (developers.tiktok.com/docs/en/embed-creator-profiles).
 * No API keys and no video URLs: TikTok shows the profile's recent videos itself.
 * Lazy-loads when it nears the viewport, and falls back to a direct profile link if TikTok
 * doesn't load (blocked, offline or slow).
 */
export function TikTokCreatorEmbed({ username, profileUrl, className = "" }: { username: string; profileUrl: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"waiting" | "loading" | "loaded" | "failed">("waiting");

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let watch: MutationObserver | undefined;
    const start = () => {
      // Built outside React so TikTok's script can replace it without upsetting hydration.
      const q = document.createElement("blockquote");
      q.className = "tiktok-embed";
      q.setAttribute("cite", profileUrl);
      q.dataset.uniqueId = username;
      q.dataset.embedType = "creator";
      q.style.maxWidth = "780px";
      q.style.minWidth = "288px";
      q.style.width = "100%";
      q.style.margin = "0 auto";
      const sec = document.createElement("section");
      const a = document.createElement("a");
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.href = `${profileUrl}?refer=creator_embed`;
      a.textContent = `@${username}`;
      sec.appendChild(a);
      q.appendChild(sec);
      el.replaceChildren(q);
      setState("loading");
      const done = () => { if (el.querySelector("iframe")) { setState("loaded"); clearTimeout(timer); watch?.disconnect(); return true; } return false; };
      watch = new MutationObserver(done);
      watch.observe(el, { childList: true, subtree: true });
      timer = setTimeout(() => { if (!done()) setState("failed"); }, 12000);
      loadEmbedScript(q);
    };
    if (!("IntersectionObserver" in window)) { start(); return () => { clearTimeout(timer); watch?.disconnect(); }; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); start(); }
    }, { rootMargin: "400px 0px" });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(timer); watch?.disconnect(); };
  }, [username, profileUrl]);

  return (
    <div className={`tiktok-creator-embed w-full max-w-full overflow-hidden ${className}`} data-state={state}>
      <div ref={box} hidden={state === "failed"} className="min-h-[200px] w-full max-w-full overflow-hidden" aria-busy={state === "loading" || undefined}>
        {/* Server-rendered placeholder; replaced by TikTok's player when it loads. */}
        <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-stone px-6 py-8 text-center">
          <p className="font-heading text-lg font-extrabold">@{username} on TikTok</p>
          <p className="text-sm text-charcoal/80">Loading the latest videos…</p>
        </div>
      </div>
      {state === "failed" && (
        <div role="status" className="mt-3 rounded-lg border-2 border-dashed border-stone px-6 py-6 text-center">
          <p className="text-charcoal/85">The TikTok videos didn&apos;t load here. You can watch them all on TikTok.</p>
          <a href={profileUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm mt-3 rounded-md">Watch @{username} on TikTok <span className="sr-only">(opens in a new tab)</span></a>
        </div>
      )}
      <noscript>
        <p className="mt-3 text-center"><a href={profileUrl} className="underline">Watch @{username} on TikTok</a></p>
      </noscript>
    </div>
  );
}
