import { db } from "./db";
import { daysBetween, type LocalDate } from "@/shared/dates";

/** Deterministic KJV scripture of the day from the admin-managed library. */
export async function scriptureOfTheDay(date: LocalDate) {
  const all = await db.scripture.findMany({ where: { active: true }, orderBy: { reference: "asc" } });
  if (!all.length) return null;
  return all[((daysBetween("2024-01-01", date) % all.length) + all.length) % all.length];
}
