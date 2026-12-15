import { db } from "./db";
import { sha256 } from "./crypto";
import { clientIp } from "./request";

/** Privacy-conscious event recording: no IP or cookies stored; visitorHash rotates daily. */
export async function recordEvent(req: Request, e: { type: string; path: string; referrer?: string | null; utmSource?: string | null; utmMedium?: string | null; utmCampaign?: string | null; articleId?: string }) {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const ua = req.headers.get("user-agent") || "";
    if (/bot|crawl|spider|preview|headless/i.test(ua)) return;
    const visitorHash = sha256(`${process.env.SESSION_SECRET}:${day}:${clientIp(req)}:${ua}`).slice(0, 24);
    let referrerHost: string | null = null;
    if (e.referrer) {
      try {
        const h = new URL(e.referrer).host;
        const self = req.headers.get("x-forwarded-host") || req.headers.get("host");
        referrerHost = h === self ? null : h.replace(/^www\./, "");
      } catch {}
    }
    await db.analyticsEvent.create({
      data: { type: e.type, path: e.path.split("?")[0].slice(0, 300), referrerHost, utmSource: e.utmSource ?? null, utmMedium: e.utmMedium ?? null, utmCampaign: e.utmCampaign ?? null, visitorHash, articleId: e.articleId },
    });
  } catch {
    /* analytics must never break a request */
  }
}
