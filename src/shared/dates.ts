// Time-zone aware calendar-day helpers. A "local date" is a YYYY-MM-DD string in the user's zone.
// In the DB, local dates are stored in @db.Date columns as UTC-midnight Date objects.
import { TZDate } from "@date-fns/tz";

export type LocalDate = string; // YYYY-MM-DD

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isLocalDate(s: string): s is LocalDate {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** The calendar date of `instant` in `timeZone`. */
export function localDateOf(instant: Date, timeZone: string): LocalDate {
  const z = new TZDate(instant.getTime(), timeZone);
  const y = z.getFullYear();
  const m = String(z.getMonth() + 1).padStart(2, "0");
  const d = String(z.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayIn(timeZone: string, now = new Date()): LocalDate {
  return localDateOf(now, timeZone);
}

/** Local date string → Date at UTC midnight (for @db.Date columns). */
export function dbDate(local: LocalDate): Date {
  return new Date(`${local}T00:00:00.000Z`);
}

/** @db.Date value → local date string. */
export function fromDbDate(d: Date): LocalDate {
  return d.toISOString().slice(0, 10);
}

export function addDays(local: LocalDate, days: number): LocalDate {
  const d = dbDate(local);
  d.setUTCDate(d.getUTCDate() + days);
  return fromDbDate(d);
}

/** Whole days between two local dates (b - a). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((dbDate(b).getTime() - dbDate(a).getTime()) / 86_400_000);
}

/** Operation day number: the start date is Day 1. */
export function operationDay(startDate: LocalDate, date: LocalDate): number {
  return daysBetween(startDate, date) + 1;
}

/** Build a UTC instant from a local date + HH:mm in a zone. */
export function instantFromLocal(local: LocalDate, time: string, timeZone: string): Date {
  const [y, m, d] = local.split("-").map(Number);
  const [hh, mm] = (time || "12:00").split(":").map(Number);
  return new Date(new TZDate(y, m - 1, d, hh || 0, mm || 0, 0, timeZone).getTime());
}

export function localTimeOf(instant: Date, timeZone: string): string {
  const z = new TZDate(instant.getTime(), timeZone);
  return `${String(z.getHours()).padStart(2, "0")}:${String(z.getMinutes()).padStart(2, "0")}`;
}

export function startOfWeek(local: LocalDate): LocalDate {
  const dow = dbDate(local).getUTCDay(); // 0 = Sunday
  return addDays(local, -dow);
}
export function startOfMonth(local: LocalDate): LocalDate {
  return `${local.slice(0, 7)}-01`;
}
export function endOfMonth(local: LocalDate): LocalDate {
  const d = dbDate(startOfMonth(local));
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return fromDbDate(d);
}
export function eachDay(from: LocalDate, to: LocalDate): LocalDate[] {
  const out: LocalDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function formatLongDate(local: LocalDate): string {
  return dbDate(local).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });
}
export function formatShortDate(local: LocalDate): string {
  return dbDate(local).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
}
export function formatInstant(d: Date, timeZone: string): string {
  return d.toLocaleString("en-US", { timeZone, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export const VALID_TIMEZONES: string[] =
  typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["UTC", "America/Chicago"];

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
