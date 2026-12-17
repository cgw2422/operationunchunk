// Frozen "Today's Mission Report" content stored in the newsletter block's props (client-safe).
export interface MissionReport {
  date: string;
  dateLabel: string;
  day: number | null;
  operationName: string | null;
  /** null value = not recorded. */
  headline: { label: string; value: string | null; note?: string | null }[];
  metrics: { label: string; value: string | null }[];
  milestones: { title: string; date: string }[];
  journal: { title: string | null; sections: { label: string; text: string }[] }[];
  photos: { url: string; caption: string }[];
  builtAt: string;
}

export function isMissionReport(v: unknown): v is MissionReport {
  const r = v as MissionReport;
  return !!r && typeof r === "object" && typeof r.date === "string" && Array.isArray(r.headline) && Array.isArray(r.metrics);
}
