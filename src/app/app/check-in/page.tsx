import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { latestReadings, readingWhen } from "@/lib/tracking/metrics";
import { db } from "@/lib/db";
import { formatMetric, isBp } from "@/shared/metrics";
import { formatLongDate, localTimeOf, fromDbDate } from "@/shared/dates";
import { round, fromCm } from "@/shared/units";
import { CheckInForm } from "@/components/app/CheckInForm";
import { QueueReview } from "@/components/app/QueueReview";

export const metadata = { title: "Daily check-in" };

export default async function CheckInPage() {
  const u = await requireTrackerPage("/app/check-in");
  const ctx = await getTrackerContext(u.id);
  const { prefs, today } = ctx;
  const [r, mood] = await Promise.all([
    latestReadings(u.id, prefs.heightCm),
    db.moodEntry.findMany({ where: { userId: u.id }, orderBy: { occurredAt: "desc" }, take: 20, select: { mood: true, energy: true, localDate: true, occurredAt: true } }),
  ]);
  const when = (x: { localDate: string; measuredAt: Date | null }) => readingWhen(x, prefs.timezone, today);
  const line = (k: keyof typeof r, text?: (v: never) => string) => {
    const x = r[k];
    if (!x) return null;
    return `${text ? text(x.value as never) : formatMetric(k, x.value, prefs)} · ${when(x)}`;
  };
  const bp = r.bloodPressure && isBp(r.bloodPressure.value) ? r.bloodPressure.value : null;
  const lastMood = mood.find((m) => m.mood != null);
  const lastEnergy = mood.find((m) => m.energy != null);
  const last: Record<string, string | null> = {
    weight: line("weight"),
    waist: r.waist ? `${round(fromCm(Number(r.waist.value), prefs.lengthUnit), 1)} ${prefs.lengthUnit === "IN" ? "in" : "cm"} · ${when(r.waist)}` : null,
    systolic: bp && r.bloodPressure ? `${bp.systolic}/${bp.diastolic} · ${when(r.bloodPressure)}` : null,
    diastolic: bp && r.bloodPressure ? `${bp.systolic}/${bp.diastolic} · ${when(r.bloodPressure)}` : null,
    glucose: line("glucose"),
    ketones: line("ketones"),
    restingHeartRate: line("restingHeartRate"),
    sleepHours: line("sleep"),
    steps: r.steps ? `${formatMetric("steps", r.steps.value, prefs)} on ${when(r.steps)}` : null,
    water: r.water ? `${formatMetric("water", r.water.value, prefs)} on ${when(r.water)}` : null,
    calories: r.calories ? `${formatMetric("calories", r.calories.value, prefs)} on ${when(r.calories)}` : null,
    protein: r.protein ? `${formatMetric("protein", r.protein.value, prefs)} on ${when(r.protein)}` : null,
    mood: lastMood ? `${lastMood.mood}/5 · ${readingWhen({ localDate: fromDbDate(lastMood.localDate), measuredAt: lastMood.occurredAt }, prefs.timezone, today)}` : null,
    energy: lastEnergy ? `${lastEnergy.energy}/5 · ${readingWhen({ localDate: fromDbDate(lastEnergy.localDate), measuredAt: lastEnergy.occurredAt }, prefs.timezone, today)}` : null,
  };
  return (
    <div className="mx-auto max-w-xl">
      <p className="eyebrow text-mission">{formatLongDate(today)}{ctx.dayNumber && ctx.dayNumber > 0 ? ` · Day ${ctx.dayNumber}` : ""}</p>
      <h1 className="font-display mt-1 text-5xl">Daily check-in</h1>
      <p className="mt-1 text-sm text-stone-700">🔒 Private. Fill in only what you measured. Nothing is pre-filled or copied from earlier days. Daily totals like steps and water add to anything already logged that day.</p>
      <div className="mt-4">
        <QueueReview userId={u.id} />
        <CheckInForm userId={u.id} today={today} nowTime={localTimeOf(new Date(), prefs.timezone)} units={{ weight: prefs.weightUnit === "LB" ? "lb" : "kg", length: prefs.lengthUnit === "IN" ? "in" : "cm", volume: prefs.volumeUnit === "OZ" ? "oz" : "ml" }} last={last} />
      </div>
      <p className="mt-2 text-xs text-stone-700">For your own records: this app doesn&apos;t diagnose anything or give medical advice. <Link href="/app/history" className="underline">History</Link> lists every entry so you can edit or delete it.</p>
    </div>
  );
}
