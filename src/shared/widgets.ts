export const DASHBOARD_WIDGETS: { key: string; label: string; category?: string }[] = [
  { key: "mission", label: "Today's mission status" },
  { key: "weight", label: "Weight & goal progress", category: "weight" },
  { key: "trend", label: "Recent weight trend", category: "weight" },
  { key: "today", label: "Today's numbers" },
  { key: "water", label: "Water quick-add", category: "water" },
  { key: "habits", label: "Daily habits", category: "habits" },
  { key: "scripture", label: "Scripture of the day", category: "faith" },
  { key: "reflection", label: "Daily reflection", category: "journal" },
  { key: "quicklog", label: "Quick log buttons" },
];
export const DEFAULT_WIDGETS = DASHBOARD_WIDGETS.map((w) => w.key);
