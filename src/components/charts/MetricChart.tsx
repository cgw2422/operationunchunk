"use client";
import { ComposedChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from "recharts";

export interface MetricPoint {
  date: string;
  /** Optional time label ("7:05 AM") for readings taken at a specific time. */
  time?: string | null;
  value: number;
  /** Second series (diastolic for blood pressure). */
  value2?: number | null;
}

const fmt = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const fmtLong = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * Recorded readings only: each point is a real measurement on its real date. Lines join the actual
 * readings; nothing is filled in for days without one. Includes an accessible table.
 */
export function MetricChart({ data, unit, label, series2Label, goal, color = "#556B2F", height = 220 }: {
  data: MetricPoint[]; unit: string; label: string; series2Label?: string; goal?: number | null; color?: string; height?: number;
}) {
  if (!data.length) return <p className="text-sm text-stone-700">No recorded {label.toLowerCase()} in this range.</p>;
  const rows = data.map((d, i) => ({ ...d, x: Date.parse(`${d.date}T12:00:00Z`) + i }));
  const vals = data.flatMap((d) => [d.value, d.value2 ?? null]).filter((v): v is number => v != null);
  const min = Math.min(...vals, goal ?? Infinity), max = Math.max(...vals, goal ?? -Infinity);
  const pad = Math.max(1, (max - min) * 0.12);
  const last = data.at(-1)!;
  return (
    <figure>
      <div style={{ height }} role="img" aria-label={`${label}: ${data.length} recorded reading${data.length === 1 ? "" : "s"} from ${fmtLong(data[0].date)} to ${fmtLong(last.date)}. Latest ${last.value}${last.value2 != null ? `/${last.value2}` : ""} ${unit}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="#ddd6c8" vertical={false} />
            <XAxis dataKey="x" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={fmt} tick={{ fontSize: 11, fill: "#5e5749" }} minTickGap={28} />
            <YAxis domain={[Math.floor(min - pad), Math.ceil(max + pad)]} tick={{ fontSize: 11, fill: "#5e5749" }} width={48} />
            <Tooltip labelFormatter={(l) => fmt(Number(l))} formatter={(v, n) => [`${v} ${unit}`, n === "value2" ? series2Label ?? "" : label]} />
            {goal != null && <ReferenceLine y={goal} stroke="#556B2F" strokeDasharray="6 4" />}
            <Line type="linear" dataKey="value" stroke={color} strokeWidth={2} dot={{ r: 3, fill: color }} isAnimationActive={false} />
            {series2Label && <Line type="linear" dataKey="value2" stroke="#F28C28" strokeWidth={2} dot={{ r: 3, fill: "#F28C28" }} isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {series2Label && (
        <figcaption className="mt-1 flex gap-4 text-xs text-stone-700">
          <span><span aria-hidden className="mr-1 inline-block h-1 w-4 align-middle" style={{ background: color }} />{label}</span>
          <span><span aria-hidden className="mr-1 inline-block h-1 w-4 bg-signal align-middle" />{series2Label}</span>
        </figcaption>
      )}
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer font-semibold text-mission">View as table</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{label} readings</caption>
            <thead><tr className="border-b border-stone-200"><th scope="col" className="py-1">Date</th><th scope="col">{series2Label ? `${label} / ${series2Label}` : label} ({unit})</th></tr></thead>
            <tbody>
              {data.slice().reverse().map((d, i) => (
                <tr key={`${d.date}-${i}`} className="border-b border-stone-200/60"><td className="py-1">{fmtLong(d.date)}{d.time ? `, ${d.time}` : ""}</td><td>{d.value}{d.value2 != null ? `/${d.value2}` : ""}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
