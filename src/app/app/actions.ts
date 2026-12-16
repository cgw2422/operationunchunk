"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { assertTracker } from "@/lib/auth/session";
import { deleteEntry, isEntryKind, saveEntry } from "@/lib/tracking/entries";
import { ValidationError } from "@/lib/tracking/fields";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { dbDate, isLocalDate, instantFromLocal, localTimeOf } from "@/shared/dates";
import * as nutrition from "@/lib/tracking/nutrition";
import { saveWorkout, deleteWorkout } from "@/lib/tracking/workouts";
import { saveHabit, toggleHabit, archiveHabit, addDefaultHabits } from "@/lib/tracking/habits";
import { addProgressPhoto, deleteProgressPhoto, uploadPrivateImage } from "@/lib/tracking/photos";
import { saveOperation, savePreferences, saveDashboardWidgets, reactivateOperation, changeOperationStatus, deleteOperation, TRACKED_FIELDS, type OperationAction } from "@/lib/tracking/operations";
import { publishPrivateMedia, revokePublicCopies, MediaError, storeImage, deleteMedia } from "@/lib/media";
import { syncPublicOperation } from "@/lib/mission";
import { verifyPassword } from "@/lib/auth/password";
import { toGrams } from "@/shared/units";
import { audit } from "@/lib/audit";

export type FormState = { errors?: Record<string, string>; ok?: boolean; message?: string };

function rec(fd: FormData): Record<string, string> {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$")) o[k] = v;
  return o;
}
function safeReturn(s: unknown, fallback = "/app") {
  const r = typeof s === "string" ? s : "";
  return r.startsWith("/app") ? r : fallback;
}
function fail(e: unknown): FormState {
  if (e instanceof ValidationError) return { errors: e.fieldErrors };
  if (e instanceof MediaError) return { errors: { _: e.message } };
  console.error(e);
  return { errors: { _: "Something went wrong saving that. Please try again." } };
}

export async function saveEntryAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  const kind = String(fd.get("kind"));
  if (!isEntryKind(kind)) return { errors: { _: "Unknown entry type." } };
  try {
    await saveEntry(u.id, kind, rec(fd), (fd.get("id") as string) || null);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/app", "layout");
  if (fd.get("stay") === "1") return { ok: true, message: "Saved." };
  redirect(safeReturn(fd.get("returnTo"), `/app/e/${kind}`));
}

export async function deleteEntryAction(fd: FormData) {
  const u = await assertTracker();
  const kind = String(fd.get("kind"));
  if (isEntryKind(kind)) await deleteEntry(u.id, kind, String(fd.get("id")));
  revalidatePath("/app", "layout");
  const rt = fd.get("returnTo");
  if (rt) redirect(safeReturn(rt));
}

export async function quickWaterAction(fd: FormData) {
  const u = await assertTracker();
  const ctx = await getTrackerContext(u.id);
  const ml = Math.round(Number(fd.get("ml")));
  if (!(ml > 0 && ml <= 5000)) return;
  const date = isLocalDate(String(fd.get("date"))) && String(fd.get("date")) <= ctx.today ? String(fd.get("date")) : ctx.today;
  await db.waterEntry.create({ data: { userId: u.id, localDate: dbDate(date), occurredAt: date === ctx.today ? new Date() : instantFromLocal(date, "12:00", ctx.prefs.timezone), amountMl: ml } });
  revalidatePath("/app", "layout");
}

export async function quickWeightAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  try {
    await saveEntry(u.id, "weight", { weight: String(fd.get("weight") ?? ""), date: String(fd.get("date") ?? "") });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/app", "layout");
  return { ok: true, message: "Weigh-in saved." };
}

// ── Nutrition ──
export async function saveFoodEntryAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  const raw: Record<string, unknown> = rec(fd);
  try {
    const photo = fd.get("photo");
    if (photo instanceof File && photo.size > 0) raw.photoId = (await uploadPrivateImage(u.id, photo, "food_photo")).id;
    await nutrition.saveFoodEntry(u.id, raw, (fd.get("id") as string) || null);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/app", "layout");
  if (fd.get("another") === "1") return { ok: true, message: "Added. Log another?" };
  redirect(safeReturn(fd.get("returnTo"), `/app/nutrition?date=${raw.date}`));
}
export async function quickFoodAction(fd: FormData) {
  const u = await assertTracker();
  await nutrition.quickLogFood(u.id, String(fd.get("foodId")), String(fd.get("date")), String(fd.get("mealCategory")), Number(fd.get("quantity") || 1));
  revalidatePath("/app", "layout");
}
export async function deleteFoodEntryAction(fd: FormData) {
  const u = await assertTracker();
  await nutrition.deleteFoodEntry(u.id, String(fd.get("id")));
  revalidatePath("/app", "layout");
}
export async function copyMealsAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  try {
    const n = await nutrition.copyMeals(u.id, String(fd.get("from")), String(fd.get("to")), (fd.get("mealCategory") as string) || undefined);
    revalidatePath("/app", "layout");
    return { ok: true, message: `Copied ${n} item${n === 1 ? "" : "s"}.` };
  } catch (e) {
    return fail(e);
  }
}
export async function saveTemplateAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  try {
    await nutrition.saveMealTemplate(u.id, String(fd.get("name") || ""), String(fd.get("date")), String(fd.get("mealCategory")));
    revalidatePath("/app", "layout");
    return { ok: true, message: "Saved as a meal template." };
  } catch (e) {
    return fail(e);
  }
}
export async function logTemplateAction(fd: FormData) {
  const u = await assertTracker();
  await nutrition.logMealTemplate(u.id, String(fd.get("templateId")), String(fd.get("date")), (fd.get("mealCategory") as string) || undefined);
  revalidatePath("/app", "layout");
}
export async function deleteTemplateAction(fd: FormData) {
  const u = await assertTracker();
  await db.mealTemplate.deleteMany({ where: { id: String(fd.get("id")), userId: u.id } });
  revalidatePath("/app", "layout");
}
export async function saveFoodAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  try {
    await nutrition.saveFood(u.id, rec(fd), (fd.get("id") as string) || null);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/app", "layout");
  redirect("/app/nutrition/foods");
}
export async function toggleFavoriteAction(fd: FormData) {
  const u = await assertTracker();
  await nutrition.toggleFavorite(u.id, String(fd.get("id")));
  revalidatePath("/app", "layout");
}
export async function deleteFoodAction(fd: FormData) {
  const u = await assertTracker();
  await db.food.deleteMany({ where: { id: String(fd.get("id")), userId: u.id } });
  revalidatePath("/app", "layout");
}
export async function saveRecipeAction(input: Parameters<typeof nutrition.saveRecipe>[1], id?: string | null): Promise<FormState & { id?: string }> {
  const u = await assertTracker();
  try {
    const rid = await nutrition.saveRecipe(u.id, input, id);
    revalidatePath("/app", "layout");
    return { ok: true, id: rid };
  } catch (e) {
    return fail(e);
  }
}
export async function logRecipeAction(fd: FormData) {
  const u = await assertTracker();
  await nutrition.logRecipe(u.id, String(fd.get("recipeId")), String(fd.get("date")), String(fd.get("mealCategory")), Number(fd.get("servings") || 1));
  revalidatePath("/app", "layout");
  redirect(`/app/nutrition?date=${fd.get("date")}`);
}
export async function deleteRecipeAction(fd: FormData) {
  const u = await assertTracker();
  await db.recipe.deleteMany({ where: { id: String(fd.get("id")), userId: u.id } });
  revalidatePath("/app", "layout");
  redirect("/app/nutrition/recipes");
}

// ── Workouts ──
export async function saveWorkoutAction(input: unknown, id?: string | null): Promise<FormState & { id?: string }> {
  const u = await assertTracker();
  try {
    const wid = await saveWorkout(u.id, input, id);
    revalidatePath("/app", "layout");
    return { ok: true, id: wid };
  } catch (e) {
    return fail(e);
  }
}
export async function deleteWorkoutAction(fd: FormData) {
  const u = await assertTracker();
  await deleteWorkout(u.id, String(fd.get("id")));
  revalidatePath("/app", "layout");
  redirect(safeReturn(fd.get("returnTo"), "/app/workouts"));
}
export async function deleteWorkoutTemplateAction(fd: FormData) {
  const u = await assertTracker();
  await db.workoutTemplate.deleteMany({ where: { id: String(fd.get("id")), userId: u.id } });
  revalidatePath("/app", "layout");
}

// ── Habits ──
export async function toggleHabitAction(fd: FormData) {
  const u = await assertTracker();
  await toggleHabit(u.id, String(fd.get("habitId")), String(fd.get("date")));
  revalidatePath("/app", "layout");
}
export async function saveHabitAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  try {
    await saveHabit(u.id, { ...rec(fd), daysOfWeek: fd.getAll("daysOfWeek").map(String) }, (fd.get("id") as string) || null);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/app", "layout");
  redirect("/app/habits");
}
export async function archiveHabitAction(fd: FormData) {
  const u = await assertTracker();
  await archiveHabit(u.id, String(fd.get("id")), fd.get("restore") !== "1");
  revalidatePath("/app", "layout");
}
export async function addDefaultHabitsAction() {
  const u = await assertTracker();
  await addDefaultHabits(u.id);
  revalidatePath("/app", "layout");
}

// ── Photos ──
export async function uploadPhotoAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { errors: { photos: "Choose at least one photo." } };
  try {
    for (const f of files.slice(0, 6)) await addProgressPhoto(u.id, f, { date: String(fd.get("date")), pose: String(fd.get("pose")), label: String(fd.get("label") || ""), weight: String(fd.get("weight") || ""), notes: String(fd.get("notes") || "") });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/app", "layout");
  return { ok: true, message: `${files.length} photo${files.length > 1 ? "s" : ""} saved privately.` };
}
export async function deletePhotoAction(fd: FormData) {
  const u = await assertTracker();
  await deleteProgressPhoto(u.id, String(fd.get("id")));
  revalidatePath("/app", "layout");
}
export async function setPhotoPublicAction(fd: FormData) {
  const u = await assertTracker();
  const mediaId = String(fd.get("mediaId"));
  if (fd.get("public") === "1") {
    const pub = await publishPrivateMedia(mediaId, u.id);
    await db.publishingApproval.create({ data: { entityType: "MediaAsset", entityId: pub.id, action: "publish_photo", approvedById: u.id, summary: { sourceId: mediaId } } });
    await audit(u.id, "photo.made_public", "MediaAsset", pub.id);
  } else {
    await revokePublicCopies(mediaId, u.id);
    await audit(u.id, "photo.public_revoked", "MediaAsset", mediaId);
  }
  revalidatePath("/app", "layout");
}
export async function attachMomentPhotoAction(fd: FormData) {
  const u = await assertTracker();
  const id = String(fd.get("id"));
  const m = await db.moment.findFirst({ where: { id, userId: u.id } });
  const file = fd.get("photo");
  if (!m || !(file instanceof File) || !file.size) return;
  const media = await uploadPrivateImage(u.id, file, "moment");
  await db.moment.update({ where: { id }, data: { mediaIds: [...m.mediaIds, media.id] } });
  revalidatePath("/app", "layout");
}

// ── Operation & settings ──
export async function saveOperationAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  const id = (fd.get("id") as string) || null;
  let res: Awaited<ReturnType<typeof saveOperation>>;
  try {
    res = await saveOperation(u.id, rec(fd), id);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/app", "layout");
  if (!id) redirect("/app");
  const bits = [res.changed.length ? `Saved. Updated: ${res.changed.map((k) => TRACKED_FIELDS[k] ?? k).join(", ")}.` : "Saved."];
  if (res.renumbered) bits.push(`Day numbers recalculated for ${res.renumbered} daily mission${res.renumbered === 1 ? "" : "s"}.`);
  return { ok: true, message: bits.join(" ") };
}
export async function reactivateOperationAction(fd: FormData) {
  const u = await assertTracker();
  const ctx = await getTrackerContext(u.id);
  await reactivateOperation(u.id, String(fd.get("id")), ctx.today);
  revalidatePath("/app", "layout");
}
const OP_ACTIONS = ["pause", "resume", "complete", "reopen", "archive", "unarchive"] as const;
export async function operationStatusAction(fd: FormData) {
  const u = await assertTracker();
  const ctx = await getTrackerContext(u.id);
  const action = String(fd.get("action")) as OperationAction;
  const id = String(fd.get("id"));
  const back = safeReturn(fd.get("returnTo"), "/app/operations");
  let msg = "";
  if (!(OP_ACTIONS as readonly string[]).includes(action)) msg = "⚠️ Unknown action.";
  else {
    try {
      await changeOperationStatus(u.id, id, action, { today: ctx.today, endDate: String(fd.get("endDate") || ""), note: String(fd.get("note") || "").slice(0, 500) });
      msg = { pause: "Operation paused. Your history and logging stay available.", resume: "Welcome back — operation resumed.", complete: "Operation completed. Everything stays in your history.", reopen: "Operation reopened.", archive: "Operation archived.", unarchive: "Operation restored from the archive." }[action];
    } catch (e) {
      msg = `⚠️ ${e instanceof Error ? e.message : "Couldn't change the operation."}`;
    }
  }
  revalidatePath("/app", "layout");
  const [path, hash] = back.split("#");
  redirect(`${path}${path.includes("?") ? "&" : "?"}msg=${encodeURIComponent(msg)}${hash ? `#${hash}` : ""}`);
}
export async function deleteOperationAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  if (fd.get("ack") !== "on") return { errors: { ack: "Tick the box to confirm you understand this can't be undone." } };
  const rec2 = await db.user.findUnique({ where: { id: u.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(rec2?.passwordHash, String(fd.get("password") || "")))) return { errors: { password: "Password incorrect." } };
  let r: { missions: number; articles: number };
  try {
    r = await deleteOperation(u.id, String(fd.get("id")), String(fd.get("confirm") || ""));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  redirect(`/app/operations?msg=${encodeURIComponent(`Operation deleted (${r.missions} daily mission${r.missions === 1 ? "" : "s"}${r.articles ? `, ${r.articles} mission log${r.articles === 1 ? "" : "s"} unpublished` : ""}). Your weigh-ins and other entries are still in your history.`)}`);
}
export async function syncPublicOperationAction(fd: FormData) {
  const u = await assertTracker();
  const id = String(fd.get("id"));
  let msg: string;
  if (fd.get("confirm") !== "on") msg = "⚠️ Tick the box to approve updating the public progress page.";
  else {
    try {
      const r = await syncPublicOperation(u, id);
      msg = `Public progress updated${r.renumbered ? `; ${r.renumbered} published day${r.renumbered === 1 ? "" : "s"} renumbered` : ""}. Article URLs are unchanged.`;
    } catch (e) {
      msg = `⚠️ ${e instanceof Error ? e.message : "Couldn't update public progress."}`;
    }
  }
  revalidatePath("/", "layout");
  redirect(`/app/operations/${id}?msg=${encodeURIComponent(msg)}#public`);
}
export async function uploadOperationCoverAction(fd: FormData) {
  const u = await assertTracker();
  const id = String(fd.get("id"));
  const op = await db.operation.findFirst({ where: { id, userId: u.id } });
  if (!op) return;
  let msg = "Cover image updated.";
  if (fd.get("remove") === "1") {
    await db.operation.update({ where: { id }, data: { coverImageId: null } });
    await removeOwnMedia(op.coverImageId, u.id);
    msg = "Cover image removed.";
  } else {
    const file = fd.get("cover");
    if (!(file instanceof File) || !file.size) msg = "⚠️ Choose an image first.";
    else {
      try {
        const media = await storeImage(Buffer.from(await file.arrayBuffer()), file.type, { ownerId: u.id, visibility: "PRIVATE", kind: "operation_cover" });
        await db.operation.update({ where: { id }, data: { coverImageId: media.id } });
        await removeOwnMedia(op.coverImageId, u.id);
      } catch (e) {
        msg = `⚠️ ${e instanceof Error ? e.message : "Upload failed."}`;
      }
    }
  }
  revalidatePath("/app", "layout");
  redirect(`/app/operations/${id}?msg=${encodeURIComponent(msg)}#cover`);
}
async function removeOwnMedia(id: string | null, ownerId: string) {
  if (!id) return;
  const m = await db.mediaAsset.findFirst({ where: { id, ownerId } });
  if (m) await deleteMedia(m);
}
export async function saveOperationMilestoneAction(fd: FormData) {
  const u = await assertTracker();
  const opId = String(fd.get("operationId"));
  const op = await db.operation.findFirst({ where: { id: opId, userId: u.id } });
  if (!op) return;
  const id = String(fd.get("id") || "");
  let msg = "Milestone saved.";
  if (fd.get("delete") === "1") {
    await db.milestone.deleteMany({ where: { id, userId: u.id } });
    msg = "Milestone removed.";
  } else {
    const title = String(fd.get("title") || "").trim().slice(0, 120);
    const prefs = await getTrackerContext(u.id);
    const tw = Number(fd.get("targetWeight"));
    const target = fd.get("targetWeight") && Number.isFinite(tw) && tw > 20 && tw < 1500 ? toGrams(tw, prefs.prefs.weightUnit) : null;
    const achieved = String(fd.get("achievedOn") || "");
    const data = { title, description: String(fd.get("description") || "").trim().slice(0, 500) || null, targetWeightGrams: target, kind: (target != null ? "WEIGHT" : "NON_SCALE") as "WEIGHT" | "NON_SCALE", achievedOn: isLocalDate(achieved) ? dbDate(achieved) : null, operationId: opId };
    if (!title) msg = "⚠️ Give the milestone a name.";
    else if (id) await db.milestone.updateMany({ where: { id, userId: u.id }, data });
    else await db.milestone.create({ data: { ...data, userId: u.id } });
  }
  revalidatePath("/app", "layout");
  redirect(`/app/operations/${opId}?msg=${encodeURIComponent(msg)}#milestones`);
}
export async function savePreferencesAction(_: FormState, fd: FormData): Promise<FormState> {
  const u = await assertTracker();
  try {
    await savePreferences(u.id, {
      timezone: fd.get("timezone"),
      weightUnit: fd.get("weightUnit"),
      lengthUnit: fd.get("lengthUnit"),
      volumeUnit: fd.get("volumeUnit"),
      disabledCategories: fd.getAll("disabled").map(String),
      mealCategories: String(fd.get("mealCategories") || "").split(",").map((s) => s.trim()).filter(Boolean),
      waterPresets: String(fd.get("waterPresets") || "").split(",").map((s) => Number(s.trim())).filter((n) => n > 0),
      showBmi: fd.get("showBmi") === "on",
      height: fd.get("height") ? Number(fd.get("height")) : null,
    });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/app", "layout");
  return { ok: true, message: "Preferences saved." };
}
export async function saveWidgetsAction(fd: FormData) {
  const u = await assertTracker();
  const chosen = fd.getAll("widgets").map(String);
  const order = (k: string) => Number(fd.get(`order:${k}`)) || 99;
  await saveDashboardWidgets(u.id, chosen.sort((a, b) => order(a) - order(b)));
  revalidatePath("/app", "layout");
  redirect("/app");
}
export async function bookmarkScriptureAction(fd: FormData) {
  const u = await assertTracker();
  const s = await db.scripture.findUnique({ where: { id: String(fd.get("scriptureId")) } });
  if (!s) return;
  const existing = await db.scriptureBookmark.findFirst({ where: { userId: u.id, scriptureId: s.id } });
  if (existing) await db.scriptureBookmark.delete({ where: { id: existing.id } });
  else await db.scriptureBookmark.create({ data: { userId: u.id, scriptureId: s.id, reference: s.reference, text: s.text } });
  revalidatePath("/app", "layout");
}
export async function markPrayerAnsweredAction(fd: FormData) {
  const u = await assertTracker();
  await db.prayerEntry.updateMany({ where: { id: String(fd.get("id")), userId: u.id }, data: { answeredAt: new Date(), answerNote: String(fd.get("answerNote") || "") || null } });
  revalidatePath("/app", "layout");
}
export async function nowTime(tz: string) {
  return localTimeOf(new Date(), tz);
}
