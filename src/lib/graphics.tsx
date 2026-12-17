// Branded graphics (newsletter covers, social images) rendered with next/og (Satori → PNG).
// Only PUBLIC media can be used as a background. Text comes from the admin form; numbers are
// prefilled from PUBLISHED data only and remain editable.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { z } from "zod";
import { db } from "./db";
import { storage } from "./storage";
import { mountainScene, svgDataUri } from "@/shared/artwork";

export const GRAPHIC_SIZES = {
  landscape: { w: 1200, h: 630, label: "Landscape 1200×630 (newsletter cover, Facebook, link previews)" },
  square: { w: 1080, h: 1080, label: "Square 1080×1080 (Instagram feed)" },
  portrait: { w: 1080, h: 1350, label: "Portrait 1080×1350 (Instagram)" },
  story: { w: 1080, h: 1920, label: "Story 1080×1920 (TikTok, Reels, Stories)" },
} as const;
export const GRAPHIC_TEMPLATES = {
  brandCover: "Daily UnChunk cover (publication thumbnail style)",
  cover: "Newsletter cover (simple)",
  dayStats: "Daily numbers",
  quote: "Scripture / quote",
  milestone: "Milestone",
  article: "Article promo",
} as const;
export const GRAPHIC_THEMES = { dark: "Charcoal", green: "Mission Green", bone: "Bone White" } as const;
export const GRAPHIC_LOGOS = { badge: "Shield logo", primary: "Primary logo", circle: "Circular badge", none: "No logo (text only)" } as const;
export const GRAPHIC_BACKDROPS = {
  art: "Branded landscape artwork",
  thumbnail: "Publication thumbnail, unchanged (adds issue & date only)",
  theme: "Solid brand color",
} as const;

export const graphicSpec = z.object({
  template: z.enum(Object.keys(GRAPHIC_TEMPLATES) as [keyof typeof GRAPHIC_TEMPLATES]),
  size: z.enum(Object.keys(GRAPHIC_SIZES) as [keyof typeof GRAPHIC_SIZES]),
  theme: z.enum(Object.keys(GRAPHIC_THEMES) as [keyof typeof GRAPHIC_THEMES]).default("dark"),
  kicker: z.string().max(60).default(""),
  title: z.string().max(140).default(""),
  subtitle: z.string().max(200).default(""),
  quote: z.string().max(400).default(""),
  reference: z.string().max(80).default(""),
  stats: z.array(z.object({ label: z.string().max(24), value: z.string().max(16) })).max(4).default([]),
  imageId: z.string().max(40).nullable().default(null),
  showArt: z.boolean().default(true),
  logo: z.enum(Object.keys(GRAPHIC_LOGOS) as [keyof typeof GRAPHIC_LOGOS]).default("badge"),
  backdrop: z.enum(Object.keys(GRAPHIC_BACKDROPS) as [keyof typeof GRAPHIC_BACKDROPS]).default("art"),
  issueLabel: z.string().max(40).default(""),
  dateLabel: z.string().max(40).default(""),
  /** Show the "FAITH • FAMILY • HEALTH" bar from the publication thumbnail. */
  pillars: z.boolean().default(true),
});
export type GraphicSpec = z.infer<typeof graphicSpec>;

const C = { charcoal: "#20231E", green: "#556B2F", bone: "#F5F0E6", orange: "#F28C28", stone: "#A49B89" };

let fontCache: { name: string; data: ArrayBuffer; weight: 700 | 800; style: "normal" | "italic" }[] | null = null;
async function fonts() {
  if (fontCache) return fontCache;
  const nm = path.join(process.cwd(), "node_modules", "@fontsource");
  const load = async (p: string) => { const b = await readFile(path.join(nm, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
  fontCache = [
    { name: "Barlow Condensed", data: await load("barlow-condensed/files/barlow-condensed-latin-800-italic.woff"), weight: 800, style: "italic" },
    { name: "Montserrat", data: await load("montserrat/files/montserrat-latin-700-normal.woff"), weight: 700, style: "normal" },
    { name: "Montserrat", data: await load("montserrat/files/montserrat-latin-800-normal.woff"), weight: 800, style: "normal" },
  ];
  return fontCache;
}

const fileCache = new Map<string, string>();
/** Reads one of the processed brand files from public/ as a data URI (cached). */
async function brandFile(rel: string, mime: string): Promise<string> {
  const hit = fileCache.get(rel);
  if (hit) return hit;
  const b = await readFile(path.join(process.cwd(), "public", rel));
  const uri = `data:${mime};base64,${b.toString("base64")}`;
  fileCache.set(rel, uri);
  return uri;
}
const LOGO_FILES: Record<Exclude<keyof typeof GRAPHIC_LOGOS, "none">, { file: string; ratio: number }> = {
  badge: { file: "brand/logo-badge-800.png", ratio: 1409 / 1001 },
  primary: { file: "brand/logo-primary-480.png", ratio: 928 / 510 },
  circle: { file: "brand/badge-circle-320.png", ratio: 538 / 527 },
};

async function publicImageDataUri(id: string | null): Promise<string | null> {
  if (!id) return null;
  const m = await db.mediaAsset.findFirst({ where: { id, visibility: "PUBLIC" } });
  if (!m) return null;
  const buf = await storage().get(m.storageKey);
  if (!buf) return null;
  return `data:${m.mimeType};base64,${buf.toString("base64")}`;
}

export async function renderGraphic(raw: unknown): Promise<Buffer> {
  const s = graphicSpec.parse(raw);
  const { w, h } = GRAPHIC_SIZES[s.size];
  const bg = await publicImageDataUri(s.imageId);
  const scale = w / 1200;
  const tall = h / w > 1.1;
  const theme = s.theme === "green" ? { bg: C.green, fg: C.bone, accent: C.orange } : s.theme === "bone" ? { bg: C.bone, fg: C.charcoal, accent: C.green } : { bg: C.charcoal, fg: C.bone, accent: C.orange };
  const art = s.showArt ? svgDataUri(mountainScene(1200, 300, { near: s.theme === "bone" ? C.charcoal : "#14170F" }, { seed: 7 })) : null;
  const fs = (n: number) => Math.round(n * (tall ? scale * 1.45 : scale));
  const textColor = bg ? C.bone : theme.fg;
  // Primary logo has dark tagline text, so it is only offered on the light theme without a photo.
  const logoKey = s.logo === "primary" && (bg || s.theme !== "bone") ? "badge" : s.logo;
  const logoImg = logoKey !== "none" ? { src: await brandFile(LOGO_FILES[logoKey].file, "image/png"), h: fs(88), w: Math.round(fs(88) * LOGO_FILES[logoKey].ratio) } : null;

  if (s.template === "brandCover") return renderBrandCover(s, w, h, bg);

  const head = (text: string, size: number) => (
    <div style={{ display: "flex", fontFamily: "Barlow Condensed", fontWeight: 800, fontStyle: "italic", fontSize: fs(size), lineHeight: 0.95, textTransform: "uppercase", color: textColor, letterSpacing: 1 }}>{text}</div>
  );
  const kicker = s.kicker ? <div style={{ display: "flex", fontFamily: "Montserrat", fontWeight: 800, fontSize: fs(26), letterSpacing: fs(6), textTransform: "uppercase", color: theme.accent, marginBottom: fs(14) }}>{s.kicker}</div> : null;
  const sub = s.subtitle ? <div style={{ display: "flex", fontFamily: "Montserrat", fontWeight: 700, fontSize: fs(30), color: textColor, opacity: 0.9, marginTop: fs(18), lineHeight: 1.25 }}>{s.subtitle}</div> : null;

  let body: React.ReactNode;
  if (s.template === "quote") {
    body = (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", maxWidth: "88%" }}>
        {kicker}
        <div style={{ display: "flex", fontFamily: "Montserrat", fontWeight: 700, fontSize: fs(s.quote.length > 180 ? 38 : 50), lineHeight: 1.3, color: textColor }}>“{s.quote}”</div>
        {s.reference && <div style={{ display: "flex", fontFamily: "Montserrat", fontWeight: 800, fontSize: fs(26), letterSpacing: fs(4), textTransform: "uppercase", color: theme.accent, marginTop: fs(26) }}>{s.reference}</div>}
      </div>
    );
  } else if (s.template === "dayStats") {
    body = (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", width: "100%" }}>
        {kicker}
        {head(s.title || "Today's Mission", s.title.length > 40 ? 76 : 104)}
        {sub}
        {s.stats.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", marginTop: fs(36) }}>
            {s.stats.map((st, i) => (
              <div key={i} style={{ display: "flex", flexDirection: "column", marginRight: fs(48), marginBottom: fs(16), borderLeft: `${fs(8)}px solid ${theme.accent}`, paddingLeft: fs(18) }}>
                <div style={{ display: "flex", fontFamily: "Barlow Condensed", fontWeight: 800, fontStyle: "italic", fontSize: fs(80), color: textColor, lineHeight: 1 }}>{st.value}</div>
                <div style={{ display: "flex", fontFamily: "Montserrat", fontWeight: 800, fontSize: fs(22), letterSpacing: fs(3), textTransform: "uppercase", color: textColor, opacity: 0.85 }}>{st.label}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  } else if (s.template === "milestone") {
    body = (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", maxWidth: "90%" }}>
        <div style={{ display: "flex", fontFamily: "Montserrat", fontWeight: 800, fontSize: fs(28), letterSpacing: fs(8), textTransform: "uppercase", color: C.charcoal, background: C.orange, padding: `${fs(10)}px ${fs(24)}px`, marginBottom: fs(26) }}>{s.kicker || "Milestone Unlocked"}</div>
        {head(s.title || "Milestone", s.title.length > 30 ? 92 : 124)}
        {sub}
      </div>
    );
  } else {
    // cover + article
    body = (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", maxWidth: "92%" }}>
        {kicker}
        {head(s.title || (s.template === "cover" ? "The Daily UnChunk" : "New on the blog"), s.title.length > 50 ? 70 : s.title.length > 28 ? 88 : 112)}
        {sub}
      </div>
    );
  }

  const center = s.template === "quote" || s.template === "milestone";
  const el = (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: theme.bg }}>
      {bg && <img src={bg} alt="" width={w} height={h} style={{ position: "absolute", top: 0, left: 0, width: w, height: h, objectFit: "cover" }} />}
      {bg && <div style={{ position: "absolute", top: 0, left: 0, width: w, height: h, display: "flex", background: "linear-gradient(180deg, rgba(32,35,30,0.35) 0%, rgba(32,35,30,0.85) 100%)" }} />}
      {art && !bg && <img src={art} alt="" width={w} height={Math.round(w * 0.25)} style={{ position: "absolute", left: 0, bottom: 0, width: w, height: Math.round(w * 0.25), opacity: s.theme === "bone" ? 0.9 : 0.75 }} />}
      <div style={{ position: "absolute", top: 0, left: 0, width: w, height: h, display: "flex", flexDirection: "column", justifyContent: center ? "center" : "flex-end", alignItems: center ? "center" : "flex-start", padding: `${fs(70)}px ${fs(76)}px ${art && !bg ? Math.round(w * 0.25) + fs(10) : fs(80)}px ${fs(76)}px` }}>
        {body}
      </div>
      <div style={{ position: "absolute", top: fs(40), left: fs(76), right: fs(76), display: "flex", justifyContent: "space-between", alignItems: "flex-start", fontFamily: "Montserrat", fontWeight: 800, fontSize: fs(22), letterSpacing: fs(5), textTransform: "uppercase", color: textColor, opacity: 0.95 }}>
        {logoImg ? <img src={logoImg.src} alt="" width={logoImg.w} height={logoImg.h} style={{ width: logoImg.w, height: logoImg.h }} /> : <span>Operation Unchunk</span>}
        <span style={{ color: theme.accent }}>Less Chunk. More Life.</span>
      </div>
    </div>
  );
  const res = new ImageResponse(el, { width: w, height: h, fonts: await fonts() });
  return Buffer.from(await res.arrayBuffer());
}

/**
 * The Daily UnChunk cover, modelled on the supplied 1200×630 publication thumbnail: logo on the left,
 * issue details and headline on the right, and the FAITH • FAMILY • HEALTH bar. With the "thumbnail"
 * backdrop the supplied thumbnail is used unchanged and only an issue/date ribbon is added.
 */
async function renderBrandCover(s: GraphicSpec, w: number, h: number, photo: string | null): Promise<Buffer> {
  const scale = Math.min(w / 1200, h / 630);
  const tall = h / w > 1.1;
  const fs = (n: number) => Math.round(n * (tall ? (w / 1200) * 1.5 : scale));
  const issueLine = [s.issueLabel, s.dateLabel].filter(Boolean).join("  ·  ");
  const ribbon = issueLine ? (
    <div style={{ display: "flex", position: "absolute", top: fs(26), right: fs(26), background: C.orange, color: C.charcoal, fontFamily: "Montserrat", fontWeight: 800, fontSize: fs(24), letterSpacing: fs(3), textTransform: "uppercase", padding: `${fs(10)}px ${fs(22)}px`, borderRadius: fs(8), boxShadow: "0 6px 18px rgba(0,0,0,.35)" }}>{issueLine}</div>
  ) : null;

  if (s.backdrop === "thumbnail" && !photo) {
    const thumb = await brandFile("brand/og-default.png", "image/png");
    // The thumbnail is 1200×630; other sizes letterbox it on charcoal so it is never distorted.
    const tw = w, th = Math.round(w * (630 / 1200));
    const el = (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", background: C.charcoal }}>
        <img src={thumb} alt="" width={tw} height={th} style={{ width: tw, height: th }} />
        {ribbon}
      </div>
    );
    const res = new ImageResponse(el, { width: w, height: h, fonts: await fonts() });
    return Buffer.from(await res.arrayBuffer());
  }

  const theme = s.theme === "green" ? { bg: C.green, fg: C.bone } : s.theme === "bone" ? { bg: C.bone, fg: C.charcoal } : { bg: C.charcoal, fg: C.bone };
  const onDark = Boolean(photo) || s.backdrop === "art" || s.theme !== "bone";
  const fg = onDark ? C.bone : C.charcoal;
  const art = !photo && s.backdrop === "art" ? await brandFile("brand/art/hero-landscape.svg", "image/svg+xml") : null;
  const logoKey = s.logo === "primary" && onDark ? "badge" : s.logo;
  const logo = logoKey !== "none" ? await brandFile(LOGO_FILES[logoKey].file, "image/png") : null;
  // Fit the logo in at most ~48% of the width (landscape) without changing its aspect ratio.
  let logoH = tall ? fs(330) : fs(390);
  let logoW = logoKey !== "none" ? Math.round(logoH * LOGO_FILES[logoKey].ratio) : 0;
  const maxW = Math.round(w * (tall ? 0.8 : 0.48));
  if (logoW > maxW) { logoH = Math.round((logoH * maxW) / logoW); logoW = maxW; }
  const title = s.title || "The Daily UnChunk";

  const text = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: tall ? "center" : "flex-start", textAlign: tall ? "center" : "left", flex: 1, minWidth: 0 }}>
      <div style={{ display: "flex", fontFamily: "Barlow Condensed", fontWeight: 800, fontStyle: "italic", fontSize: fs(36), color: C.orange, textTransform: "uppercase", letterSpacing: 1 }}>{s.kicker || "The Daily UnChunk"}</div>
      {issueLine && <div style={{ display: "flex", fontFamily: "Montserrat", fontWeight: 800, fontSize: fs(20), letterSpacing: fs(3), textTransform: "uppercase", color: fg, opacity: 0.85, marginTop: fs(6) }}>{issueLine}</div>}
      <div style={{ display: "flex", fontFamily: "Barlow Condensed", fontWeight: 800, fontStyle: "italic", fontSize: fs(title.length > 48 ? 58 : title.length > 26 ? 72 : 88), lineHeight: 0.95, textTransform: "uppercase", color: fg, marginTop: fs(14) }}>{title}</div>
      <div style={{ display: "flex", width: fs(220), height: fs(9), background: C.orange, borderRadius: fs(9), marginTop: fs(12) }} />
      {s.subtitle && <div style={{ display: "flex", fontFamily: "Montserrat", fontWeight: 700, fontSize: fs(25), lineHeight: 1.3, color: fg, opacity: 0.95, marginTop: fs(16) }}>{s.subtitle}</div>}
      {s.reference && <div style={{ display: "flex", marginTop: fs(18), background: C.orange, color: C.charcoal, fontFamily: "Barlow Condensed", fontWeight: 800, fontStyle: "italic", fontSize: fs(26), textTransform: "uppercase", padding: `${fs(4)}px ${fs(16)}px`, borderRadius: fs(6) }}>{s.reference} KJV</div>}
    </div>
  );

  const el = (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: theme.bg }}>
      {art && <img src={art} alt="" width={w} height={h} style={{ position: "absolute", top: 0, left: 0, width: w, height: h, objectFit: "cover" }} />}
      {photo && <img src={photo} alt="" width={w} height={h} style={{ position: "absolute", top: 0, left: 0, width: w, height: h, objectFit: "cover" }} />}
      {(art || photo) && <div style={{ position: "absolute", top: 0, left: 0, width: w, height: h, display: "flex", background: tall ? "linear-gradient(180deg, rgba(20,22,18,.35) 0%, rgba(20,22,18,.8) 100%)" : "linear-gradient(90deg, rgba(20,22,18,.25) 0%, rgba(20,22,18,.55) 45%, rgba(20,22,18,.82) 100%)" }} />}
      <div style={{ position: "absolute", top: 0, left: 0, width: w, height: h, display: "flex", flexDirection: tall ? "column" : "row", alignItems: "center", justifyContent: "center", padding: tall ? `${fs(90)}px ${fs(60)}px ${fs(150)}px` : `${fs(40)}px ${fs(56)}px ${fs(86)}px`, gap: fs(tall ? 40 : 44) }}>
        {logo && <img src={logo} alt="" width={logoW} height={logoH} style={{ width: logoW, height: logoH, flexShrink: 0 }} />}
        {text}
      </div>
      {s.pillars && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: fs(28), display: "flex", justifyContent: "center", alignItems: "center", fontFamily: "Barlow Condensed", fontWeight: 800, fontStyle: "italic", fontSize: fs(34), letterSpacing: fs(2), textTransform: "uppercase", color: fg }}>
          <span>Faith</span><span style={{ display: "flex", width: fs(14), height: fs(14), borderRadius: fs(14), background: C.orange, margin: `0 ${fs(26)}px` }} /><span>Family</span><span style={{ display: "flex", width: fs(14), height: fs(14), borderRadius: fs(14), background: C.orange, margin: `0 ${fs(26)}px` }} /><span>Health</span>
        </div>
      )}
    </div>
  );
  const res = new ImageResponse(el, { width: w, height: h, fonts: await fonts() });
  return Buffer.from(await res.arrayBuffer());
}
