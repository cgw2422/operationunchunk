import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { MEASUREMENT_LABELS } from "@/shared/tracking";
import { formatLength, fromCm, round } from "@/shared/units";
import { fromDbDate, formatShortDate } from "@/shared/dates";
import { EntryList } from "@/components/app/EntryList";
import { summarize } from "@/lib/tracking/format";
import { EmptyState } from "@/components/ui";

export const metadata = { title: "Measurements" };

export default async function MeasurementsPage({ searchParams }: { searchParams: Promise<{ compare?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const rows = await db.measurementEntry.findMany({ where: { userId: u.id }, orderBy: [{ localDate: "asc" }, { occurredAt: "asc" }] });
  const { compare } = await searchParams;
  const byType = new Map<string, typeof rows>();
  for (const r of rows) byType.set(r.type, [...(byType.get(r.type) ?? []), r]);
  const fmt = (type: string, v: number) => (type === "body_fat" ? `${round(v, 1)}%` : formatLength(v, ctx.prefs.lengthUnit));
  const label = (t: string) => (t.startsWith("custom:") ? t.slice(7) : MEASUREMENT_LABELS[t] ?? t);
  const dates = [...new Set(rows.map((r) => fromDbDate(r.localDate)))];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="font-display text-5xl">Measurements</h1><p className="text-sm text-stone-700">🔒 Private by default.</p></div><Link href="/app/log/measurement?returnTo=/app/measurements" className="btn btn-primary">+ Add measurement</Link></div>
      {byType.size ? (
        <>
          <div className="overflow-x-auto">
            <table className="panel w-full min-w-[480px] text-sm">
              <thead><tr className="border-b border-stone-200 text-left"><th className="p-2">Measurement</th><th className="p-2">Starting</th><th className="p-2">{compare ? formatShortDate(compare) : "Current"}</th><th className="p-2">Change</th><th className="p-2">History</th></tr></thead>
              <tbody>
                {[...byType.entries()].map(([t, list]) => {
                  const first = list[0];
                  const cur = compare ? [...list].reverse().find((x) => fromDbDate(x.localDate) <= compare) ?? first : list[list.length - 1];
                  const ch = Number(cur.value) - Number(first.value);
                  const max = Math.max(...list.map((x) => Number(x.value))), min = Math.min(...list.map((x) => Number(x.value)));
                  return (
                    <tr key={t} className="border-b border-stone-200/60">
                      <td className="p-2 font-semibold">{label(t)}</td>
                      <td className="p-2">{fmt(t, Number(first.value))}<br /><span className="text-xs text-stone-700">{formatShortDate(fromDbDate(first.localDate))}</span></td>
                      <td className="p-2">{fmt(t, Number(cur.value))}<br /><span className="text-xs text-stone-700">{formatShortDate(fromDbDate(cur.localDate))}</span></td>
                      <td className="p-2 font-semibold">{ch === 0 ? "—" : `${ch > 0 ? "+" : "−"}${t === "body_fat" ? `${round(Math.abs(ch), 1)}%` : `${round(fromCm(Math.abs(ch), ctx.prefs.lengthUnit), 1)} ${ctx.prefs.lengthUnit === "IN" ? "in" : "cm"}`}`}</td>
                      <td className="p-2"><span className="flex h-8 items-end gap-[2px]" aria-label={`${list.length} entries`}>{list.slice(-20).map((x) => <span key={x.id} className="w-1.5 bg-mission" style={{ height: `${max === min ? 50 : 15 + ((Number(x.value) - min) / (max - min)) * 85}%` }} />)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {dates.length > 1 && (
            <form className="flex flex-wrap items-end gap-2"><div className="field"><label className="label" htmlFor="cmp">Compare start to</label><select id="cmp" name="compare" defaultValue={compare} className="input">{dates.map((d) => <option key={d} value={d}>{formatShortDate(d)}</option>)}</select></div><button className="btn btn-outline">Compare</button></form>
          )}
          <EntryList kind="measurement" items={[...rows].reverse().slice(0, 40).map((r) => ({ id: r.id, ...summarize("measurement", r as never, ctx.prefs) }))} returnTo="/app/measurements" />
        </>
      ) : <EmptyState title="No measurements yet" action={<Link className="btn btn-green" href="/app/log/measurement?returnTo=/app/measurements">Add starting measurements</Link>}>Measurements often change even when the scale doesn&apos;t.</EmptyState>}
    </div>
  );
}
