// Account-level operations: personal data export and account deletion.
// Every query is scoped to the requesting user's own id.
import { db } from "./db";
import { storage } from "./storage";
import { audit } from "./audit";

export async function exportUserData(userId: string) {
  const w = { where: { userId } };
  const [user, preferences, operations, weights, measurements, foods, foodEntries, templates, recipes, water, activities, workouts, workoutTemplates, sleep, health, moods, habits, photos, milestones, moments, journals, bookmarks, prayers, bible, gratitude, summaries, reports, media] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { id: true, email: true, name: true, createdAt: true, lastLoginAt: true, mfaEnabled: true } }),
    db.userPreference.findUnique({ where: { userId } }),
    db.operation.findMany(w), db.weightEntry.findMany(w), db.measurementEntry.findMany(w), db.food.findMany(w), db.foodEntry.findMany(w),
    db.mealTemplate.findMany({ ...w, include: { items: true } }), db.recipe.findMany({ ...w, include: { ingredients: true } }), db.waterEntry.findMany(w),
    db.activityEntry.findMany(w), db.workout.findMany({ ...w, include: { exercises: { include: { sets: true } } } }), db.workoutTemplate.findMany(w),
    db.sleepEntry.findMany(w), db.healthEntry.findMany(w), db.moodEntry.findMany(w), db.habit.findMany({ ...w, include: { completions: true } }),
    db.progressPhoto.findMany(w), db.milestone.findMany(w), db.moment.findMany(w), db.journalEntry.findMany(w), db.scriptureBookmark.findMany(w),
    db.prayerEntry.findMany(w), db.bibleReading.findMany(w), db.gratitudeEntry.findMany(w), db.dailySummary.findMany(w), db.progressReport.findMany(w),
    db.mediaAsset.findMany({ where: { ownerId: userId }, select: { id: true, kind: true, visibility: true, mimeType: true, alt: true, caption: true, createdAt: true } }),
  ]);
  await audit(userId, "account.export", "User", userId);
  return {
    exportedAt: new Date().toISOString(),
    note: "Personal data export from Operation Unchunk. Weights are stored in grams, lengths in centimeters, volumes in milliliters, distances in meters. Image files are not embedded; download them from the app.",
    user, preferences, operations, weights, measurements, foods, foodEntries, templates, recipes, water, activities, workouts, workoutTemplates, sleep, health, moods,
    habits, photos, milestones, moments, journals, bookmarks, prayers, bible, gratitude, summaries, reports, media,
  };
}

export class AccountError extends Error {}

/** Permanently deletes a user and their private data and files. */
export async function deleteAccount(userId: string) {
  const u = await db.user.findUnique({ where: { id: userId }, select: { isFounder: true } });
  if (!u) return;
  if (u.isFounder) throw new AccountError("The founder account can't be deleted from the app. It owns the public site's content; see DEPLOYMENT.md for the manual procedure.");
  const authored = await db.article.count({ where: { authorId: userId } });
  if (authored) throw new AccountError("This account authored articles. An administrator needs to reassign them before the account can be deleted.");
  const media = await db.mediaAsset.findMany({ where: { ownerId: userId }, select: { storageKey: true } });
  await db.$transaction([db.session.deleteMany({ where: { userId } }), db.user.delete({ where: { id: userId } })]);
  for (const m of media) await storage().delete(m.storageKey).catch(() => undefined);
  await audit(null, "account.deleted", "User", userId);
}
