// Daily check-in submissions from the app (online saves and offline-queue replays).
// Same-origin JSON only; the signed-in user must have their own tracking permission; every entry is
// written for that user only. Responses never include other users' data.
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { sameOrigin } from "@/lib/request";
import { rateLimit } from "@/lib/rate-limit";
import { checkInSchema, saveCheckIn } from "@/lib/tracking/checkin";
import { revalidatePath } from "next/cache";
import { detectWeightMilestones } from "@/lib/tracking/milestones";

export const dynamic = "force-dynamic";
const noStore = { "cache-control": "no-store" };

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false, errors: { _: "Bad request origin." } }, { status: 403, headers: noStore });
  const u = await getCurrentUser();
  if (!u) return NextResponse.json({ ok: false, errors: { _: "You're signed out. Sign in again and your saved check-ins will sync." } }, { status: 401, headers: noStore });
  if (!can(u, "tracking.own")) return NextResponse.json({ ok: false, errors: { _: "Not allowed." } }, { status: 403, headers: noStore });
  if (!(await rateLimit(`checkin:${u.id}`, 120, 3600)).ok) return NextResponse.json({ ok: false, errors: { _: "Too many saves in a short time. Try again shortly." } }, { status: 429, headers: noStore });
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, errors: { _: "Invalid request." } }, { status: 400, headers: noStore }); }
  const p = checkInSchema.safeParse(body);
  if (!p.success) return NextResponse.json({ ok: false, errors: { _: p.error.issues[0]?.message ?? "Invalid check-in." } }, { status: 400, headers: noStore });
  const result = await saveCheckIn(u.id, p.data);
  if (result.ok && !result.duplicate) {
    if (result.saved?.some((x) => x.field === "weight")) await detectWeightMilestones(u.id).catch(() => {});
    revalidatePath("/app", "layout");
  }
  return NextResponse.json(result, { status: result.ok || result.confirm ? 200 : 422, headers: noStore });
}
