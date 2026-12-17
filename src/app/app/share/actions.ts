"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { assertTracker } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { MissionError } from "@/lib/mission";
import { approveReadings, revokePublicReading } from "@/lib/tracking/public-readings";
import { METRIC_KEYS, readPublicMetrics, serializePublicMetrics } from "@/shared/metrics";

function done(msg: string, isError = false): never {
  revalidatePath("/", "layout");
  redirect(`/app/share?${isError ? "err" : "msg"}=${encodeURIComponent(msg)}`);
}

export async function saveVisibilityAction(fd: FormData) {
  const u = await assertTracker();
  const cur = readPublicMetrics((await db.userPreference.findUnique({ where: { userId: u.id }, select: { publicMetrics: true } }))?.publicMetrics);
  for (const k of METRIC_KEYS) {
    const pub = fd.get(`${k}:public`) === "on";
    cur.metrics[k] = { public: pub, chart: pub && fd.get(`${k}:chart`) === "on", date: fd.get(`${k}:date`) === "on" };
  }
  cur.empty = fd.get("empty") === "hide" ? "hide" : "show";
  const json = serializePublicMetrics(cur) as object;
  await db.userPreference.upsert({ where: { userId: u.id }, create: { userId: u.id, publicMetrics: json }, update: { publicMetrics: json } });
  await audit(u.id, "public_metrics.updated", "UserPreference", u.id, { public: METRIC_KEYS.filter((k) => cur.metrics[k].public) });
  done("Visibility saved.");
}

export async function approveReadingsAction(fd: FormData) {
  const u = await assertTracker();
  const keys = fd.getAll("key").map(String).filter(Boolean);
  if (!keys.length) done("Choose at least one reading to share.", true);
  let n = 0;
  try {
    n = await approveReadings(u, keys);
  } catch (e) {
    if (e instanceof MissionError) done(e.message, true);
    throw e;
  }
  done(n ? `${n} reading${n === 1 ? "" : "s"} now on your public dashboard.` : "Nothing was shared: those readings no longer exist.");
}

export async function revokeReadingAction(fd: FormData) {
  const u = await assertTracker();
  await revokePublicReading(u, String(fd.get("id")));
  done("Removed from the public dashboard.");
}
