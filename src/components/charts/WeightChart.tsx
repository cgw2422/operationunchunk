"use client";
import { ComposedChart, Line, Scatter, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid } from "recharts";

export interface ChartPoint {
  date: string;
  weight: number | null;
  avg: number | null;
}

function fmt(d: string) {
  const dt = new Date(`${d}T00:00:00Z`);
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * Daily weigh-ins as dots and a 7-day rolling average line. Days with no weigh-in are kept as
 * gaps (null) so missing entries are visible and never interpolated as data.
 */
export function WeightChart({ data, unit, goal, height = 280, title = "Weight history" }: { data: ChartPoint[]; unit: string; goal?: number | null; height?: number; title?: string }) {
  const vals = data.flatMap((d) => [d.weight, d.avg]).filter((v): v is number => v != null);
  if (!vals.length) return <p className="text-sm text-stone-700">No weigh-ins in this range yet.</p>;
  const min = Math.min(...vals, goal ?? Infinity), max = Math.max(...vals);
  const pad = Math.max(2, (max - min) * 0.12);
  const weighed = data.filter((d) => d.weight != null);
  return (
    <figure>
      <div style={{ height }} role="img" aria-label={`${title}: ${weighed.length} weigh-ins from ${fmt(data[0].date)} to ${fmt(data[data.length - 1].date)}. Latest ${weighed.at(-1)?.weight} ${unit}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="#ddd6c8" vertical={false} />
            <XAxis dataKey="date" tickFormatter={fmt} tick={{ fontSize: 11, fill: "#5e5749" }} minTickGap={28} />
            <YAxis domain={[Math.floor(min - pad), Math.ceil(max + pad)]} tick={{ fontSize: 11, fill: "#5e5749" }} width={48} />
            <Tooltip labelFormatter={(l) => fmt(String(l))} formatter={(v, n) => [v == null ? "—" : `${v} ${unit}`, n === "avg" ? "7-day average" : "Weigh-in"]} />
            {goal != null && <ReferenceLine y={goal} stroke="#556B2F" strokeDasharray="6 4" label={{ value: "Goal", position: "insideTopRight", fill: "#556B2F", fontSize: 11 }} />}
            <Line type="monotone" dataKey="avg" stroke="#F28C28" strokeWidth={3} dot={false} connectNulls isAnimationActive={false} />
            <Scatter dataKey="weight" fill="#20231E" isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-1 flex flex-wrap gap-4 text-xs text-stone-700">
        <span><span aria-hidden className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-charcoal" />Daily weigh-in</span>
        <span><span aria-hidden className="mr-1 inline-block h-1 w-4 bg-signal align-middle" />7-day average (smooths normal day-to-day ups and downs)</span>
        <span>Gaps = days without a weigh-in</span>
      </figcaption>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer font-semibold text-mission">View as table</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-stone-200"><th className="py-1">Date</th><th>Weigh-in ({unit})</th><th>7-day avg</th></tr></thead>
            <tbody>
              {weighed.slice().reverse().map((d) => (
                <tr key={d.date} className="border-b border-stone-200/60"><td className="py-1">{fmt(d.date)}</td><td>{d.weight}</td><td>{d.avg ?? "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

export function SimpleBarChart({ data, unit, label, color = "#556B2F", goal }: { data: { date: string; value: number | null }[]; unit: string; label: string; color?: string; goal?: number | null }) {
  const max = Math.max(1, ...data.map((d) => d.value ?? 0), goal ?? 0);
  return (
    <figure>
      <div className="flex h-32 items-end gap-[2px]" role="img" aria-label={`${label} by day`}>
        {data.map((d) => (
          <div key={d.date} className="relative flex-1" title={`${fmt(d.date)}: ${d.value == null ? "no entry" : `${d.value} ${unit}`}`}>
            <div style={{ height: `${((d.value ?? 0) / max) * 100}%`, background: d.value == null ? "transparent" : color }} className="min-h-[1px] w-full rounded-t-[1px]" />
          </div>
        ))}
      </div>
      {goal != null && <p className="mt-1 text-xs text-stone-700">Goal: {goal} {unit}</p>}
      <details className="mt-1 text-sm">
        <summary className="cursor-pointer font-semibold text-mission">View as table</summary>
        <ul className="mt-1 max-h-40 overflow-auto text-xs">{data.filter((d) => d.value != null).map((d) => <li key={d.date}>{fmt(d.date)}: {d.value} {unit}</li>)}</ul>
      </details>
    </figure>
  );
}
