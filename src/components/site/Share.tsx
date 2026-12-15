"use client";
import { useState } from "react";

export function ShareBar({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const enc = encodeURIComponent;
  const links: [string, string][] = [
    ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`],
    ["X", `https://twitter.com/intent/tweet?url=${enc(url)}&text=${enc(title)}`],
    ["Email", `mailto:?subject=${enc(title)}&body=${enc(url)}`],
  ];
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Share this article">
      <span className="eyebrow !text-[0.7rem] text-stone-700">Share</span>
      <button type="button" className="btn btn-outline btn-sm" onClick={async () => {
        if (typeof navigator !== "undefined" && "share" in navigator && /Mobi/.test(navigator.userAgent)) { try { await navigator.share({ title, url }); return; } catch { /* fall through */ } }
        await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000);
      }}>{copied ? "Link copied ✓" : "Copy link"}</button>
      {links.map(([n, h]) => <a key={n} href={h} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">{n}</a>)}
      <span className="sr-only" aria-live="polite">{copied ? "Link copied" : ""}</span>
    </div>
  );
}
