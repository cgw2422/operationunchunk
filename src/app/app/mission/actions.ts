"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { assertTracker } from "@/lib/auth/session";
import { isLocalDate, instantFromLocal } from "@/shared/dates";
import { getTrackerContext } from "@/lib/tracking/context";
import * as mission from "@/lib/mission";

function dateOf(fd: FormData) {
  const d = String(fd.get("date") || "");
  if (!isLocalDate(d)) throw new mission.MissionError("Invalid date.");
  return d;
}
function back(date: string, msg?: string, step?: string): never {
  redirect(`/app/mission?date=${date}${msg ? `&msg=${encodeURIComponent(msg)}` : ""}${step ? `#${step}` : ""}`);
}
function refresh() {
  revalidatePath("/", "layout");
}
async function guard<T>(date: string, fn: () => Promise<T>, okMsg: string, step?: string) {
  try {
    await fn();
  } catch (e) {
    if (e instanceof mission.MissionError) back(date, `⚠️ ${e.message}`, step);
    throw e;
  }
  refresh();
  back(date, okMsg, step);
}

export async function completeDayAction(fd: FormData) {
  const u = await assertTracker();
  const date = dateOf(fd);
  const ctx = await getTrackerContext(u.id);
  if (date > ctx.today) back(date, "⚠️ You can't complete a future day.");
  await guard(date, () => mission.completeDay(u.id, date), "Day completed. Your stats are captured privately.", "share");
}

export async function reopenDayAction(fd: FormData) {
  const u = await assertTracker();
  const date = dateOf(fd);
  await guard(date, () => mission.reopenDay(u.id, date), "Day reopened. Published content stays as-is until you republish or unpublish.");
}

export async function saveDraftAction(fd: FormData) {
  const u = await assertTracker();
  const date = dateOf(fd);
  const log: Record<string, string> = {};
  for (const [k] of mission.LOG_FIELDS) log[k] = String(fd.get(`log.${k}`) ?? "");
  const raw = {
    stats: fd.getAll("stats").map(String),
    mealIds: fd.getAll("mealIds").map(String),
    photoMediaIds: fd.getAll("photoMediaIds").map(String),
    momentIds: fd.getAll("momentIds").map(String),
    milestoneIds: fd.getAll("milestoneIds").map(String),
    log,
  };
  const generate = fd.get("generate") === "1";
  await guard(date, async () => {
    await mission.saveDraft(u.id, date, raw);
    if (generate) await mission.generateMissionLog(u, date);
  }, generate ? "Mission log draft generated. Preview it below." : "Draft saved.", generate ? "preview" : "share");
}

export async function approveAction(fd: FormData) {
  const u = await assertTracker();
  const date = dateOf(fd);
  if (fd.get("confirm") !== "on") back(date, "⚠️ Check the box to confirm you reviewed what will be public.", "approve");
  const ctx = await getTrackerContext(u.id);
  let runAt: Date | null = null;
  if (fd.get("mode") === "schedule") {
    const d = String(fd.get("schedDate") || ""), t = String(fd.get("schedTime") || "");
    if (!isLocalDate(d) || !/^\d{2}:\d{2}$/.test(t)) back(date, "⚠️ Pick a date and time to schedule.", "approve");
    runAt = instantFromLocal(d, t, ctx.prefs.timezone);
  }
  await guard(date, () => mission.approveDay(u, date, runAt), runAt ? "Approved and scheduled." : "Published! Your mission log is live.", "published");
}

export async function unpublishAction(fd: FormData) {
  const u = await assertTracker();
  const date = dateOf(fd);
  await guard(date, () => mission.unpublishDay(u, date), "Unpublished. The public snapshot, photos and article are no longer visible.");
}

export async function recaptureStatsAction(fd: FormData) {
  const u = await assertTracker();
  const date = dateOf(fd);
  await guard(date, () => mission.recaptureStats(u.id, date), "Stats re-captured from your corrected entries. Nothing public changed.", "review");
}

export async function moveDateAction(fd: FormData) {
  const u = await assertTracker();
  const date = dateOf(fd);
  const to = String(fd.get("newDate") || "");
  if (!isLocalDate(to)) back(date, "⚠️ Choose the correct date.", "correct-date");
  if (fd.get("confirm") !== "on") back(date, "⚠️ Tick the box to confirm moving this day's entries.", "correct-date");
  const ctx = await getTrackerContext(u.id);
  try {
    await mission.moveMissionDate(u.id, date, to, ctx.today);
  } catch (e) {
    if (e instanceof mission.MissionError) back(date, `⚠️ ${e.message}`, "correct-date");
    throw e;
  }
  refresh();
  back(to, "Mission moved to this date. If it was published, the public version stays as it was until you update the published mission.");
}

export async function updatePublishedAction(fd: FormData) {
  const u = await assertTracker();
  const date = dateOf(fd);
  if (fd.get("confirm") !== "on") back(date, "⚠️ Check the box to confirm you reviewed the public changes.", "public-changes");
  await guard(date, () => mission.updatePublishedMission(u, date, { refreshArticle: fd.get("refreshArticle") === "on" }), "Published mission updated. The article kept its URL and the previous version is in its revision history.", "published");
}
