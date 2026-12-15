import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { habitHistory } from "@/lib/tracking/habits";
import { db } from "@/lib/db";
import { HabitCheck } from "@/components/app/HabitCheck";
import { HabitForm } from "@/components/app/HabitForm";
import { archiveHabitAction, addDefaultHabitsAction } from "../actions";
import { habitDueOn } from "@/shared/calculations";
import { formatShortDate } from "@/shared/dates";
import { EmptyState } from "@/components/ui";

export const metadata = { title: "Habits" };
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function HabitsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const hist = await habitHistory(u.id, ctx.today, 28);
  const archived = await db.habit.findMany({ where: { userId: u.id, archivedAt: { not: null } } });
  const { edit } = await searchParams;
  const editing = edit ? hist.find((h) => h.habit.id === edit)?.habit : null;
  return (
    <div className="space-y-5">
      <h1 className="font-display text-5xl">Habits</h1>
      <p className="text-sm text-stone-700">Check things off as you go. Missed days aren&apos;t failures — tomorrow is a new day.</p>
      {hist.length ? (
        <>
          <section className="panel p-4">
            <h2 className="font-heading text-lg font-extrabold">Today</h2>
            <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">{hist.filter((h) => habitDueOn(h.habit, ctx.today)).map((h) => <li key={h.habit.id}><HabitCheck id={h.habit.id} name={h.habit.name} done={h.grid.at(-1)!.done} date={ctx.today} /></li>)}</ul>
          </section>
          <section className="panel overflow-x-auto p-4">
            <h2 className="font-heading text-lg font-extrabold">Last 4 weeks</h2>
            <table className="mt-2 text-xs">
              <tbody>
                {hist.map((h) => (
                  <tr key={h.habit.id}>
                    <th scope="row" className="whitespace-nowrap pr-3 text-left font-semibold">{h.habit.name}</th>
                    {h.grid.map((g) => <td key={g.date} className="p-[1px]"><span title={`${formatShortDate(g.date)}: ${g.done ? "done" : g.due ? "not checked" : "not scheduled"}`} className={`block h-4 w-4 rounded-[2px] ${g.done ? "bg-mission" : g.due ? "bg-stone-200" : "bg-transparent border border-stone-200"}`} /></td>)}
                    <td className="whitespace-nowrap pl-2 text-stone-700">{h.completed} done</td>
                    <td className="pl-2"><a href={`?edit=${h.habit.id}`} className="font-semibold text-mission underline">Edit</a></td>
                    <td className="pl-2"><form action={archiveHabitAction}><input type="hidden" name="id" value={h.habit.id} /><button className="font-semibold text-stone-700 underline">Archive</button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-stone-700"><span className="mr-1 inline-block h-3 w-3 bg-mission align-middle" />done <span className="ml-3 mr-1 inline-block h-3 w-3 bg-stone-200 align-middle" />scheduled</p>
          </section>
        </>
      ) : (
        <EmptyState title="No habits yet" action={<form action={addDefaultHabitsAction}><button className="btn btn-green">Add suggested habits</button></form>}>
          Suggested: morning weigh-in, log meals, drink water, intentional movement, daily prayer, Bible reading, gratitude, family time, daily reflection. Edit or archive any of them.
        </EmptyState>
      )}
      <section className="panel p-4">
        <h2 className="font-heading text-lg font-extrabold">{editing ? `Edit “${editing.name}”` : "New habit"}</h2>
        <div className="mt-3"><HabitForm key={editing?.id ?? "new"} habit={editing ? { id: editing.id, name: editing.name, category: editing.category, frequency: editing.frequency, daysOfWeek: editing.daysOfWeek, timesPerWeek: editing.timesPerWeek, reminderTime: editing.reminderTime } : undefined} days={DOW} /></div>
      </section>
      {archived.length > 0 && (
        <section><h2 className="font-heading font-extrabold">Archived</h2><ul className="mt-1 text-sm">{archived.map((h) => <li key={h.id} className="flex items-center gap-2">{h.name}<form action={archiveHabitAction}><input type="hidden" name="id" value={h.id} /><input type="hidden" name="restore" value="1" /><button className="text-mission underline">Restore</button></form></li>)}</ul></section>
      )}
    </div>
  );
}
