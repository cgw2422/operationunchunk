import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { rateLimit } from "@/lib/rate-limit";
import { getTrackerContext } from "@/lib/tracking/context";
import { metricSeries } from "@/lib/tracking/metrics";
import { METRIC_KEYS, METRICS, displayNumber, metricUnit, isBp, isMetricKey, type MetricKey } from "@/shared/metrics";
import { isLocalDate } from "@/shared/dates";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Quote, and neutralise spreadsheet formulas.
  return /^[=+\-@\t\r]/.test(s) ? `"'${s.replace(/"/g, '""')}"` : /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The signed-in owner's own recorded readings as CSV (one row per real reading; nothing filled in). */
export async function GET(req: Request) {
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!can(u, "tracking.own")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await rateLimit(`csv:${u.id}`, 30, 3600)).ok) return NextResponse.json({ error: "Too many exports. Try again later." }, { status: 429 });
  const sp = new URL(req.url).searchParams;
  const m = sp.get("metric") ?? "all";
  const from = sp.get("from") ?? undefined, to = sp.get("to") ?? undefined;
  if ((from && !isLocalDate(from)) || (to && !isLocalDate(to)) || (m !== "all" && !isMetricKey(m))) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { prefs } = await getTrackerContext(u.id);
  const units = { weightUnit: prefs.weightUnit, lengthUnit: prefs.lengthUnit, volumeUnit: prefs.volumeUnit };
  const metrics: MetricKey[] = m === "all" ? [...METRIC_KEYS] : [m as MetricKey];
  const lines = ["metric,date,time,value,diastolic,unit"];
  for (const k of metrics) {
    for (const r of await metricSeries(u.id, k, { from, to }, prefs.heightCm)) {
      const time = r.measuredAt ? r.measuredAt.toLocaleTimeString("en-US", { timeZone: prefs.timezone, hour: "2-digit", minute: "2-digit", hour12: false }) : "";
      lines.push([METRICS[k].label, r.localDate, time, displayNumber(k, r.value, units), isBp(r.value) ? r.value.diastolic : "", metricUnit(k, units) || "BMI"].map(cell).join(","));
    }
  }
  return new NextResponse(lines.join("\n") + "\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="unchunk-${m}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
