// Static weight chart as an SVG string. Used for newsletter previews (inline) and converted to a
// PNG at approval (email clients don't render SVG). Pure / client-safe.
import type { WeightPoint } from "./calculations";
import { fromGrams, round, type WeightUnit } from "./units";
import { formatShortDate } from "./dates";

export function weightChartSvg(points: WeightPoint[], avg: WeightPoint[], unit: WeightUnit, goalGrams: number | null, width = 1120, height = 520): string {
  const pad = { l: 86, r: 28, t: 30, b: 64 };
  const W = width - pad.l - pad.r;
  const H = height - pad.t - pad.b;
  const vals = points.map((p) => fromGrams(p.grams, unit));
  if (goalGrams != null) vals.push(fromGrams(goalGrams, unit));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 4) { lo -= 2; hi += 2; }
  const span = hi - lo;
  lo -= span * 0.08; hi += span * 0.08;
  const n = points.length;
  const x = (i: number) => pad.l + (n <= 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (g: number) => pad.t + (1 - (fromGrams(g, unit) - lo) / (hi - lo)) * H;
  const idx = new Map(points.map((p, i) => [p.date, i]));
  const line = (arr: WeightPoint[]) => arr.filter((p) => idx.has(p.date)).map((p, i) => `${i ? "L" : "M"}${x(idx.get(p.date)!).toFixed(1)} ${y(p.grams).toFixed(1)}`).join(" ");
  const ticks = 5;
  const grid: string[] = [];
  for (let i = 0; i <= ticks; i++) {
    const v = lo + ((hi - lo) * i) / ticks;
    const yy = pad.t + (1 - i / ticks) * H;
    grid.push(`<line x1="${pad.l}" x2="${pad.l + W}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="#E4DDCF" stroke-width="2"/>`);
    grid.push(`<text x="${pad.l - 12}" y="${(yy + 8).toFixed(1)}" text-anchor="end" font-family="Arial, sans-serif" font-size="22" fill="#6B6557">${round(v, 0)}</text>`);
  }
  const labels = n > 1 ? [0, Math.floor((n - 1) / 2), n - 1] : [0];
  const xl = labels.map((i) => `<text x="${x(i).toFixed(1)}" y="${height - 22}" text-anchor="${i === 0 ? "start" : i === n - 1 ? "end" : "middle"}" font-family="Arial, sans-serif" font-size="22" fill="#6B6557">${formatShortDate(points[i].date)}</text>`);
  const goal = goalGrams != null ? `<line x1="${pad.l}" x2="${pad.l + W}" y1="${y(goalGrams).toFixed(1)}" y2="${y(goalGrams).toFixed(1)}" stroke="#F28C28" stroke-width="3" stroke-dasharray="12 10"/><text x="${pad.l + W - 6}" y="${(y(goalGrams) - 10).toFixed(1)}" text-anchor="end" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="#C46A12">Goal</text>` : "";
  const dots = n <= 60 ? points.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.grams).toFixed(1)}" r="5" fill="#A49B89"/>`).join("") : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#FFFDF8"/>${grid.join("")}${goal}<path d="${line(points)}" fill="none" stroke="#A49B89" stroke-width="3"/>${dots}<path d="${line(avg)}" fill="none" stroke="#556B2F" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>${xl.join("")}<text x="${pad.l}" y="22" font-family="Arial, sans-serif" font-size="20" fill="#6B6557">${unit === "LB" ? "lb" : "kg"} · grey: daily weigh-ins · green: 7-day average</text></svg>`;
}
