import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { WorkoutEditor } from "@/components/app/WorkoutEditor";
import { workoutToEditor } from "@/lib/tracking/workout-view";
import { deleteWorkoutAction } from "../../actions";
import { ConfirmButton } from "@/components/ui/client";

export default async function EditWorkout({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const w = await db.workout.findFirst({ where: { id, userId: u.id }, include: { exercises: { orderBy: { sortOrder: "asc" }, include: { sets: { orderBy: { setNumber: "asc" } } } } } });
  if (!w) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/app/workouts" className="text-sm font-semibold text-mission underline">← Workouts</Link>
      <h1 className="font-display mt-2 text-4xl">Edit workout</h1>
      <div className="panel mt-4 p-4"><WorkoutEditor id={w.id} initial={workoutToEditor(w, ctx.prefs)} templates={[]} today={ctx.today} weightUnit={ctx.prefs.weightUnit === "LB" ? "lb" : "kg"} distUnit={ctx.prefs.weightUnit === "LB" ? "mi" : "km"} /></div>
      <form action={deleteWorkoutAction} className="mt-4"><input type="hidden" name="id" value={w.id} /><ConfirmButton className="btn btn-outline btn-sm text-danger" message="Delete this workout?">Delete workout</ConfirmButton></form>
    </div>
  );
}
