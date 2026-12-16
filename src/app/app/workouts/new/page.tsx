import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { isLocalDate } from "@/shared/dates";
import { WorkoutEditor } from "@/components/app/WorkoutEditor";

export const metadata = { title: "Log workout" };

export default async function NewWorkout({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const sp = await searchParams;
  const date = sp.date && isLocalDate(sp.date) && sp.date <= ctx.today ? sp.date : undefined;
  const templates = await db.workoutTemplate.findMany({ where: { userId: u.id } });
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/app/workouts" className="text-sm font-semibold text-mission underline">← Workouts</Link>
      <h1 className="font-display mt-2 text-4xl">Log workout</h1>
      <div className="panel mt-4 p-4">
        <WorkoutEditor today={ctx.today} date={date} weightUnit={ctx.prefs.weightUnit === "LB" ? "lb" : "kg"} distUnit={ctx.prefs.weightUnit === "LB" ? "mi" : "km"} templates={templates.map((t) => ({ id: t.id, name: t.name, workoutType: t.workoutType, exercises: ((t.structure as { name: string; notes?: string; sets: Record<string, unknown>[] }[]) ?? []).map((e) => ({ name: e.name, notes: e.notes ?? "", sets: e.sets.map((s) => ({ reps: String(s.reps ?? ""), weight: String(s.weight ?? ""), distance: String(s.distance ?? ""), durationSec: String(s.durationSec ?? ""), restSec: String(s.restSec ?? "") })) })) }))} />
      </div>
    </div>
  );
}
