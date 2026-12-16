// Turn a public social/video URL into an embeddable iframe URL. Only known hosts are embedded;
// anything else falls back to a plain link (never an arbitrary iframe).
export type EmbedPlatform = "YOUTUBE" | "TIKTOK" | "INSTAGRAM" | "FACEBOOK";

export function detectPlatform(url: string): EmbedPlatform | null {
  try {
    const h = new URL(url).hostname.replace(/^www\.|^m\./, "");
    if (h === "youtube.com" || h === "youtu.be" || h === "youtube-nocookie.com") return "YOUTUBE";
    if (h.endsWith("tiktok.com")) return "TIKTOK";
    if (h === "instagram.com") return "INSTAGRAM";
    if (h === "facebook.com" || h === "fb.watch") return "FACEBOOK";
  } catch {}
  return null;
}

export function embedUrl(url: string): { src: string; platform: EmbedPlatform; vertical: boolean } | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const p = detectPlatform(url);
  if (p === "YOUTUBE") {
    let id = u.hostname.endsWith("youtu.be") ? u.pathname.slice(1) : u.searchParams.get("v");
    const shorts = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/);
    if (shorts) id = shorts[1];
    if (!id || !/^[\w-]{6,20}$/.test(id)) return null;
    return { src: `https://www.youtube-nocookie.com/embed/${id}`, platform: p, vertical: !!u.pathname.startsWith("/shorts") };
  }
  if (p === "TIKTOK") {
    const m = u.pathname.match(/\/video\/(\d{8,25})/);
    return m ? { src: `https://www.tiktok.com/embed/v2/${m[1]}`, platform: p, vertical: true } : null;
  }
  if (p === "INSTAGRAM") {
    const m = u.pathname.match(/^\/(p|reel|tv)\/([\w-]+)/);
    return m ? { src: `https://www.instagram.com/${m[1]}/${m[2]}/embed`, platform: p, vertical: true } : null;
  }
  if (p === "FACEBOOK") {
    return { src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`, platform: p, vertical: false };
  }
  return null;
}

/**
 * A TikTok creator profile (https://www.tiktok.com/@name) for the official Creator Profile Embed.
 * Returns the canonical profile URL and username, or null for anything that isn't a profile link.
 */
export function parseTikTokProfile(raw: string | null | undefined): { username: string; url: string } | null {
  if (!raw) return null;
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:" || !/^(www\.|m\.)?tiktok\.com$/.test(u.hostname)) return null;
  const m = /^\/@([A-Za-z0-9._]{2,24})\/?$/.exec(u.pathname);
  if (!m) return null;
  return { username: m[1], url: `https://www.tiktok.com/@${m[1]}` };
}
