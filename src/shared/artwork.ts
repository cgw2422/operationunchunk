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

// ---------------------------------------------------------------------------------------------------
// Brand landscape artwork used where the approved mockups show photography, until real photographs are
// uploaded in Admin → Settings. These are illustrations, never presented as photos of real people.

function ridge(W: number, H: number, base: number, amp: number, seed: number, step = 0.05): string {
  const r = rng(seed);
  const pts: string[] = [`0 ${H}`, `0 ${(H * base).toFixed(0)}`];
  for (let x = 0; x <= 1.0001; x += step) {
    const y = base - amp * (0.35 + r() * 0.65) * (Math.sin(x * Math.PI * (1.3 + r() * 0.4) + seed) * 0.5 + 0.6);
    pts.push(`${(x * W).toFixed(0)} ${(H * y).toFixed(0)}`);
  }
  pts.push(`${W} ${H}`);
  return `M${pts.join(" L")} Z`;
}

function forestRow(W: number, base: number, hMin: number, hMax: number, color: string, seed: number, gap?: [number, number]): string {
  const r = rng(seed);
  const out: string[] = [];
  let x = -10;
  while (x < W + 20) {
    const h = hMin + r() * (hMax - hMin);
    if (!gap || x < gap[0] || x > gap[1]) out.push(pine(x, base + r() * hMin * 0.15, h, color));
    x += h * (0.16 + r() * 0.2);
  }
  return out.join("");
}

/**
 * Dusk mountain landscape for the homepage hero: dark sky glowing orange behind the peaks on the right,
 * layered green ranges and pine forest. Left side is kept darker so headline text stays legible.
 */
export function heroLandscape(W = 1600, H = 900): string {
  const sunX = W * 0.86, sunY = H * 0.3, sunR = H * 0.12;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
<linearGradient id="hsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1d17"/><stop offset=".55" stop-color="#3a3a24"/><stop offset=".8" stop-color="#7a5528"/></linearGradient>
<radialGradient id="hglow" cx="${(sunX / W).toFixed(3)}" cy="${(sunY / H).toFixed(3)}" r=".55"><stop offset="0" stop-color="#F28C28" stop-opacity=".85"/><stop offset=".25" stop-color="#d9741a" stop-opacity=".45"/><stop offset="1" stop-color="#20231E" stop-opacity="0"/></radialGradient>
<linearGradient id="hmist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9d2a8" stop-opacity="0"/><stop offset="1" stop-color="#e9d2a8" stop-opacity=".22"/></linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#hsky)"/>
<rect width="${W}" height="${H}" fill="url(#hglow)"/>
<circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="#F28C28"/>
<path d="${ridge(W, H, 0.6, 0.3, 3, 0.04)}" fill="#6f6a52"/>
<path d="M${W * 0.52} ${H * 0.62} L${W * 0.66} ${H * 0.3} L${W * 0.7} ${H * 0.36} L${W * 0.78} ${H * 0.24} L${W * 0.95} ${H * 0.6} Z" fill="#5c5a45"/>
<path d="M${W * 0.78} ${H * 0.24} l${W * 0.035} ${H * 0.08} l${-W * 0.015} ${-H * 0.015} l${-W * 0.012} ${H * 0.03} l${-W * 0.014} ${-H * 0.03} l${-W * 0.02} ${H * 0.02} Z M${W * 0.66} ${H * 0.3} l${W * 0.022} ${H * 0.06} l${-W * 0.01} ${-H * 0.01} l${-W * 0.01} ${H * 0.02} l${-W * 0.016} ${-H * 0.03} Z" fill="#efe4cc" opacity=".8"/>
<rect y="${H * 0.45}" width="${W}" height="${H * 0.25}" fill="url(#hmist)"/>
<path d="${ridge(W, H, 0.7, 0.16, 8, 0.05)}" fill="#40502a"/>
${forestRow(W, H * 0.8, H * 0.12, H * 0.2, "#2c3820", 21)}
<path d="${ridge(W, H, 0.84, 0.06, 13, 0.08)}" fill="#232c19"/>
${forestRow(W, H * 1.0, H * 0.22, H * 0.42, "#161c11", 5, [W * 0.3, W * 0.62])}
<rect y="${H * 0.93}" width="${W}" height="${H * 0.07}" fill="#141811"/>
</svg>`;
}

/** Mountain landscape with a wooden cross on a rocky outcrop, for "The Why Behind the Weight". */
export function crossLandscape(W = 1000, H = 600): string {
  const cx = W * 0.42;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
<linearGradient id="csky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b4a5a"/><stop offset=".45" stop-color="#c98a4a"/><stop offset=".7" stop-color="#f2c27e"/></linearGradient>
<radialGradient id="cglow" cx="${(cx / W).toFixed(3)}" cy=".42" r=".45"><stop offset="0" stop-color="#fff1cc" stop-opacity=".95"/><stop offset=".3" stop-color="#F28C28" stop-opacity=".35"/><stop offset="1" stop-color="#F28C28" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#csky)"/>
<rect width="${W}" height="${H}" fill="url(#cglow)"/>
<path d="${ridge(W, H, 0.5, 0.2, 2, 0.04)}" fill="#8a8a7a" opacity=".85"/>
<path d="${ridge(W, H, 0.58, 0.14, 6, 0.05)}" fill="#5d6a4a"/>
<path d="${ridge(W, H, 0.68, 0.1, 9, 0.06)}" fill="#3d4d2a"/>
${forestRow(W, H * 0.82, H * 0.1, H * 0.2, "#2a3620", 17, [W * 0.25, W * 0.6])}
<path d="M${W * 0.16} ${H} Q${W * 0.2} ${H * 0.8} ${W * 0.3} ${H * 0.74} Q${W * 0.42} ${H * 0.66} ${W * 0.54} ${H * 0.72} Q${W * 0.66} ${H * 0.78} ${W * 0.72} ${H} Z" fill="#4a463c"/>
<path d="M${W * 0.24} ${H * 0.82} Q${W * 0.3} ${H * 0.74} ${W * 0.4} ${H * 0.71} Q${W * 0.36} ${H * 0.76} ${W * 0.3} ${H * 0.84} Z" fill="#6c665a"/>
<path d="M${W * 0.5} ${H * 0.75} Q${W * 0.58} ${H * 0.78} ${W * 0.62} ${H * 0.9} Q${W * 0.56} ${H * 0.82} ${W * 0.48} ${H * 0.8} Z" fill="#37342c"/>
<rect x="${cx - W * 0.012}" y="${H * 0.28}" width="${W * 0.024}" height="${H * 0.43}" fill="#2b2118"/>
<rect x="${cx - W * 0.075}" y="${H * 0.37}" width="${W * 0.15}" height="${H * 0.035}" fill="#2b2118"/>
${forestRow(W, H * 1.02, H * 0.2, H * 0.38, "#1b2414", 31, [W * 0.15, W * 0.72])}
</svg>`;
}

/** Pine-forest and mountain band that sits on top of the site footer and blends into its green. */
export function forestBand(W = 1600, H = 260, ground = "#243018"): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<circle cx="${W * 0.5}" cy="${H * 0.52}" r="${H * 0.17}" fill="#F28C28"/>
<path d="${ridge(W, H, 0.6, 0.26, 4, 0.035)}" fill="#a49b89" opacity=".75"/>
<path d="M${W * 0.36} ${H * 0.68} L${W * 0.44} ${H * 0.42} L${W * 0.48} ${H * 0.5} L${W * 0.53} ${H * 0.36} L${W * 0.64} ${H * 0.68} Z" fill="#3c4a28"/>
<path d="M${W * 0.53} ${H * 0.36} l${W * 0.02} ${H * 0.09} l${-W * 0.008} ${-H * 0.02} l${-W * 0.008} ${H * 0.03} l${-W * 0.012} ${-H * 0.04} Z M${W * 0.44} ${H * 0.42} l${W * 0.016} ${H * 0.07} l${-W * 0.007} ${-H * 0.015} l${-W * 0.007} ${H * 0.02} l${-W * 0.01} ${-H * 0.03} Z" fill="#F5F0E6"/>
<path d="${ridge(W, H, 0.74, 0.12, 12, 0.05)}" fill="#556B2F" opacity=".9"/>
${forestRow(W, H * 0.92, H * 0.3, H * 0.55, "#33421f", 8, [W * 0.33, W * 0.67])}
${forestRow(W, H * 1.0, H * 0.38, H * 0.8, ground, 14, [W * 0.4, W * 0.6])}
<rect y="${H * 0.9}" width="${W}" height="${H * 0.1 + 1}" fill="${ground}"/>
</svg>`;
}
