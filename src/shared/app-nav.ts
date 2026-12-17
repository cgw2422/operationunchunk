// Tracking app navigation (shared by the side nav and the "More" page).
export const APP_NAV_GROUPS: { title: string; items: [href: string, label: string, category?: string][] }[] = [
  { title: "Today", items: [["/app", "Mission Control"], ["/app/check-in", "Daily check-in"], ["/app/mission", "Complete Today's Mission"]] },
  { title: "Track", items: [["/app/nutrition", "Food", "nutrition"], ["/app/water", "Water", "water"], ["/app/fasting", "Fasting"], ["/app/weight", "Weight", "weight"], ["/app/e/health", "Health readings", "health"], ["/app/measurements", "Measurements", "measurements"], ["/app/e/sleep", "Sleep", "sleep"], ["/app/e/activity", "Activity", "activity"], ["/app/workouts", "Workouts", "workouts"], ["/app/e/mood", "Mood & energy", "mood"], ["/app/habits", "Habits", "habits"], ["/app/photos", "Progress photos", "photos"]] },
  { title: "Life", items: [["/app/journal", "Journal", "journal"], ["/app/faith", "Faith", "faith"], ["/app/e/moment", "Family & victories", "family"], ["/app/milestones", "Milestones", "milestones"]] },
  { title: "Review", items: [["/app/progress", "Progress"], ["/app/reports", "Reports"], ["/app/history", "History"], ["/app/operations", "Operations"], ["/app/share", "Public dashboard & privacy"], ["/app/install", "Install the app"], ["/app/settings", "Settings"]] },
];

/** Site management shortcuts, each shown only with its permission (the admin pages check again). */
export const MANAGE_LINKS: [href: string, label: string, permission: string][] = [
  ["/admin/newsletters", "Newsletter designer", "newsletters.manage"],
  ["/admin/articles", "Article management", "articles.manage"],
  ["/admin/videos", "Video management", "articles.manage"],
  ["/admin/settings", "Website management", "settings.manage"],
];

export const QUICK_LOG: { href: string; label: string; emoji: string; cat?: string }[] = [
  { href: "/app/log/weight", label: "Weight", emoji: "⚖️", cat: "weight" },
  { href: "/app/nutrition/add", label: "Food", emoji: "🍽️", cat: "nutrition" },
  { href: "/app/water", label: "Water", emoji: "💧", cat: "water" },
  { href: "/app/log/activity?activityType=steps", label: "Steps", emoji: "👟", cat: "activity" },
  { href: "/app/workouts/new", label: "Workout", emoji: "🏋️", cat: "workouts" },
  { href: "/app/log/sleep", label: "Sleep", emoji: "😴", cat: "sleep" },
  { href: "/app/photos", label: "Progress photo", emoji: "📸", cat: "photos" },
  { href: "/app/log/health?kind=BLOOD_PRESSURE", label: "Blood pressure", emoji: "❤️", cat: "health" },
  { href: "/app/journal/new", label: "Journal", emoji: "📝", cat: "journal" },
  { href: "/app/log/prayer", label: "Prayer", emoji: "🙏", cat: "faith" },
  { href: "/app/log/gratitude", label: "Gratitude", emoji: "🌄", cat: "faith" },
  { href: "/app/log/moment?kind=FAMILY_ACTIVITY", label: "Family activity", emoji: "👨‍👦", cat: "family" },
  { href: "/app/log/moment?kind=NON_SCALE_VICTORY", label: "Non-scale victory", emoji: "🏆", cat: "family" },
  { href: "/app/log/mood", label: "Mood & energy", emoji: "🙂", cat: "mood" },
  { href: "/app/log/measurement", label: "Measurement", emoji: "📏", cat: "measurements" },
];
