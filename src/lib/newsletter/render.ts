// Email renderer: resolved newsletter blocks → email-safe HTML (tables + inline CSS, 600px) and
// plain text. Pure functions — no DB access. Only data already resolved from PUBLIC sources
// (see resolve.ts) is rendered.
import { BLOCK_MAP, BRAND_COLORS as C, type BlockStyle, type NewsletterBlock } from "@/shared/newsletter";
import { formatWeight, formatVolume, formatMinutes, type WeightUnit, type VolumeUnit } from "@/shared/units";
import { formatLongDate, type LocalDate } from "@/shared/dates";
import { weightChartSvg } from "@/shared/chart-svg";
import { svgDataUri } from "@/shared/artwork";
import type { WeightPoint } from "@/shared/calculations";
import { escapeHtml as esc, sanitizeEmailHtml, sanitizeRich } from "../sanitize";
import { siteUrl } from "../env";
import { isMissionReport } from "@/shared/mission-report";

export interface IssueMeta {
  issueNumber: number | null;
  issueDate: LocalDate;
  subject: string;
  previewText?: string | null;
  /** "email" requires static PNGs for charts; "preview" may inline SVG. */
  mode?: "email" | "preview";
}

const HEAD = "'Barlow Condensed','Arial Narrow','Helvetica Neue',Arial,sans-serif";
const SUB = "Montserrat,'Helvetica Neue',Arial,sans-serif";
const BODY = "Inter,'Helvetica Neue',Arial,sans-serif";

const P = (p: Record<string, unknown>, k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
const B = (p: Record<string, unknown>, k: string) => p[k] !== false;

function wrap(style: BlockStyle, inner: string, defaults: { padY?: number; padX?: number } = {}) {
  const bg = style.bg || "#FFFFFF";
  const color = style.color || C.charcoal;
  const py = style.paddingY ?? defaults.padY ?? 20;
  const px = style.paddingX ?? defaults.padX ?? 32;
  const border = style.border === "top" ? `border-top:3px solid ${style.accent || C.green};` : style.border === "bottom" ? `border-bottom:3px solid ${style.accent || C.green};` : style.border === "box" ? `border:2px solid ${style.accent || C.green};` : "";
  return `<tr><td align="${style.align || "left"}" style="background:${bg};color:${color};padding:${py}px ${px}px;font-family:${BODY};font-size:16px;line-height:1.6;text-align:${style.align || "left"};${border}">${inner}</td></tr>`;
}

const h2 = (text: string, accent: string = C.green, color?: string) =>
  text ? `<h2 style="margin:0 0 12px 0;font-family:${HEAD};font-style:italic;font-weight:800;font-size:28px;line-height:1.1;text-transform:uppercase;letter-spacing:0.5px;color:${color || C.charcoal};"><span style="border-bottom:3px solid ${accent};">${esc(text)}</span></h2>` : "";

function button(label: string, href: string, align = "left") {
  if (!href) return "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="${align}" style="margin:14px ${align === "center" ? "auto" : "0"} 4px ${align === "center" ? "auto" : "0"};"><tr><td bgcolor="${C.orange}" style="border-radius:4px;"><a href="${esc(href)}" style="display:inline-block;padding:12px 22px;font-family:${SUB};font-weight:700;font-size:15px;color:#20231E;text-decoration:none;text-transform:uppercase;letter-spacing:0.5px;">${esc(label || "Read more")} &rarr;</a></td></tr></table>`;
}

/** Rich text → inline-styled email paragraphs. */
function richHtml(html: string, color: string) {
  return sanitizeRich(html)
    .replace(/<p>/g, `<p style="margin:0 0 12px 0;color:${color};">`)
    .replace(/<a /g, `<a style="color:${C.green};font-weight:600;" `)
    .replace(/<blockquote>/g, `<blockquote style="margin:0 0 12px 0;padding-left:14px;border-left:3px solid ${C.stone};">`)
    .replace(/<(ul|ol)>/g, `<$1 style="margin:0 0 12px 22px;padding:0;">`)
    .replace(/<h([234])>/g, `<h$1 style="margin:14px 0 8px 0;font-family:${SUB};font-size:18px;">`);
}

function img(url: string, alt: string, width = 536, href?: string) {
  const tag = `<img src="${esc(url)}" alt="${esc(alt)}" width="${width}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;border-radius:4px;" />`;
  return href ? `<a href="${esc(href)}">${tag}</a>` : tag;
}

function statCell(label: string, value: string, width: string) {
  return `<td width="${width}" valign="top" style="padding:8px;text-align:center;"><div style="font-family:${HEAD};font-style:italic;font-weight:800;font-size:30px;line-height:1.1;">${esc(value)}</div><div style="font-family:${SUB};font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:0.8;">${esc(label)}</div></td>`;
}

function statGrid(cells: [string, string][], cols = 3) {
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += cols) {
    const slice = cells.slice(i, i + cols);
    rows.push(`<tr>${slice.map(([l, v]) => statCell(l, v, `${Math.floor(100 / cols)}%`)).join("")}</tr>`);
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>`;
}

const num = (n: unknown) => (typeof n === "number" ? n.toLocaleString("en-US") : null);

// ── Per-renderer HTML ──

type Ctx = IssueMeta & { text: string[] };

function renderOne(b: NewsletterBlock, ctx: Ctx): string {
  const def = BLOCK_MAP[b.type];
  if (!def || b.style?.hidden) return "";
  const p = b.props ?? {};
  const s = b.style ?? {};
  const d = (b.data ?? {}) as Record<string, unknown>;
  const color = s.color || C.charcoal;
  const accent = s.accent || C.green;
  const T = ctx.text;

  switch (def.renderer) {
    case "header": {
      const art = B(p, "showArt") ? `<tr><td style="background:${s.bg || C.charcoal};padding:0;line-height:0;">${img(siteUrl("/email/mountains.png"), "", 600)}</td></tr>` : "";
      const logo = typeof d.logoUrl === "string" && d.logoUrl ? `<img src="${esc(d.logoUrl)}" alt="Operation Unchunk" width="220" style="display:block;margin:0 auto 12px auto;width:220px;max-width:70%;height:auto;border:0;outline:none;text-decoration:none;" />` : "";
      const meta = B(p, "showIssue") && ctx.issueNumber ? `<div style="font-family:${SUB};font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${C.stone};margin-top:8px;">Issue #${String(ctx.issueNumber).padStart(3, "0")} &middot; ${esc(formatLongDate(ctx.issueDate))}</div>` : "";
      T.push(`${P(p, "title").toUpperCase()}${ctx.issueNumber && B(p, "showIssue") ? ` — Issue #${ctx.issueNumber}, ${formatLongDate(ctx.issueDate)}` : ""}\n${P(p, "tagline")}`);
      return `${wrap({ ...s, align: "center" }, `${logo}<div style="font-family:${HEAD};font-style:italic;font-weight:800;font-size:44px;line-height:1;text-transform:uppercase;letter-spacing:1px;color:${s.color || C.bone};">${esc(P(p, "title"))}</div><div style="font-family:${SUB};font-weight:700;font-size:14px;letter-spacing:3px;text-transform:uppercase;color:${C.orange};margin-top:6px;">${esc(P(p, "tagline"))}</div>${meta}`, { padY: 28 })}${art}`;
    }
    case "issueMeta": {
      if (!ctx.issueNumber) return "";
      const line = `${P(p, "prefix") || "Issue"} #${String(ctx.issueNumber).padStart(3, "0")} · ${formatLongDate(ctx.issueDate)}`;
      T.push(line);
      return wrap(s, `<div style="font-family:${SUB};font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${C.stone};">${esc(line)}</div>`, { padY: 10 });
    }
    case "divider":
      T.push("────────");
      return wrap(s, `<hr style="border:0;border-top:2px solid ${s.accent || "#E4DDCF"};margin:0;" />`, { padY: 8 });
    case "spacer":
      return `<tr><td style="height:${Math.max(4, Math.min(120, Number(p.height) || 24))}px;line-height:1px;font-size:1px;background:${s.bg || "#FFFFFF"};">&nbsp;</td></tr>`;
    case "section": {
      const html = P(p, "html");
      const imgUrl = typeof p.imageId === "string" ? ((d.urls as Record<string, string> | undefined)?.[p.imageId] ?? null) : null;
      if (!html.replace(/<[^>]+>/g, "").trim() && !imgUrl) return "";
      if (P(p, "heading")) T.push(P(p, "heading").toUpperCase());
      T.push(htmlToText(sanitizeRich(html)));
      return wrap(s, `${h2(P(p, "heading"), accent, s.color)}${imgUrl ? `<div style="margin:0 0 12px 0;">${img(imgUrl, P(p, "heading"))}</div>` : ""}${richHtml(html, color)}`);
    }
    case "html": {
      const html = sanitizeEmailHtml(P(p, "html"));
      if (!html.trim()) return "";
      T.push(htmlToText(html));
      return wrap(s, html);
    }
    case "articles": {
      const arts = (d.articles as { title: string; excerpt: string | null; url: string; imageUrl: string | null; kicker: string }[] | undefined) ?? [];
      if (!arts.length) return "";
      const layout = P(p, "layout") || "featured";
      const showImg = B(p, "showImage"), showEx = B(p, "showExcerpt");
      const label = P(p, "buttonLabel") || "Read more";
      if (P(p, "heading")) T.push(P(p, "heading").toUpperCase());
      for (const a of arts) T.push(`${a.kicker ? `${a.kicker}: ` : ""}${a.title}${showEx && a.excerpt ? `\n${a.excerpt}` : ""}\n${label}: ${a.url}`);
      const kicker = (k: string) => (k ? `<div style="font-family:${SUB};font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${C.orange};margin-bottom:4px;">${esc(k)}</div>` : "");
      const title = (a: { title: string; url: string }, size: number) => `<a href="${esc(a.url)}" style="font-family:${SUB};font-weight:700;font-size:${size}px;line-height:1.25;color:${color};text-decoration:none;">${esc(a.title)}</a>`;
      if (layout === "list") {
        const items = arts.map((a) => `<tr><td style="padding:8px 0;border-bottom:1px solid #E4DDCF;">${kicker(a.kicker)}${title(a, 16)}</td></tr>`).join("");
        return wrap(s, `${h2(P(p, "heading"), accent, s.color)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items}</table>`);
      }
      if (layout === "grid") {
        const cells = arts.map((a) => `<td width="50%" valign="top" style="padding:0 8px 16px 8px;">${showImg && a.imageUrl ? `<div style="margin-bottom:8px;">${img(a.imageUrl, a.title, 260, a.url)}</div>` : ""}${kicker(a.kicker)}${title(a, 17)}${showEx && a.excerpt ? `<p style="margin:6px 0 0 0;font-size:14px;">${esc(a.excerpt)}</p>` : ""}<p style="margin:8px 0 0 0;"><a href="${esc(a.url)}" style="font-family:${SUB};font-size:13px;font-weight:700;color:${C.green};">${esc(label)} &rarr;</a></p></td>`);
        const rows: string[] = [];
        for (let i = 0; i < cells.length; i += 2) rows.push(`<tr>${cells[i]}${cells[i + 1] ?? `<td width="50%"></td>`}</tr>`);
        return wrap(s, `${h2(P(p, "heading"), accent, s.color)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 -8px;">${rows.join("")}</table>`);
      }
      const a = arts[0];
      return wrap(s, `${h2(P(p, "heading"), accent, s.color)}${showImg && a.imageUrl ? `<div style="margin:0 0 12px 0;">${img(a.imageUrl, a.title, 536, a.url)}</div>` : ""}${kicker(a.kicker)}${title(a, 22)}${showEx && a.excerpt ? `<p style="margin:8px 0 0 0;">${esc(a.excerpt)}</p>` : ""}${button(label, a.url, s.align)}`);
    }
    case "glance": {
      if (!b.data) return "";
      const unit = d.unit as WeightUnit;
      const cells: [string, string][] = [];
      if (d.showWeights) {
        cells.push(["Starting", formatWeight(d.startGrams as number | null, unit)]);
        cells.push(["Current", formatWeight(d.currentGrams as number | null, unit)]);
        cells.push(["Total lost", d.lostGrams != null ? formatWeight(Math.max(0, d.lostGrams as number), unit) : "—"]);
        if (d.goalGrams != null) cells.push(["Goal", formatWeight(d.goalGrams as number, unit)]);
        if (d.goalProgress != null) cells.push(["To goal", `${Math.round((d.goalProgress as number) * 100)}%`]);
      }
      if (d.dayNumber) cells.push(["Day", `${d.dayNumber}`]);
      if (!cells.length) return "";
      T.push(`${P(p, "heading").toUpperCase()}\n${cells.map(([l, v]) => `${l}: ${v}`).join("\n")}`);
      return wrap({ ...s }, `${h2(P(p, "heading"), C.orange, s.color || C.bone)}${statGrid(cells, 3)}`);
    }
    case "singleStat": {
      if (!b.data) return "";
      const unit = d.unit as WeightUnit;
      const stat = P(p, "stat");
      let v: string | null = null;
      if (stat === "goalProgress") v = d.goalProgress != null ? `${Math.round((d.goalProgress as number) * 100)}%` : null;
      else if (d.showWeights) v = stat === "start" ? formatWeight(d.startGrams as number, unit) : stat === "current" ? formatWeight(d.currentGrams as number, unit) : stat === "lost" && d.lostGrams != null ? formatWeight(Math.max(0, d.lostGrams as number), unit) : null;
      if (!v || v === "—") return "";
      T.push(`${P(p, "label")}: ${v}`);
      return wrap(s, `<div style="font-family:${HEAD};font-style:italic;font-weight:800;font-size:46px;line-height:1;">${esc(v)}</div><div style="font-family:${SUB};font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin-top:4px;">${esc(P(p, "label"))}</div>`);
    }
    case "progressBar": {
      const g = d.goalProgress as number | null | undefined;
      if (g == null) return "";
      const pct = Math.max(0, Math.min(100, Math.round(g * 100)));
      T.push(`${P(p, "label")}: ${pct}%`);
      return wrap(s, `<div style="font-family:${SUB};font-weight:700;font-size:13px;letter-spacing:1px;text-transform:uppercase;margin-bottom:6px;">${esc(P(p, "label"))} &mdash; ${pct}%</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#E4DDCF;border-radius:6px;"><tr>${pct > 0 ? `<td width="${pct}%" style="background:${C.green};height:16px;border-radius:6px;font-size:1px;line-height:1px;">&nbsp;</td>` : ""}${pct < 100 ? `<td style="height:16px;font-size:1px;line-height:1px;">&nbsp;</td>` : ""}</tr></table>`);
    }
    case "chart": {
      if (!b.data) return "";
      const url = (d.imageUrl as string | null) ?? (ctx.mode === "preview" ? svgDataUri(weightChartSvg(d.points as WeightPoint[], d.avg as WeightPoint[], d.unit as WeightUnit, d.goalGrams as number | null)) : null);
      if (!url) return "";
      T.push(`${P(p, "heading").toUpperCase()}\n(Weight chart — view it on the website: ${siteUrl("/progress")})`);
      return wrap(s, `${h2(P(p, "heading"), accent, s.color)}${img(url, "Chart of published weigh-ins and the 7-day average", 536, siteUrl("/progress"))}`);
    }
    case "statGrid": {
      if (!b.data) return "";
      const st = (d.stats ?? {}) as Record<string, unknown>;
      const unit = (d.unit as WeightUnit) || "LB";
      const vu = (d.volumeUnit as VolumeUnit) || "OZ";
      const fields = (p.fields as string[]) ?? [];
      const cells: [string, string][] = [];
      const add = (l: string, v: string | null) => { if (v) cells.push([l, v]); };
      for (const f of fields) {
        if (f === "weight") add("Weight", d.weightGrams != null ? formatWeight(d.weightGrams as number, unit) : null);
        if (f === "calories") add(st.caloriesEstimated ? "Calories (est.)" : "Calories", num(st.calories));
        if (f === "protein") add("Protein", st.proteinG != null ? `${st.proteinG} g` : null);
        if (f === "carbs") add("Carbs", st.carbsG != null ? `${st.carbsG} g` : null);
        if (f === "fat") add("Fat", st.fatG != null ? `${st.fatG} g` : null);
        if (f === "water") add("Water", st.waterMl != null ? formatVolume(st.waterMl as number, vu) : null);
        if (f === "steps") add("Steps", num(st.steps));
        if (f === "exercise" || f === "activeMinutes") add("Exercise", st.exerciseMinutes != null ? formatMinutes(st.exerciseMinutes as number) : null);
        if (f === "sleep") add("Sleep", st.sleepMinutes != null ? formatMinutes(st.sleepMinutes as number) : null);
        if (f === "weightChange") add("Week change", d.weightChangeGrams != null ? `${(d.weightChangeGrams as number) > 0 ? "+" : ""}${formatWeight(d.weightChangeGrams as number, unit)}` : null);
        if (f === "avgCalories") add("Avg calories", num(d.avgCalories));
        if (f === "avgProtein") add("Avg protein", d.avgProtein != null ? `${d.avgProtein} g` : null);
        if (f === "avgWater") add("Avg water", d.avgWater != null ? formatVolume(d.avgWater as number, vu) : null);
        if (f === "avgSteps") add("Avg steps", num(d.avgSteps));
        if (f === "daysLogged") add("Days logged", d.daysLogged != null ? `${d.daysLogged}/7` : null);
      }
      const list = fields.includes("exerciseList") && Array.isArray(st.exercise) ? (st.exercise as string[]) : [];
      if (!cells.length && !list.length) return "";
      T.push(`${P(p, "heading").toUpperCase()}${d.dayNumber ? ` — Day ${d.dayNumber}` : ""}\n${cells.map(([l, v]) => `${l}: ${v}`).join("\n")}${list.length ? `\n${list.join(", ")}` : ""}`);
      return wrap(s, `${h2(`${P(p, "heading")}${d.dayNumber ? ` · Day ${d.dayNumber}` : ""}`, accent, s.color)}${statGrid(cells, 3)}${list.length ? `<p style="margin:8px 0 0 0;font-size:14px;">${list.map(esc).join(" &middot; ")}</p>` : ""}`);
    }
    case "foodDiary": {
      const meals = ((d.meals as { category: string; name: string; calories?: number | null; proteinG?: number | null; isEstimate?: boolean }[]) ?? []);
      if (!b.data || !meals.length) return "";
      const showN = B(p, "showNumbers");
      const order = ["BREAKFAST", "LUNCH", "DINNER", "SNACK", "DRINK", "OTHER"];
      const groups = order.map((c) => [c, meals.filter((m) => m.category === c)] as const).filter(([, m]) => m.length);
      const label = (c: string) => c.charAt(0) + c.slice(1).toLowerCase();
      T.push(`${P(p, "heading").toUpperCase()}\n${groups.map(([c, ms]) => `${label(c)}: ${ms.map((m) => `${m.name}${showN && m.calories != null ? ` (${m.calories} cal${m.isEstimate ? ", est." : ""})` : ""}`).join("; ")}`).join("\n")}`);
      const rows = groups.map(([c, ms]) => `<tr><td valign="top" width="110" style="padding:6px 8px 6px 0;font-family:${SUB};font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${C.green};">${label(c)}</td><td style="padding:6px 0;font-size:15px;">${ms.map((m) => `${esc(m.name)}${showN && m.calories != null ? ` <span style="color:#6B6557;font-size:13px;">${m.calories} cal${m.proteinG != null ? ` &middot; ${m.proteinG} g protein` : ""}${m.isEstimate ? " (est.)" : ""}</span>` : ""}`).join("<br>")}</td></tr>`).join("");
      return wrap(s, `${h2(P(p, "heading"), accent, s.color)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`);
    }
    case "image": {
      const id = P(p, "imageId");
      const url = (d.urls as Record<string, string> | undefined)?.[id];
      if (!url) return "";
      const href = P(p, "href");
      if (P(p, "caption")) T.push(`[Image] ${P(p, "caption")}`);
      return wrap(s, `${img(url, P(p, "caption") || "Image", 536, href || undefined)}${P(p, "caption") ? `<p style="margin:8px 0 0 0;font-size:13px;color:#6B6557;">${esc(P(p, "caption"))}</p>` : ""}`);
    }
    case "gallery": {
      const urls = ((p.imageIds as string[]) ?? []).map((i) => (d.urls as Record<string, string> | undefined)?.[i]).filter((u): u is string => !!u);
      if (!urls.length) return "";
      const rows: string[] = [];
      for (let i = 0; i < urls.length; i += 2) rows.push(`<tr><td width="50%" style="padding:4px;">${img(urls[i], "", 264)}</td><td width="50%" style="padding:4px;">${urls[i + 1] ? img(urls[i + 1], "", 264) : ""}</td></tr>`);
      if (P(p, "caption")) T.push(`[Photos] ${P(p, "caption")}`);
      return wrap(s, `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>${P(p, "caption") ? `<p style="margin:8px 0 0 0;font-size:13px;color:#6B6557;">${esc(P(p, "caption"))}</p>` : ""}`);
    }
    case "missionReport": {
      const r = p.report;
      if (!isMissionReport(r)) return "";
      const NR = "Not recorded";
      const title = `${r.day && r.day > 0 ? `Day ${r.day} · ` : ""}${r.dateLabel}`;
      T.push(`${P(p, "heading") || "Today's Mission Report"}\n${title}`);
      const cells = r.headline.map((h) => [h.label, h.value ?? NR] as [string, string]);
      for (const h of r.headline) T.push(`${h.label}: ${h.value ?? NR}${h.note ? ` (${h.note})` : ""}`);
      const notes = r.headline.filter((h) => h.note && h.value).map((h) => `${h.label}: ${h.note}`);
      const metricRows = r.metrics.map((m) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e7e1d4;font-family:${SUB};font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">${esc(m.label)}</td><td align="right" style="padding:6px 0;border-bottom:1px solid #e7e1d4;font-size:16px;${m.value ? "font-weight:700;" : "color:#7a7365;font-style:italic;"}">${esc(m.value ?? "Not recorded on this date")}</td></tr>`).join("");
      for (const m of r.metrics) T.push(`${m.label}: ${m.value ?? "Not recorded on this date"}`);
      const ms = r.milestones.length ? `<p style="margin:16px 0 6px 0;font-family:${SUB};font-weight:800;text-transform:uppercase;font-size:13px;letter-spacing:1px;">Milestones</p><ul style="margin:0 0 8px 20px;padding:0;">${r.milestones.map((m) => `<li>🏆 ${esc(m.title)} <span style="color:#7a7365;">(${esc(m.date)})</span></li>`).join("")}</ul>` : "";
      for (const m of r.milestones) T.push(`Milestone: ${m.title} (${m.date})`);
      const journal = r.journal.map((j) => `${j.title ? `<p style="margin:16px 0 6px 0;font-family:${SUB};font-weight:800;font-size:15px;">${esc(j.title)}</p>` : ""}${j.sections.map((x) => `<p style="margin:10px 0 2px 0;font-family:${SUB};font-weight:800;text-transform:uppercase;font-size:12px;letter-spacing:1px;color:${accent};">${esc(x.label)}</p>${x.text.split(/\n{2,}/).map((t) => `<p style="margin:0 0 10px 0;">${esc(t).replace(/\n/g, "<br>")}</p>`).join("")}`).join("")}`).join("");
      for (const j of r.journal) for (const x of j.sections) T.push(`${x.label}: ${x.text}`);
      const photos = r.photos.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;"><tr>${r.photos.slice(0, 2).map((ph) => `<td width="50%" valign="top" style="padding:4px;text-align:center;">${img(ph.url, ph.caption, 264)}<div style="font-size:12px;margin-top:4px;">${esc(ph.caption)}</div></td>`).join("")}</tr></table>` : "";
      return wrap(s, `${h2(P(p, "heading") || "Today's Mission Report", accent, color)}<p style="margin:0 0 10px 0;font-family:${SUB};font-weight:700;">${esc(title)}</p>${statGrid(cells, 3)}${notes.length ? `<p style="margin:6px 0 0 0;font-size:12px;color:#7a7365;">${notes.map(esc).join(" · ")}</p>` : ""}${metricRows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;">${metricRows}</table>` : ""}${ms}${journal}${photos}<p style="margin:14px 0 0 0;font-size:11px;color:#7a7365;">Personal tracking, shared for encouragement. Not medical advice.</p>`);
    }
    case "beforeAfter": {
      const u = (d.urls as Record<string, string> | undefined) ?? {};
      const b1 = u[P(p, "beforeId")], a1 = u[P(p, "afterId")];
      if (!b1 || !a1) return "";
      T.push(`[Before & after photos: ${P(p, "beforeLabel")} / ${P(p, "afterLabel")}]`);
      const cell = (url: string, l: string) => `<td width="50%" valign="top" style="padding:4px;text-align:center;">${img(url, l, 264)}<div style="font-family:${SUB};font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;margin-top:6px;">${esc(l)}</div></td>`;
      return wrap(s, `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${cell(b1, P(p, "beforeLabel"))}${cell(a1, P(p, "afterLabel"))}</tr></table>`);
    }
    case "scripture": {
      if (!P(p, "text")) return "";
      T.push(`"${P(p, "text")}"\n— ${P(p, "reference")} (KJV)`);
      return wrap(s, `<div style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:20px;line-height:1.5;">&ldquo;${esc(P(p, "text"))}&rdquo;</div><div style="font-family:${SUB};font-weight:700;font-size:13px;letter-spacing:2px;text-transform:uppercase;margin-top:10px;">${esc(P(p, "reference"))} &middot; KJV</div>`, { padY: 28 });
    }
    case "video": {
      const vids = (d.videos as { title: string; url: string; imageUrl: string | null; platform: string }[] | undefined) ?? [];
      if (!vids.length) return "";
      if (P(p, "heading")) T.push(P(p, "heading").toUpperCase());
      for (const v of vids) T.push(`${v.title}: ${v.url}`);
      const items = vids.map((v) => `<tr><td style="padding:0 0 14px 0;">${v.imageUrl ? `<div style="margin-bottom:6px;">${img(v.imageUrl, v.title, 536, v.url)}</div>` : ""}<a href="${esc(v.url)}" style="font-family:${SUB};font-weight:700;font-size:16px;color:${color};text-decoration:none;">&#9654; ${esc(v.title)}</a></td></tr>`).join("");
      return wrap(s, `${h2(P(p, "heading"), accent, s.color)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items}</table>`);
    }
    case "button": {
      const href = (d.href as string) || "";
      if (!href) return "";
      T.push(`${P(p, "label")}: ${href}`);
      return wrap(s, button(P(p, "label"), href, s.align || "center"), { padY: 12 });
    }
    case "social": {
      const links = socialLinks(d.social);
      if (!links.length) return "";
      T.push(`${P(p, "heading")}\n${links.map(([l, u]) => `${l}: ${u}`).join("\n")}`);
      return wrap(s, `${P(p, "heading") ? `<div style="font-family:${SUB};font-weight:700;font-size:13px;letter-spacing:2px;text-transform:uppercase;margin-bottom:8px;">${esc(P(p, "heading"))}</div>` : ""}${links.map(([l, u]) => `<a href="${esc(u)}" style="display:inline-block;margin:0 8px;font-family:${SUB};font-weight:700;font-size:14px;color:${C.green};">${esc(l)}</a>`).join("")}`);
    }
    case "footer": {
      const links = socialLinks(d.social);
      const site = (d.site as string) || siteUrl("/");
      T.push(`────────\n${P(p, "note")}\nWebsite: ${site}${links.length ? `\n${links.map(([l, u]) => `${l}: ${u}`).join("\n")}` : ""}\n${UNSUB}`);
      return wrap({ ...s, align: "center" }, `<div style="font-family:${HEAD};font-style:italic;font-weight:800;font-size:22px;text-transform:uppercase;color:${C.orange};">Less Chunk. More Life.</div><div style="font-family:${SUB};font-size:12px;letter-spacing:2px;text-transform:uppercase;margin:6px 0 12px 0;color:${s.color || C.bone};">Faith &middot; Family &middot; One Mission</div>${links.length ? `<div style="margin-bottom:12px;">${links.map(([l, u]) => `<a href="${esc(u)}" style="display:inline-block;margin:0 6px;font-size:13px;color:${C.bone};">${esc(l)}</a>`).join("")}</div>` : ""}<p style="margin:0 0 8px 0;font-size:12px;color:${C.stone};">${esc(P(p, "note"))}</p><p style="margin:0;font-size:12px;color:${C.stone};"><a href="${esc(site)}" style="color:${C.bone};">operationunchunk.com</a> </p><p style="margin:8px 0 0 0;font-size:11px;color:${C.stone};">${UNSUB}</p>`, { padY: 28 });
    }
    case "sponsor":
      // Future feature: never rendered while the flag is off (resolve.ts blocks sending).
      return "";
  }
  return "";
}

// The sending platform (Beehiiv) appends its own compliant unsubscribe link/footer to every email;
// we don't invent merge tags for it.
const UNSUB = "You can unsubscribe at any time with the unsubscribe link included at the bottom of this email.";

function socialLinks(social: unknown): [string, string][] {
  const s = (social ?? {}) as Record<string, string>;
  const names: Record<string, string> = { tiktok: "TikTok", youtube: "YouTube", instagram: "Instagram", facebook: "Facebook", x: "X" };
  return Object.entries(s).filter(([, u]) => typeof u === "string" && /^https:\/\//.test(u)).map(([k, u]) => [names[k] ?? k, u]);
}

export function htmlToText(html: string): string {
  return (html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|blockquote)>/gi, "\n\n")
    .replace(/<\/(li|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<a [^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi, (_m, href, label) => (label.replace(/<[^>]+>/g, "") === href ? href : `${label} (${href})`))
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&rsquo;/g, "’").replace(/&ldquo;|&rdquo;/g, '"').replace(/&mdash;/g, "—").replace(/&middot;/g, "·")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function renderEmail(blocks: NewsletterBlock[], meta: IssueMeta): { html: string; text: string } {
  const text: string[] = [];
  const ctx: Ctx = { ...meta, text };
  const rows = blocks.map((b) => renderOne(b, ctx)).filter(Boolean).join("\n");
  const pre = meta.previewText ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${C.bone};">${esc(meta.previewText)}${"&nbsp;&zwnj;".repeat(40)}</div>` : "";
  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<title>${esc(meta.subject)}</title>
<style>
  @media only screen and (max-width: 620px) {
    .ou-container { width: 100% !important; }
    .ou-container td { padding-left: 18px !important; padding-right: 18px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.bone};">
${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bone};">
<tr><td align="center" style="padding:24px 8px;">
<table role="presentation" class="ou-container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#FFFFFF;border-collapse:collapse;">
${rows}
</table>
</td></tr>
</table>
</body>
</html>`;
  return { html, text: text.filter((t) => t.trim()).join("\n\n") + "\n" };
}

/**
 * The same design as renderEmail, split into one self-contained, inline-styled HTML section per
 * block. Sent to Beehiiv as separate HTML blocks so sections can be reordered and ads inserted
 * between them in Beehiiv's editor. Beehiiv adds its own unsubscribe/preferences footer.
 */
export function renderEmailSections(blocks: NewsletterBlock[], meta: IssueMeta): string[] {
  const ctx: Ctx = { ...meta, mode: "email", text: [] };
  return blocks
    .map((b) => renderOne(b, ctx))
    .filter(Boolean)
    .map((row) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#FFFFFF;">${row}</table>`);
}
