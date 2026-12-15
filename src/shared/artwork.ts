// Vintage mountain / pine / sunrise artwork generated as SVG strings so the same art is used on the
// website, in generated cover images (satori) and in social graphics.

export interface ArtColors {
  sun?: string;
  rays?: string;
  far?: string;
  mid?: string;
  near?: string;
}

function pine(x: number, base: number, h: number, color: string): string {
  const w = h * 0.42;
  const tiers = 4;
  let d = "";
  for (let i = 0; i < tiers; i++) {
    const top = base - h + (i * h) / (tiers + 0.6);
    const bottom = top + h / 2.1;
    const tw = (w * (i + 1.4)) / (tiers + 0.4);
    d += `M${x} ${top.toFixed(1)} L${(x + tw / 2).toFixed(1)} ${bottom.toFixed(1)} L${(x - tw / 2).toFixed(1)} ${bottom.toFixed(1)} Z `;
  }
  d += `M${x - h * 0.03} ${base - h * 0.08} h${h * 0.06} v${h * 0.1} h${-h * 0.06} Z`;
  return `<path d="${d}" fill="${color}"/>`;
}

// Deterministic pseudo-random so the art is stable between renders
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function mountainScene(width = 1200, height = 320, c: ArtColors = {}, opts: { sun?: boolean; seed?: number } = {}): string {
  const sun = c.sun ?? "#F28C28";
  const rays = c.rays ?? "rgba(242,140,40,0.18)";
  const far = c.far ?? "#A49B89";
  const mid = c.mid ?? "#556B2F";
  const near = c.near ?? "#20231E";
  const W = width, H = height;
  const r = rng(opts.seed ?? 7);
  const parts: string[] = [];
  if (opts.sun !== false) {
    const cx = W * 0.62, cy = H * 0.62, rad = H * 0.26;
    for (let i = 0; i < 14; i++) {
      const a1 = Math.PI + (i / 14) * Math.PI, a2 = a1 + Math.PI / 28;
      const L = W;
      parts.push(`<path d="M${cx} ${cy} L${(cx + L * Math.cos(a1)).toFixed(0)} ${(cy + L * Math.sin(a1)).toFixed(0)} L${(cx + L * Math.cos(a2)).toFixed(0)} ${(cy + L * Math.sin(a2)).toFixed(0)} Z" fill="${rays}"/>`);
    }
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${sun}"/>`);
  }
  // far range
  const farPts = [[0, H * 0.62], [W * 0.1, H * 0.42], [W * 0.18, H * 0.5], [W * 0.3, H * 0.28], [W * 0.42, H * 0.46], [W * 0.5, H * 0.36], [W * 0.6, H * 0.5], [W * 0.72, H * 0.3], [W * 0.84, H * 0.47], [W * 0.92, H * 0.38], [W, H * 0.5], [W, H], [0, H]];
  parts.push(`<path d="M${farPts.map((p) => p.map((n) => n.toFixed(0)).join(" ")).join(" L")} Z" fill="${far}"/>`);
  // snow caps on far peaks (bone)
  for (const [px, py] of [[W * 0.3, H * 0.28], [W * 0.72, H * 0.3]]) {
    parts.push(`<path d="M${px} ${py} l${W * 0.028} ${H * 0.07} l${-W * 0.012} ${-H * 0.012} l${-W * 0.01} ${H * 0.02} l${-W * 0.012} ${-H * 0.02} l${-W * 0.018} ${H * 0.012} Z" fill="#F5F0E6" opacity="0.85"/>`);
  }
  // mid range
  const midPts = [[0, H * 0.72], [W * 0.08, H * 0.6], [W * 0.2, H * 0.7], [W * 0.34, H * 0.52], [W * 0.48, H * 0.68], [W * 0.6, H * 0.58], [W * 0.76, H * 0.7], [W * 0.88, H * 0.56], [W, H * 0.66], [W, H], [0, H]];
  parts.push(`<path d="M${midPts.map((p) => p.map((n) => n.toFixed(0)).join(" ")).join(" L")} Z" fill="${mid}"/>`);
  // near ground + pines
  parts.push(`<path d="M0 ${H * 0.86} Q ${W * 0.25} ${H * 0.8} ${W * 0.5} ${H * 0.86} T ${W} ${H * 0.84} L${W} ${H} L0 ${H} Z" fill="${near}"/>`);
  let x = 4;
  while (x < W) {
    const h = H * (0.18 + r() * 0.22);
    const inGap = x > W * 0.38 && x < W * 0.58 && r() > 0.25;
    if (!inGap) parts.push(pine(x, H * 0.88 + r() * H * 0.04, h, near));
    x += h * (0.22 + r() * 0.3);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${parts.join("")}</svg>`;
}

export function svgDataUri(svg: string): string {
  return `data:image/svg+xml;base64,${typeof Buffer !== "undefined" ? Buffer.from(svg).toString("base64") : btoa(unescape(encodeURIComponent(svg)))}`;
}

/**
 * TEMPORARY emblem used only until the approved logo artwork is uploaded in Admin → Branding.
 * It is a simple badge, intentionally not an attempt to recreate the approved logo.
 */
export function placeholderEmblem(size = 240, dark = false): string {
  const fg = dark ? "#F5F0E6" : "#20231E";
  const ring = dark ? "#F5F0E6" : "#20231E";
  const s = size;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="${s}" height="${s}" role="img" aria-label="Operation Unchunk">
  <defs><path id="arcTop" d="M 40 120 A 80 80 0 0 1 200 120"/><path id="arcBot" d="M 46 128 A 74 74 0 0 0 194 128"/></defs>
  <circle cx="120" cy="120" r="114" fill="none" stroke="${ring}" stroke-width="6"/>
  <circle cx="120" cy="120" r="102" fill="none" stroke="${ring}" stroke-width="2"/>
  <text font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="800" font-style="italic" font-size="30" fill="${fg}" letter-spacing="3"><textPath href="#arcTop" startOffset="50%" text-anchor="middle">OPERATION</textPath></text>
  <text font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="800" font-style="italic" font-size="30" fill="${fg}" letter-spacing="3"><textPath href="#arcBot" startOffset="50%" text-anchor="middle" dominant-baseline="hanging">UNCHUNK</textPath></text>
  <circle cx="120" cy="124" r="20" fill="#F28C28"/>
  <path d="M62 150 L95 108 L110 126 L130 98 L178 150 Z" fill="#556B2F"/>
  <path d="M120 112 L128 102 L136 112 Z" fill="#F5F0E6"/>
  <path d="M62 150 H178" stroke="${fg}" stroke-width="4"/>
</svg>`;
}
