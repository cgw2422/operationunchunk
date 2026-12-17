"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { assertTracker } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { ValidationError } from "@/lib/tracking/fields";
import { startFast, endFast, updateFast, deleteFast } from "@/lib/tracking/fasting";
import { instantFromLocal, isLocalDate } from "@/shared/dates";

function when(fd: FormData, prefix: string, tz: string): Date | null {
  const d = String(fd.get(`${prefix}Date`) || ""), t = String(fd.get(`${prefix}Time`) || "");
  if (!d && !t) return null;
  if (!isLocalDate(d) || !/^\d{2}:\d{2}$/.test(t)) return new Date(NaN);
  return instantFromLocal(d, t, tz);
}
function back(msg: string, err = false): never {
  revalidatePath("/app", "layout");
  redirect(`/app/fasting?${err ? "err" : "msg"}=${encodeURIComponent(msg)}`);
}
async function run(fn: () => Promise<unknown>, ok: string) {
  try { await fn(); } catch (e) {
    if (e instanceof ValidationError) back(e.message, true);
    throw e;
  }
  back(ok);
}

export async function startFastAction(fd: FormData) {
  const u = await assertTracker();
  const { prefs } = await getTrackerContext(u.id);
  await run(() => startFast(u.id, when(fd, "start", prefs.timezone) ?? new Date(), String(fd.get("notes") || "") || null), "Fast started.");
}
export async function endFastAction(fd: FormData) {
  const u = await assertTracker();
  const { prefs } = await getTrackerContext(u.id);
  await run(() => endFast(u.id, String(fd.get("id")), when(fd, "end", prefs.timezone) ?? new Date(), fd.has("notes") ? String(fd.get("notes") || "") : null), "Fast ended.");
}
export async function updateFastAction(fd: FormData) {
  const u = await assertTracker();
  const { prefs } = await getTrackerContext(u.id);
  await run(() => updateFast(u.id, String(fd.get("id")), { startedAt: when(fd, "start", prefs.timezone) ?? new Date(NaN), endedAt: when(fd, "end", prefs.timezone), notes: String(fd.get("notes") || "") || null }), "Saved.");
}
export async function deleteFastAction(fd: FormData) {
  const u = await assertTracker();
  await deleteFast(u.id, String(fd.get("id")));
  back("Deleted.");
}
