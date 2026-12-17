"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { assertTracker } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { savePersonalMilestone, setMilestonePublic } from "@/lib/tracking/milestones";
import { isLocalDate } from "@/shared/dates";
import { toGrams } from "@/shared/units";

function back(msg: string): never {
  revalidatePath("/", "layout");
  redirect(`/app/milestones?msg=${encodeURIComponent(msg)}`);
}

export async function savePersonalMilestoneAction(fd: FormData) {
  const u = await assertTracker();
  const { prefs, today } = await getTrackerContext(u.id);
  const title = String(fd.get("title") || "").trim();
  if (!title) back("Give the milestone a name.");
  const achieved = String(fd.get("achievedOn") || "");
  if (achieved && (!isLocalDate(achieved) || achieved > today)) back("Choose a date that isn't in the future.");
  const tw = Number(fd.get("targetWeight"));
  const target = fd.get("targetWeight") && Number.isFinite(tw) && tw > 20 && tw < 1500 ? toGrams(tw, prefs.weightUnit) : null;
  await savePersonalMilestone(u.id, { id: String(fd.get("id") || "") || null, title, description: String(fd.get("description") || ""), achievedOn: achieved || null, targetWeightGrams: target });
  back("Milestone saved.");
}

export async function deleteMilestoneAction(fd: FormData) {
  const u = await assertTracker();
  const id = String(fd.get("id"));
  const m = await db.milestone.findFirst({ where: { id, userId: u.id, ruleKey: null } });
  if (m) {
    await db.publicMilestone.updateMany({ where: { sourceId: m.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await db.milestone.delete({ where: { id: m.id } });
  }
  back("Milestone removed.");
}

export async function milestonePublicAction(fd: FormData) {
  const u = await assertTracker();
  const ok = await setMilestonePublic(u, String(fd.get("id")), fd.get("public") === "1");
  back(ok ? (fd.get("public") === "1" ? "Shared on the public site." : "No longer public.") : "That milestone can't be shared yet.");
}
