import Link from "next/link";
import type { RangeKey } from "@/lib/public/progress";

export const RANGES: [RangeKey, string][] = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["180", "6 months"], ["365", "1 year"], ["all", "All time"], ["custom", "Custom"]];

export function parseRange(raw?: string, fallback: RangeKey = "90"): RangeKey {
  return (RANGES.some(([k]) => k === raw) ? raw : fallback) as RangeKey;
}

/** Date-range links plus the custom from/to form. Works without JavaScript. */
export function RangeNav({ range, from, to, extra = {} }: { range: RangeKey; from?: string; to?: string; extra?: Record<string, string> }) {
  const q = (k: string) => new URLSearchParams({ ...extra, range: k }).toString();
  return (
    <div className="space-y-2">
      <nav aria-label="Date range" className="flex flex-wrap gap-1.5">
        {RANGES.map(([k, l]) => (
          <Link key={k} href={`?${q(k)}`} aria-current={k === range ? "true" : undefined} className={`btn btn-sm min-h-10 ${k === range ? "btn-dark" : "btn-outline"}`}>{l}</Link>
        ))}
      </nav>
      {range === "custom" && (
        <form className="flex flex-wrap items-end gap-2">
          {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <input type="hidden" name="range" value="custom" />
          <div className="field"><label className="label" htmlFor="rf">From</label><input id="rf" type="date" name="from" defaultValue={from} className="input min-h-10" /></div>
          <div className="field"><label className="label" htmlFor="rt">To</label><input id="rt" type="date" name="to" defaultValue={to} className="input min-h-10" /></div>
          <button className="btn btn-outline min-h-10">Show</button>
        </form>
      )}
    </div>
  );
}
