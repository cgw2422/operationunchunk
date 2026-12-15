// Tracking app navigation (shared by the side nav and the "More" page).
export const APP_NAV_GROUPS: { title: string; items: [href: string, label: string, category?: string][] }[] = [
  { title: "Today", items: [["/app", "Dashboard"], ["/app/mission", "Complete Today's Mission"]] },
  { title: "Track", items: [["/app/weight", "Weight", "weight"], ["/app/nutrition", "Nutrition", "nutrition"], ["/app/water", "Water", "water"], ["/app/e/activity", "Activity", "activity"], ["/app/workouts", "Workouts", "workouts"], ["/app/e/sleep", "Sleep", "sleep"], ["/app/measurements", "Measurements", "measurements"], ["/app/e/health", "Health", "health"], ["/app/e/mood", "Mood & energy", "mood"], ["/app/habits", "Habits", "habits"], ["/app/photos", "Progress photos", "photos"]] },
  { title: "Life", items: [["/app/faith", "Faith", "faith"], ["/app/e/journal", "Journal", "journal"], ["/app/e/moment", "Family & victories", "family"], ["/app/e/milestone", "Milestones", "milestones"]] },
  { title: "Review", items: [["/app/progress", "Progress"], ["/app/reports", "Reports"], ["/app/history", "History"], ["/app/settings", "Settings"]] },
];
