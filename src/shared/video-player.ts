// Player URLs for the video gallery modal. Only known hosts; nothing loads until a video is opened.
import { embedUrl } from "./video";

export interface PublicVideo {
  id: string;
  title: string;
  date: string | null;      // formatted for display
  dateIso: string | null;
  url: string;              // the video on its platform (Watch on TikTok)
  platform: string;
  platformName: string;
  thumbSrc: string | null;  // stored copy (never expires)
  thumbSrcSet: string | null;
  remoteThumb: string | null; // TikTok cover, only while it hasn't expired
  player: string | null;    // iframe URL, null = link only
  featured: boolean;
}

/** TikTok's official Embed Player (developers.tiktok.com/docs/en/embed-player). */
export function tiktokPlayerUrl(tiktokId: string) {
  return `https://www.tiktok.com/player/v1/${tiktokId}?autoplay=1&rel=0&music_info=0&description=0`;
}

export function playerFor(v: { platform: string; url: string; tiktokId?: string | null }): string | null {
  if (v.platform === "TIKTOK") {
    const id = v.tiktokId ?? /\/video\/(\d{8,25})/.exec(v.url)?.[1];
    return id ? tiktokPlayerUrl(id) : null;
  }
  return embedUrl(v.url)?.src ?? null;
}
