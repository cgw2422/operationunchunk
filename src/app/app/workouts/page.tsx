import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { workoutHistory, allSetsForPRs } from "@/lib/tracking/workouts";
import { personalRecords } from "@/shared/calculations";
import { formatWeight, formatMinutes } from "@/shared/units";
import { formatShortDate, fromDbDate } from "@/shared/dates";
import { db } from "@/lib/db";
import { EmptyState } from "@/components/ui";
import { ConfirmButton } from "@/components/ui/client";
import { deleteWorkoutTemplateAction } from "../actions";

export const metadata = { title: "Workouts" };

export default async function WorkoutsPage() {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const [list, sets, templates] = await Promise.all([workoutHistory(u.id, 60), allSetsForPRs(u.id), db.workoutTemplate.findMany({ where: { userId: u.id }, orderBy: { name: "asc" } })]);
  const prs = [...personalRecords(sets).entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="font-display text-5xl">Workouts</h1><Link href="/app/workouts/new" className="btn btn-primary">+ Log workout</Link></div>
      {list.length ? (
        <ul className="space-y-2">
          {list.map((w) => (
            <li key={w.id} className="panel p-3">
              <Link href={`/app/workouts/${w.id}`} className="font-heading font-extrabold hover:text-mission">{w.name}</Link>
              <p className="text-xs text-stone-700">{formatShortDate(fromDbDate(w.localDate))} · {w.workoutType}{w.durationMin ? ` · ${formatMinutes(w.durationMin)}` : ""}</p>
              {w.exercises.length > 0 && <p className="mt-1 text-sm">{w.exercises.map((e) => `${e.name} (${e.sets.length}×)`).join(" · ")}</p>}
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No workouts yet" action={<Link href="/app/workouts/new" className="btn btn-green">Log your first workout</Link>}>A walk around the block counts. So does chasing the kids.</EmptyState>}
      {prs.length > 0 && (
        <section className="panel p-4">
          <h2 className="font-heading text-lg font-extrabold">Personal records</h2>
          <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">{prs.map(([name, r]) => <li key={name} className="flex justify-between border-b border-stone-200 py-1"><span className="capitalize">{name}</span><span className="font-semibold">{formatWeight(r.weightGrams, ctx.prefs.weightUnit)}{r.reps ? ` × ${r.reps}` : ""} <span className="text-xs font-normal text-stone-700">{r.date}</span></span></li>)}</ul>
        </section>
      )}
      {templates.length > 0 && (
        <section className="panel p-4">
          <h2 className="font-heading text-lg font-extrabold">Templates</h2>
          <ul className="mt-2 divide-y divide-stone-200">{templates.map((t) => <li key={t.id} className="flex items-center justify-between py-1.5"><span>{t.name} <span className="text-xs text-stone-700">· {t.workoutType}</span></span><form action={deleteWorkoutTemplateAction}><input type="hidden" name="id" value={t.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete template?">Delete</ConfirmButton></form></li>)}</ul>
        </section>
      )}
    </div>
  );
}
