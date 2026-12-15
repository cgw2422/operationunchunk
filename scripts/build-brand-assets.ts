/**
 * Builds web-ready brand assets from the approved originals in operation-unchunk-brand-assets/.
 * The originals are never modified. Output goes to public/brand/ and public/icons/.
 *
 *   npm run brand:build
 *
 * Background removal: the crops sit on textured cream paper, and the logo lettering is cream too, so a
 * global colour key would punch holes in the letters. Instead the background is flood-filled inwards from
 * the image border, stopping at the dark outline that surrounds every element of the artwork. Pixels on
 * the boundary get a partial alpha and are colour-decontaminated so there is no cream halo.
 */
import sharp from "sharp";
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import path from "node:path";
import { heroLandscape, crossLandscape, forestBand } from "../src/shared/artwork";

const SRC = path.join(process.cwd(), "operation-unchunk-brand-assets");
const OUT = path.join(process.cwd(), "public", "brand");
const ICONS = path.join(process.cwd(), "public", "icons");
mkdirSync(OUT, { recursive: true });
mkdirSync(ICONS, { recursive: true });


type Raw = { data: Buffer; width: number; height: number };

async function load(file: string): Promise<Raw> {
  const { data, info } = await sharp(path.join(SRC, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function borderColor(img: Raw) {
  const { data, width: w, height: h } = img;
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  const push = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]);
  };
  for (let x = 0; x < w; x += 2) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y += 2) { push(0, y); push(w - 1, y); }
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
  return { r: med(rs), g: med(gs), b: med(bs) };
}

/** Flood-fill the paper background from the edges and turn it transparent. */
function removeBackground(img: Raw, opts: { stop?: number; soft?: number } = {}): Raw {
  const { data, width: w, height: h } = img;
  const bg = borderColor(img);
  const STOP = opts.stop ?? 70; // colour distance at which the flood stops (the artwork's outline)
  const SOFT = opts.soft ?? 28; // below this distance a pixel is fully transparent
  const dist = (i: number) => Math.hypot(data[i] - bg.r, data[i + 1] - bg.g, data[i + 2] - bg.b);
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const tryPush = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (seen[p]) return;
    seen[p] = 1;
    if (dist(p * 4) < STOP) stack.push(p);
  };
  for (let x = 0; x < w; x++) { tryPush(x, 0); tryPush(x, h - 1); }
  for (let y = 0; y < h; y++) { tryPush(0, y); tryPush(w - 1, y); }
  const bgMask = new Uint8Array(w * h);
  while (stack.length) {
    const p = stack.pop()!;
    bgMask[p] = 1;
    const x = p % w, y = (p / w) | 0;
    tryPush(x + 1, y); tryPush(x - 1, y); tryPush(x, y + 1); tryPush(x, y - 1);
  }
  const out = Buffer.from(data);
  for (let p = 0; p < w * h; p++) {
    if (!bgMask[p]) continue;
    const i = p * 4;
    const d = dist(i);
    const a = Math.max(0, Math.min(1, (d - SOFT) / (STOP - SOFT)));
    if (a <= 0.02) { out[i + 3] = 0; continue; }
    // decontaminate: remove the cream that was blended into this edge pixel
    for (const [k, c] of [[0, bg.r], [1, bg.g], [2, bg.b]] as const) {
      out[i + k] = Math.max(0, Math.min(255, Math.round((data[i + k] - (1 - a) * c) / a)));
    }
    out[i + 3] = Math.round(a * 255);
  }
  return { data: out, width: w, height: h };
}

function toSharp(img: Raw) {
  return sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } });
}

async function trimmed(img: Raw, pad = 4): Promise<Raw> {
  const { data, info } = await toSharp(img).trim({ threshold: 1 }).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const written: string[] = [];
async function emit(img: Raw, name: string, widths: (number | "full")[]) {
  for (const wd of widths) {
    const suffix = wd === "full" ? "" : `-${wd}`;
    const base = toSharp(img);
    const pipe = wd === "full" || wd >= img.width ? base : base.resize({ width: wd, kernel: "lanczos3" });
    const png = path.join(OUT, `${name}${suffix}.png`);
    const webp = path.join(OUT, `${name}${suffix}.webp`);
    await pipe.clone().png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(png);
    await pipe.clone().webp({ quality: 90, alphaQuality: 100 }).toFile(webp);
    written.push(png, webp);
  }
}

/** Builds a minimal .ico containing PNG images (supported by all current browsers). */
function ico(pngs: { size: number; buf: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4);
  const dir = Buffer.alloc(16 * pngs.length);
  let offset = 6 + dir.length;
  pngs.forEach((p, i) => {
    const o = i * 16;
    dir.writeUInt8(p.size >= 256 ? 0 : p.size, o); dir.writeUInt8(p.size >= 256 ? 0 : p.size, o + 1);
    dir.writeUInt8(0, o + 2); dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(p.buf.length, o + 8); dir.writeUInt32LE(offset, o + 12);
    offset += p.buf.length;
  });
  return Buffer.concat([header, dir, ...pngs.map((p) => p.buf)]);
}

async function main() {
  // ---- Logos -------------------------------------------------------------------------------------
  const primary = await trimmed(removeBackground(await load("primary-logo.png")));
  await emit(primary, "logo-primary", [240, 480, "full"]);

  const standalone = await trimmed(removeBackground(await load("standalone-logo-original.png")));
  await emit(standalone, "logo-badge", [200, 400, 800, "full"]);

  const wordmark = await trimmed(removeBackground(await load("compact-wordmark.png")));
  await emit(wordmark, "wordmark", [200, "full"]);

  const circle = await trimmed(removeBackground(await load("circular-badge.png")));
  await emit(circle, "badge-circle", [160, 320, "full"]);

  const mountain = await trimmed(removeBackground(await load("mountain-symbol.png")));
  await emit(mountain, "mountain", [160, "full"]);

  const tagline = await trimmed(removeBackground(await load("tagline-graphic.png")));
  await emit(tagline, "tagline", [200, "full"]);

  // ---- App icon ----------------------------------------------------------------------------------
  // The supplied icon is a rounded green tile on paper. "any" icons keep the rounded corners (transparent
  // outside). Maskable and Apple icons need a full-bleed square, so the tile's inner square is used and
  // padded with the tile's own green so nothing important falls outside the platform mask.
  const appIconRaw = await load("ou-app-icon.png");
  const appIcon = await trimmed(removeBackground(appIconRaw), 0);
  const side = Math.max(appIcon.width, appIcon.height);
  const square = await toSharp(appIcon)
    .resize({ width: side, height: side, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const anyIcon = async (size: number) => sharp(square).resize(size, size, { kernel: "lanczos3" }).sharpen({ sigma: 0.6 }).png({ compressionLevel: 9 }).toBuffer();

  // Full-bleed variants: the whole tile is flattened onto the tile's own edge green (so the rounded
  // corners disappear) and centred. The "OU" mark stays inside the 80% maskable safe zone.
  const tileGreen = await (async () => {
    const { data } = await sharp(appIconRaw.data, { raw: { width: appIconRaw.width, height: appIconRaw.height, channels: 4 } })
      .extract({ left: Math.round(appIconRaw.width * 0.45), top: Math.round(appIconRaw.height * 0.06), width: 10, height: 4 })
      .raw()
      .toBuffer({ resolveWithObject: true });
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
    const n = data.length / 4;
    return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) };
  })();
  const flatTile = await sharp(square).flatten({ background: tileGreen }).png().toBuffer();
  const fullBleed = async (size: number, contentRatio: number) => {
    const content = Math.round(size * contentRatio);
    const art = await sharp(flatTile).resize(content, content, { kernel: "lanczos3" }).sharpen({ sigma: 0.6 }).png().toBuffer();
    return sharp({ create: { width: size, height: size, channels: 4, background: { ...tileGreen, alpha: 1 } } })
      .composite([{ input: art, gravity: "center" }])
      .flatten({ background: tileGreen })
      .png({ compressionLevel: 9 })
      .toBuffer();
  };

  const files: [string, Buffer][] = [
    ["icon-192.png", await anyIcon(192)],
    ["icon-512.png", await anyIcon(512)],
    ["maskable-512.png", await fullBleed(512, 0.92)],
    ["maskable-192.png", await fullBleed(192, 0.92)],
    ["apple-touch-icon.png", await fullBleed(180, 1)],
    ["favicon-32.png", await anyIcon(32)],
    ["favicon-16.png", await anyIcon(16)],
  ];
  for (const [n, b] of files) {
    writeFileSync(path.join(ICONS, n), b);
    written.push(path.join(ICONS, n));
  }
  const icoBuf = ico(await Promise.all([16, 32, 48].map(async (s) => ({ size: s, buf: await anyIcon(s) }))));
  writeFileSync(path.join(process.cwd(), "public", "favicon.ico"), icoBuf);
  written.push("public/favicon.ico");

  // ---- Social sharing ----------------------------------------------------------------------------
  // The supplied publication thumbnail is already exactly 1200×630: copy it unchanged and add a JPEG.
  copyFileSync(path.join(SRC, "publication-thumbnail-1200x630.png"), path.join(OUT, "og-default.png"));
  await sharp(path.join(SRC, "publication-thumbnail-1200x630.png")).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(OUT, "og-default.jpg"));
  await sharp(path.join(SRC, "publication-thumbnail-1200x630.png")).webp({ quality: 85 }).toFile(path.join(OUT, "og-default.webp"));
  written.push("public/brand/og-default.{png,jpg,webp}");

  // Email header logo: the shield logo (it carries its own dark frame, so it reads on the charcoal,
  // green or bone header colours). 2× the 220px display width for sharp rendering on retina screens.
  // PNG alpha is supported by all mainstream email clients.
  await toSharp(standalone)
    .resize({ width: 440, kernel: "lanczos3" })
    .png({ compressionLevel: 9 })
    .toFile(path.join(process.cwd(), "public", "email", "logo.png"));
  written.push("public/email/logo.png");

  // ---- Landscape artwork (illustrations shown until real photographs are uploaded) ---------------
  const ART = path.join(OUT, "art");
  mkdirSync(ART, { recursive: true });
  const art: [string, string][] = [
    ["hero-landscape.svg", heroLandscape(1600, 900)],
    ["hero-landscape-mobile.svg", heroLandscape(800, 1100)],
    ["cross-landscape.svg", crossLandscape(1000, 600)],
    ["forest-band.svg", forestBand(1600, 260)],
    ["forest-band-mobile.svg", forestBand(800, 220)],
  ];
  for (const [n, svg] of art) {
    writeFileSync(path.join(ART, n), svg);
    written.push(path.join(ART, n));
  }

  console.log(`Wrote ${written.length} files`);
  for (const f of written) console.log("  " + path.relative(process.cwd(), f));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
