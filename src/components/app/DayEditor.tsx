// Server component: every private record of one day, each with Edit / Delete, plus "add" links
// for that date. Used by the daily mission page so a past (even published) day can be corrected
// without deleting and recreating the mission.
import Link from "next/link";
import type { GatheredDay } from "@/lib/tracking/day";
import type { TrackerPrefs } from "@/lib/tracking/context";
import type { EntryKind } from "@/shared/tracking";
import { summarize } from "@/lib/tracking/format";
import { formatMinutes } from "@/shared/units";
import { signedPrivateUrl } from "@/lib/media";
import { deleteEntryAction, deleteFoodEntryAction, deleteWorkoutAction, deletePhotoAction } from "@/app/app/actions";
import { ConfirmButton } from "@/components/ui/client";
import { PhotoUpload } from "./PhotoUpload";

type Row = { id: string; title: string; detail?: string; edit: string; del: { action: (fd: FormData) => Promise<void>; kind?: string } };

export function DayEditor({ day, prefs, today, returnTo }: { day: GatheredDay; prefs: TrackerPrefs; today: string; returnTo: string }) {
  const rt = encodeURIComponent(returnTo);
  const q = `date=${day.date}&returnTo=${rt}`;
  const simple = (kind: EntryKind, rows: Record<string, unknown>[]): Row[] =>
    rows.map((r) => { const s = summarize(kind, r, prefs); return { id: String(r.id), title: s.title, detail: s.detail, edit: `/app/log/${kind}?id=${r.id}&returnTo=${rt}`, del: { action: deleteEntryAction, kind } }; });
  const groups: { title: string; add: string; addLabel: string; rows: Row[]; privateNote?: boolean }[] = [
    { title: "Weight", add: `/app/log/weight?${q}`, addLabel: "Add weigh-in", rows: simple("weight", day.weights) },
    {
      title: "Meals & nutrition", add: `/app/nutrition/add?date=${day.date}`, addLabel: "Add food",
      rows: day.foods.map((f) => ({ id: f.id, title: `${f.mealCategory}: ${f.name}`, detail: [f.calories != null ? `${f.calories} cal` : null, f.proteinG != null ? `${Number(f.proteinG)} g protein` : null, f.source !== "MANUAL" ? "estimate" : null].filter(Boolean).join(" · "), edit: `/app/nutrition/add?id=${f.id}`, del: { action: deleteFoodEntryAction } })),
    },
    { title: "Water", add: `/app/log/water?${q}`, addLabel: "Add water", rows: simple("water", day.water) },
    { title: "Activity", add: `/app/log/activity?${q}`, addLabel: "Add activity", rows: simple("activity", day.activities) },
    {
      title: "Workouts", add: `/app/workouts/new?date=${day.date}`, addLabel: "Add workout",
      rows: day.workouts.map((w) => ({ id: w.id, title: w.name || w.workoutType, detail: [w.durationMin ? formatMinutes(w.durationMin) : null, `${w.exercises.length} exercises`].filter(Boolean).join(" · "), edit: `/app/workouts/${w.id}`, del: { action: deleteWorkoutAction } })),
    },
    { title: "Sleep", add: `/app/log/sleep?${q}`, addLabel: "Add sleep", rows: simple("sleep", day.sleep), privateNote: true },
    { title: "Wins, victories & family moments", add: `/app/log/moment?${q}`, addLabel: "Add a win", rows: simple("moment", day.moments) },
    { title: "Milestones reached", add: `/app/log/milestone?${q}`, addLabel: "Add milestone", rows: simple("milestone", day.milestones) },
    { title: "Journal & reflections", add: `/app/log/journal?${q}`, addLabel: "Add reflection", rows: simple("journal", day.journals), privateNote: true },
    { title: "Gratitude", add: `/app/log/gratitude?${q}`, addLabel: "Add gratitude", rows: simple("gratitude", day.gratitude), privateNote: true },
    { title: "Bible reading", add: `/app/log/bible?${q}`, addLabel: "Add reading", rows: simple("bible", day.bible), privateNote: true },
    { title: "Prayer", add: `/app/log/prayer?${q}`, addLabel: "Add prayer", rows: simple("prayer", day.prayers), privateNote: true },
    { title: "Mood & energy", add: `/app/log/mood?${q}`, addLabel: "Add mood", rows: simple("mood", day.mood), privateNote: true },
    { title: "Health", add: `/app/log/health?${q}`, addLabel: "Add reading", rows: simple("health", day.health), privateNote: true },
    { title: "Measurements", add: `/app/log/measurement?${q}`, addLabel: "Add measurement", rows: simple("measurement", day.measurements), privateNote: true },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-2">
        {groups.map((g) => (
          <section key={g.title} className="border border-stone-200 bg-[#fffdf8] p-3" aria-label={g.title}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-heading font-extrabold">{g.title}{g.privateNote && <span className="ml-1 text-xs font-normal" title="Private">🔒</span>}</h3>
              <Link href={g.add} className="btn btn-ghost btn-sm">+ {g.addLabel}</Link>
            </div>
            {g.rows.length ? (
              <ul className="mt-1 divide-y divide-stone-200">
                {g.rows.map((r) => (
                  <li key={r.id} className="flex items-start gap-2 py-1.5">
                    <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{r.title}</p>{r.detail && <p className="line-clamp-2 text-xs text-stone-700">{r.detail}</p>}</div>
                    <Link href={r.edit} className="btn btn-ghost btn-sm !min-h-8 !px-2" aria-label={`Edit ${g.title.toLowerCase()}: ${r.title}`}>Edit</Link>
                    <form action={r.del.action}>
                      {r.del.kind && <input type="hidden" name="kind" value={r.del.kind} />}
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="returnTo" value={returnTo} />
                      <ConfirmButton className="btn btn-ghost btn-sm !min-h-8 !px-2 text-danger" message="Delete this entry? This can't be undone." aria-label={`Delete ${g.title.toLowerCase()}: ${r.title}`}>Delete</ConfirmButton>
                    </form>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1 text-xs text-stone-700">Nothing logged.</p>}
          </section>
        ))}
      </div>
      <section className="border border-stone-200 bg-[#fffdf8] p-3" aria-label="Progress photos">
        <h3 className="font-heading font-extrabold">Progress photos <span className="text-xs font-normal">🔒</span></h3>
        {day.photos.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-3">{day.photos.map((p) => (
            <li key={p.id} className="flex flex-col items-center gap-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={signedPrivateUrl(p.mediaId)} alt={`Private ${p.pose.toLowerCase()} progress photo`} className="h-28 w-auto border border-stone-300" />
              <form action={deletePhotoAction}><input type="hidden" name="id" value={p.id} />
                <ConfirmButton className="btn btn-ghost btn-sm !min-h-8 !px-2 text-danger" message="Delete this photo permanently? If it was published, update the published mission to remove the public copy.">Remove</ConfirmButton></form>
            </li>
          ))}</ul>
        )}
        <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold">Add photos to this day</summary><div className="mt-2"><PhotoUpload today={today} date={day.date} unit={prefs.weightUnit === "LB" ? "lb" : "kg"} /></div></details>
      </section>
    </div>
  );
}
