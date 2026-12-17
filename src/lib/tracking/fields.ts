import { ENTRY_TYPES, type EntryField, type EntryKind } from "@/shared/tracking";
import { toGrams, toCm, toMl, fromGrams, fromCm, fromMl, round } from "@/shared/units";
import { isLocalDate, instantFromLocal, localTimeOf, fromDbDate, type LocalDate } from "@/shared/dates";
import type { TrackerPrefs } from "./context";

export class ValidationError extends Error {
  constructor(public fieldErrors: Record<string, string>) {
    super(Object.values(fieldErrors)[0] ?? "Invalid input");
  }
}

export type ParsedValues = Record<string, string | number | boolean | null>;

function visible(f: EntryField, raw: Record<string, string>): boolean {
  if (!f.showIf) return true;
  return f.showIf.in.includes(raw[f.showIf.field] ?? "");
}

/** Parse + validate raw form strings according to the field config. Numbers are validated in display units. */
export function parseFields(kind: EntryKind, raw: Record<string, string>, prefs: TrackerPrefs): ParsedValues {
  const def = ENTRY_TYPES[kind];
  const out: ParsedValues = {};
  const errors: Record<string, string> = {};
  for (const f of def.fields) {
    const v = (raw[f.name] ?? "").trim();
    if (!visible(f, raw)) {
      out[f.name] = f.type === "toggle" ? false : null;
      continue;
    }
    if (f.type === "toggle") {
      out[f.name] = v === "on" || v === "true";
      continue;
    }
    if (!v) {
      if (f.required) errors[f.name] = `${f.label} is required.`;
      out[f.name] = null;
      continue;
    }
    switch (f.type) {
      case "text":
      case "textarea":
      case "select":
        if (v.length > (f.type === "textarea" ? 20000 : 500)) errors[f.name] = `${f.label} is too long.`;
        if (f.type === "select" && f.options && !f.options.some((o) => o.value === v)) errors[f.name] = `Choose a valid ${f.label.toLowerCase()}.`;
        out[f.name] = v;
        break;
      case "time":
        if (!/^\d{2}:\d{2}$/.test(v)) errors[f.name] = `${f.label} must be a time.`;
        out[f.name] = v;
        break;
      case "date":
        if (!isLocalDate(v)) errors[f.name] = `${f.label} must be a date.`;
        out[f.name] = v;
        break;
      default: {
        const n = Number(v.replace(/,/g, ""));
        if (!Number.isFinite(n)) {
          errors[f.name] = `${f.label} must be a number.`;
          break;
        }
        if (f.min != null && n < f.min) errors[f.name] = `${f.label} must be at least ${f.min}.`;
        if (f.max != null && n > f.max) errors[f.name] = `${f.label} must be at most ${f.max}.`;
        if (["number", "minutes", "rating"].includes(f.type) && f.step == null && !Number.isInteger(n)) errors[f.name] = `${f.label} must be a whole number.`;
        out[f.name] = n;
      }
    }
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return out;
}

export function parseWhen(raw: Record<string, string>, prefs: TrackerPrefs, today: LocalDate, withTime: boolean) {
  const date = raw.date && isLocalDate(raw.date) ? raw.date : today;
  if (date > today) throw new ValidationError({ date: "Entries can't be dated in the future." });
  const time = withTime && raw.time && /^\d{2}:\d{2}$/.test(raw.time) ? raw.time : withTime ? localTimeOf(new Date(), prefs.timezone) : "12:00";
  return { localDate: date, occurredAt: instantFromLocal(date, time, prefs.timezone) };
}

const num = (v: unknown) => (typeof v === "number" ? v : null);
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

export function distanceToMeters(v: number | null, prefs: TrackerPrefs) {
  if (v == null) return null;
  return Math.round(prefs.weightUnit === "LB" ? v * 1609.344 : v * 1000);
}
export function metersToDisplay(m: number | null | undefined, prefs: TrackerPrefs) {
  if (m == null) return null;
  return round(prefs.weightUnit === "LB" ? m / 1609.344 : m / 1000, 2);
}
export const distanceUnit = (prefs: TrackerPrefs) => (prefs.weightUnit === "LB" ? "mi" : "km");

/** Map validated values → Prisma data (without userId). */
export function toData(kind: EntryKind, v: ParsedValues, when: { localDate: string; occurredAt: Date }, prefs: TrackerPrefs): Record<string, unknown> {
  const d = new Date(`${when.localDate}T00:00:00Z`);
  switch (kind) {
    case "weight":
      return { localDate: d, occurredAt: when.occurredAt, weightGrams: toGrams(num(v.weight)!, prefs.weightUnit), notes: str(v.notes) };
    case "measurement": {
      const type = v.type === "custom" ? `custom:${(str(v.customName) ?? "Custom").slice(0, 40)}` : String(v.type);
      const value = type === "body_fat" ? num(v.value)! : round(toCm(num(v.value)!, prefs.lengthUnit), 2);
      return { localDate: d, occurredAt: when.occurredAt, type, value, notes: str(v.notes) };
    }
    case "water":
      return { localDate: d, occurredAt: when.occurredAt, amountMl: toMl(num(v.amount)!, prefs.volumeUnit) };
    case "activity":
      return {
        localDate: d, occurredAt: when.occurredAt, activityType: String(v.activityType), title: str(v.title), steps: num(v.steps),
        distanceM: distanceToMeters(num(v.distance), prefs), durationMin: num(v.durationMin), activeMinutes: num(v.activeMinutes),
        isFamily: !!v.isFamily || v.activityType === "family", notes: str(v.notes),
      };
    case "sleep": {
      let bed: Date | null = null, wake: Date | null = null;
      if (str(v.wakeTime)) wake = instantFromLocal(when.localDate, String(v.wakeTime), prefs.timezone);
      if (str(v.bedtime) && wake) {
        bed = instantFromLocal(when.localDate, String(v.bedtime), prefs.timezone);
        if (bed >= wake) bed = new Date(bed.getTime() - 86_400_000); // went to bed the previous evening
      }
      let duration = num(v.durationMin);
      if (duration == null && bed && wake) duration = Math.round((wake.getTime() - bed.getTime()) / 60000);
      if (duration == null) throw new ValidationError({ durationMin: "Enter total sleep, or both bedtime and wake time." });
      return { localDate: d, bedtime: bed, wakeTime: wake, durationMin: duration, quality: num(v.quality), cpapUsed: v.cpapUsed ? true : null, cpapHours: v.cpapUsed ? num(v.cpapHours) : null, notes: str(v.notes) };
    }
    case "health": {
      const kind2 = String(v.kind);
      if (kind2 === "BLOOD_PRESSURE" && (num(v.systolic) == null || num(v.diastolic) == null)) throw new ValidationError({ systolic: "Enter both systolic and diastolic." });
      if (kind2 === "RESTING_HEART_RATE" && num(v.pulse) == null) throw new ValidationError({ pulse: "Enter your heart rate." });
      if (kind2 === "BLOOD_GLUCOSE" && num(v.value) == null) throw new ValidationError({ value: "Enter the glucose reading." });
      if (kind2 === "BLOOD_KETONES" && num(v.ketones) == null) throw new ValidationError({ ketones: "Enter the ketone reading." });
      if (kind2.endsWith("_NOTE") && !str(v.text)) throw new ValidationError({ text: "Add a note." });
      return { localDate: d, occurredAt: when.occurredAt, kind: kind2, systolic: num(v.systolic), diastolic: num(v.diastolic), pulse: num(v.pulse), value: kind2 === "BLOOD_KETONES" ? num(v.ketones) : num(v.value), unit: kind2 === "BLOOD_GLUCOSE" ? str(v.unit) ?? "mg/dL" : kind2 === "BLOOD_KETONES" ? "mmol/L" : null, text: str(v.text) };
    }
    case "mood":
      if (["mood", "energy", "hunger", "stress", "motivation", "wellbeing"].every((k) => v[k] == null) && !str(v.notes)) throw new ValidationError({ mood: "Rate at least one item." });
      return { localDate: d, occurredAt: when.occurredAt, mood: num(v.mood), energy: num(v.energy), hunger: num(v.hunger), stress: num(v.stress), motivation: num(v.motivation), wellbeing: num(v.wellbeing), notes: str(v.notes) };
    case "gratitude":
      return { localDate: d, content: String(v.content) };
    case "prayer":
      return { localDate: d, content: String(v.content), category: str(v.category), isRequest: !!v.isRequest, answeredAt: v.answered ? new Date() : null, answerNote: v.answered ? str(v.answerNote) : null };
    case "bible": {
      if (num(v.verseStart) != null && num(v.verseEnd) != null && num(v.verseEnd)! < num(v.verseStart)!) throw new ValidationError({ verseEnd: "End verse must be after start verse." });
      return { localDate: d, book: String(v.book), chapter: num(v.chapter)!, verseStart: num(v.verseStart), verseEnd: num(v.verseEnd), planName: str(v.planName), notes: str(v.notes) };
    }
    case "journal":
      return { localDate: d, kind: str(v.kind) ?? "DAILY", prompt: str(v.prompt), title: str(v.title), content: String(v.content), scriptureRef: str(v.scriptureRef) };
    case "moment": {
      const url = str(v.videoUrl);
      if (url && !/^https:\/\/\S+$/.test(url)) throw new ValidationError({ videoUrl: "Video link must start with https://" });
      return { localDate: d, kind: String(v.kind), title: String(v.title), description: str(v.description), category: str(v.category), videoUrl: url };
    }
    case "milestone":
      return { kind: String(v.kind), title: String(v.title), description: str(v.description), targetWeightGrams: num(v.targetWeight) != null ? toGrams(num(v.targetWeight)!, prefs.weightUnit) : null, achievedOn: v.achieved ? d : null };
  }
}

/** Row → raw form defaults (display units). */
export function toFormDefaults(kind: EntryKind, row: Record<string, unknown>, prefs: TrackerPrefs): Record<string, string> {
  const s = (x: unknown) => (x == null ? "" : String(x));
  const date = row.localDate instanceof Date ? fromDbDate(row.localDate) : row.achievedOn instanceof Date ? fromDbDate(row.achievedOn) : "";
  const time = row.occurredAt instanceof Date ? localTimeOf(row.occurredAt, prefs.timezone) : "";
  const base: Record<string, string> = { date, time };
  switch (kind) {
    case "weight": return { ...base, weight: s(round(fromGrams(Number(row.weightGrams), prefs.weightUnit), 1)), notes: s(row.notes) };
    case "measurement": {
      const t = String(row.type);
      const isCustom = t.startsWith("custom:");
      return { ...base, type: isCustom ? "custom" : t, customName: isCustom ? t.slice(7) : "", value: s(t === "body_fat" ? Number(row.value) : round(fromCm(Number(row.value), prefs.lengthUnit), 1)), notes: s(row.notes) };
    }
    case "water": return { ...base, amount: s(Math.round(fromMl(Number(row.amountMl), prefs.volumeUnit))) };
    case "activity": return { ...base, activityType: s(row.activityType), title: s(row.title), steps: s(row.steps), distance: s(metersToDisplay(row.distanceM as number | null, prefs)), durationMin: s(row.durationMin), activeMinutes: s(row.activeMinutes), isFamily: row.isFamily ? "on" : "", notes: s(row.notes) };
    case "sleep": return { ...base, bedtime: row.bedtime instanceof Date ? localTimeOf(row.bedtime, prefs.timezone) : "", wakeTime: row.wakeTime instanceof Date ? localTimeOf(row.wakeTime, prefs.timezone) : "", durationMin: s(row.durationMin), quality: s(row.quality), cpapUsed: row.cpapUsed ? "on" : "", cpapHours: s(row.cpapHours), notes: s(row.notes) };
    case "health": return { ...base, kind: s(row.kind), systolic: s(row.systolic), diastolic: s(row.diastolic), pulse: s(row.pulse), value: row.kind === "BLOOD_KETONES" ? "" : s(row.value), ketones: row.kind === "BLOOD_KETONES" ? s(row.value) : "", unit: s(row.unit), text: s(row.text) };
    case "mood": return { ...base, mood: s(row.mood), energy: s(row.energy), hunger: s(row.hunger), stress: s(row.stress), motivation: s(row.motivation), wellbeing: s(row.wellbeing), notes: s(row.notes) };
    case "gratitude": return { ...base, content: s(row.content) };
    case "prayer": return { ...base, content: s(row.content), category: s(row.category), isRequest: row.isRequest ? "on" : "", answered: row.answeredAt ? "on" : "", answerNote: s(row.answerNote) };
    case "bible": return { ...base, book: s(row.book), chapter: s(row.chapter), verseStart: s(row.verseStart), verseEnd: s(row.verseEnd), planName: s(row.planName), notes: s(row.notes) };
    case "journal": return { ...base, kind: s(row.kind), prompt: s(row.prompt), title: s(row.title), content: s(row.content), scriptureRef: s(row.scriptureRef) };
    case "moment": return { ...base, kind: s(row.kind), title: s(row.title), description: s(row.description), category: s(row.category), videoUrl: s(row.videoUrl) };
    case "milestone": return { ...base, kind: s(row.kind), title: s(row.title), description: s(row.description), targetWeight: row.targetWeightGrams ? s(round(fromGrams(Number(row.targetWeightGrams), prefs.weightUnit), 1)) : "", achieved: row.achievedOn ? "on" : "" };
  }
}
