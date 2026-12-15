import { fromGrams, round } from "@/shared/units";
import { fromDbDate, localTimeOf } from "@/shared/dates";
import type { TrackerPrefs } from "./context";

type W = { localDate: Date; occurredAt: Date; name: string; workoutType: string; durationMin: number | null; notes: string | null; exercises: { name: string; notes: string | null; sets: { reps: number | null; weightGrams: number | null; distanceM: number | null; durationSec: number | null; restSec: number | null }[] }[] };

export function workoutToEditor(w: W, p: TrackerPrefs) {
  const s = (x: number | null | undefined) => (x == null ? "" : String(x));
  return {
    date: fromDbDate(w.localDate), time: localTimeOf(w.occurredAt, p.timezone), name: w.name, workoutType: w.workoutType, durationMin: s(w.durationMin), notes: w.notes ?? "",
    exercises: w.exercises.map((e) => ({ name: e.name, notes: e.notes ?? "", sets: e.sets.map((x) => ({ reps: s(x.reps), weight: x.weightGrams == null ? "" : String(round(fromGrams(x.weightGrams, p.weightUnit), 1)), distance: x.distanceM == null ? "" : String(round(p.weightUnit === "LB" ? x.distanceM / 1609.344 : x.distanceM / 1000, 2)), durationSec: s(x.durationSec), restSec: s(x.restSec) })) })),
  };
}
