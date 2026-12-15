// Server component: private, read-only summary of one tracked day.
import Link from "next/link";
import type { GatheredDay } from "@/lib/tracking/day";
import type { TrackerPrefs } from "@/lib/tracking/context";
import { formatWeight, formatVolume, formatMinutes, metersToMiles, round, formatLength } from "@/shared/units";
import { MEASUREMENT_LABELS, HEALTH_LABELS, ACTIVITY_LABELS } from "@/shared/tracking";
import { signedPrivateUrl } from "@/lib/media";

export function DayDetail({ day, prefs, editable = true }: { day: GatheredDay; prefs: TrackerPrefs; editable?: boolean }) {
  const s = day.stats;
  const q = `?date=${day.date}`;
  const tile = (label: string, value: string, href?: string) => (
    <div className="border border-stone-200 bg-white p-2">
      <p className="text-[0.7rem] font-bold uppercase tracking-wide text-stone-700">{label}</p>
      <p className="font-display text-2xl">{value}</p>
      {href && editable && <Link href={href} className="text-xs font-semibold text-mission underline">Edit</Link>}
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tile("Weight", formatWeight(s.weightGrams, prefs.weightUnit), `/app/weight${q}`)}
        {tile("Calories", s.foodEntries ? `${Math.round(s.calories).toLocaleString()}${s.hasEstimates ? "*" : ""}` : "—", `/app/nutrition${q}`)}
        {tile("Protein", s.foodEntries ? `${Math.round(s.proteinG)} g` : "—", `/app/nutrition${q}`)}
        {tile("Water", s.waterMl ? formatVolume(s.waterMl, prefs.volumeUnit) : "—", `/app/water${q}`)}
        {tile("Steps", s.steps ? s.steps.toLocaleString() : "—", `/app/e/activity`)}
        {tile("Exercise", s.exerciseMinutes ? formatMinutes(s.exerciseMinutes) : "—", `/app/workouts`)}
        {tile("Sleep", s.sleepMinutes ? formatMinutes(s.sleepMinutes) : "—", `/app/e/sleep`)}
        {tile("Habits", s.habitsDue ? `${s.habitsDone}/${s.habitsDue}` : "—", `/app/habits${q}`)}
      </div>
      {s.hasEstimates && <p className="hint">* Includes estimated food entries.</p>}
      <List title="Meals" items={day.foods.map((f) => `${f.mealCategory}: ${f.name}${f.calories ? ` · ${f.calories} cal` : ""}${f.source !== "MANUAL" ? " (estimate)" : ""}`)} />
      <List title="Activity" items={[...day.activities.map((a) => `${a.title || ACTIVITY_LABELS[a.activityType] || a.activityType}${a.steps ? ` · ${a.steps.toLocaleString()} steps` : ""}${a.distanceM ? ` · ${round(metersToMiles(a.distanceM), 1)} mi` : ""}${a.durationMin ? ` · ${formatMinutes(a.durationMin)}` : ""}${a.isFamily ? " 👨‍👩‍👧" : ""}`), ...day.workouts.map((w) => `🏋️ ${w.name || w.workoutType}${w.durationMin ? ` · ${formatMinutes(w.durationMin)}` : ""} · ${w.exercises.length} exercises`)]} />
      <List title="Measurements" items={day.measurements.map((m) => `${MEASUREMENT_LABELS[m.type] ?? m.type}: ${m.type === "body_fat" ? `${Number(m.value)}%` : formatLength(Number(m.value), prefs.lengthUnit)}`)} sensitive />
      <List title="Health" items={day.health.map((h) => `${HEALTH_LABELS[h.kind] ?? h.kind}${h.systolic ? ` ${h.systolic}/${h.diastolic}` : h.value != null ? ` ${Number(h.value)}` : ""}${h.text ? ` — ${h.text}` : ""}`)} sensitive />
      <List title="Mood & energy" items={day.mood.map((m) => [m.mood && `Mood ${m.mood}/5`, m.energy && `Energy ${m.energy}/5`, m.stress && `Stress ${m.stress}/5`, m.notes].filter(Boolean).join(" · "))} sensitive />
      <List title="Wins & family moments" items={day.moments.map((m) => `${m.kind === "FAMILY_ACTIVITY" ? "👨‍👩‍👧" : "🏅"} ${m.title}`)} />
      <List title="Milestones reached" items={day.milestones.map((m) => `🏆 ${m.title}`)} />
      <List title="Gratitude" items={day.gratitude.map((g) => g.content)} sensitive />
      <List title="Bible reading" items={day.bible.map((b) => `${b.book} ${b.chapter}${b.verseStart ? `:${b.verseStart}${b.verseEnd ? `-${b.verseEnd}` : ""}` : ""}${b.notes ? ` — ${b.notes}` : ""}`)} sensitive />
      <List title="Prayer" items={day.prayers.map((p) => `${p.content.slice(0, 80)}${p.answeredAt ? " (answered)" : ""}`)} sensitive />
      <List title="Journal" items={day.journals.map((j) => j.title || j.prompt || "Entry")} sensitive />
      {day.photos.length > 0 && (
        <section><h3 className="font-heading font-extrabold">Progress photos <span className="text-xs font-normal">🔒</span></h3>
          <div className="mt-1 flex gap-2 overflow-x-auto">{day.photos.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.id} src={signedPrivateUrl(p.mediaId)} alt={`Private progress photo, ${p.pose.toLowerCase()}`} className="h-32 w-auto border border-stone-300 object-cover" />
          ))}</div></section>
      )}
    </div>
  );
}

function List({ title, items, sensitive }: { title: string; items: string[]; sensitive?: boolean }) {
  if (!items.length) return null;
  return (
    <section>
      <h3 className="font-heading font-extrabold">{title} {sensitive && <span className="text-xs font-normal" title="Private">🔒</span>}</h3>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </section>
  );
}
