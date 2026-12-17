import type { EntryKind } from "@/shared/tracking";
import { ACTIVITY_LABELS, HEALTH_LABELS, MEASUREMENT_LABELS } from "@/shared/tracking";
import { formatWeight, formatVolume, formatLength, formatMinutes } from "@/shared/units";
import { fromDbDate, formatShortDate, localTimeOf } from "@/shared/dates";
import type { TrackerPrefs } from "./context";
import { metersToDisplay, distanceUnit } from "./fields";

export function unitLabels(p: TrackerPrefs) {
  return { weight: p.weightUnit === "LB" ? "lb" : "kg", length: p.lengthUnit === "IN" ? "in" : "cm", volume: p.volumeUnit === "OZ" ? "oz" : "ml", distance: distanceUnit(p) };
}

/** One-line summary of an entry for history lists. */
export function summarize(kind: EntryKind, r: Record<string, unknown>, p: TrackerPrefs): { title: string; detail?: string; when: string } {
  const date = r.localDate instanceof Date ? fromDbDate(r.localDate) : r.achievedOn instanceof Date ? fromDbDate(r.achievedOn) : null;
  const when = [date ? formatShortDate(date) : "Not yet achieved", r.occurredAt instanceof Date ? localTimeOf(r.occurredAt, p.timezone) : null].filter(Boolean).join(" · ");
  const s = (x: unknown) => (x == null ? "" : String(x));
  switch (kind) {
    case "weight": return { title: formatWeight(Number(r.weightGrams), p.weightUnit), detail: s(r.notes), when };
    case "measurement": {
      const t = String(r.type);
      const label = t.startsWith("custom:") ? t.slice(7) : MEASUREMENT_LABELS[t] ?? t;
      return { title: `${label}: ${t === "body_fat" ? `${Number(r.value)}%` : formatLength(Number(r.value), p.lengthUnit)}`, detail: s(r.notes), when };
    }
    case "water": return { title: formatVolume(Number(r.amountMl), p.volumeUnit), when };
    case "activity": {
      const bits = [r.steps ? `${Number(r.steps).toLocaleString()} steps` : null, r.durationMin ? formatMinutes(Number(r.durationMin)) : null, r.distanceM ? `${metersToDisplay(Number(r.distanceM), p)} ${distanceUnit(p)}` : null].filter(Boolean);
      return { title: s(r.title) || ACTIVITY_LABELS[String(r.activityType)] || "Activity", detail: bits.join(" · ") + (r.isFamily ? " · 👨‍👦 family" : ""), when };
    }
    case "sleep": return { title: formatMinutes(Number(r.durationMin)), detail: [r.quality ? `Quality ${r.quality}/5` : null, r.cpapUsed ? `CPAP${r.cpapHours ? ` ${r.cpapHours}h` : ""}` : null, s(r.notes)].filter(Boolean).join(" · "), when };
    case "health": {
      const k = String(r.kind);
      const title = k === "BLOOD_PRESSURE" ? `${r.systolic}/${r.diastolic} mmHg${r.pulse ? ` · ${r.pulse} bpm` : ""}` : k === "RESTING_HEART_RATE" ? `${r.pulse} bpm` : k === "BLOOD_GLUCOSE" ? `${Number(r.value)} ${s(r.unit)}` : k === "BLOOD_KETONES" ? `${Number(r.value)} mmol/L ketones` : HEALTH_LABELS[k];
      return { title: `${HEALTH_LABELS[k]}${k.endsWith("_NOTE") ? "" : `: ${title}`}`, detail: s(r.text), when };
    }
    case "mood": return { title: ["mood", "energy", "hunger", "stress", "motivation", "wellbeing"].filter((x) => r[x] != null).map((x) => `${x[0].toUpperCase()}${x.slice(1)} ${r[x]}/5`).join(" · ") || "Check-in", detail: s(r.notes), when };
    case "gratitude": return { title: s(r.content), when };
    case "prayer": return { title: s(r.content), detail: [r.category, r.isRequest ? "Request" : null, r.answeredAt ? "✓ Answered" : null].filter(Boolean).join(" · "), when };
    case "bible": return { title: `${r.book} ${r.chapter}${r.verseStart ? `:${r.verseStart}${r.verseEnd ? `-${r.verseEnd}` : ""}` : ""}`, detail: s(r.notes), when };
    case "journal": return { title: s(r.title) || s(r.prompt) || "Journal entry", detail: s(r.content).slice(0, 160), when };
    case "moment": return { title: s(r.title), detail: [r.kind === "FAMILY_ACTIVITY" ? "Family" : "Non-scale victory", s(r.description).slice(0, 120)].filter(Boolean).join(" · "), when };
    case "milestone": return { title: s(r.title), detail: [r.targetWeightGrams ? `Target ${formatWeight(Number(r.targetWeightGrams), p.weightUnit)}` : null, s(r.description)].filter(Boolean).join(" · "), when };
  }
}
