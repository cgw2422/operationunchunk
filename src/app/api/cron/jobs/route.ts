// Scheduled publishing runner. Call with `Authorization: Bearer $CRON_SECRET` (e.g. Railway cron
// every 5 minutes, or `npm run jobs:run`). Jobs are claimed atomically, so overlapping runs are safe.
import { NextResponse } from "next/server";
import { runDueJobs } from "@/lib/mission";
import { refreshSubscriberStatuses, retryPendingSignups } from "@/lib/newsletter/signup";
import { safeEqual } from "@/lib/crypto";
import { autoSyncIfDue } from "@/lib/integrations/tiktok";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const jobs = await runDueJobs();
  const signups = await retryPendingSignups().catch(() => null);
  const statuses = await refreshSubscriberStatuses(25).catch(() => null);
  const tiktok = await autoSyncIfDue().catch(() => null);
  return NextResponse.json({ ok: true, jobs: jobs.length, failed: jobs.filter((j) => !j.ok).length, signups, statusesChecked: statuses?.checked ?? 0, tiktok: tiktok ? ("error" in tiktok ? "error" : { created: tiktok.created }) : "skipped" });
}
