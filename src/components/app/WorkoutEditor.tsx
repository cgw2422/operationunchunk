"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveWorkoutAction } from "@/app/app/actions";

type SetV = { reps: string; weight: string; distance: string; durationSec: string; restSec: string };
type Ex = { name: string; notes: string; sets: SetV[] };
const blankSet = (): SetV => ({ reps: "", weight: "", distance: "", durationSec: "", restSec: "" });
export const WORKOUT_TYPES = ["Strength", "Walking", "Cardio", "Hiking", "Cycling", "Mobility / stretching", "Sports", "Other"];

export function WorkoutEditor({ id, initial, templates, today, weightUnit, distUnit, date }: { date?: string; id?: string; initial?: { date: string; time: string; name: string; workoutType: string; durationMin: string; notes: string; exercises: Ex[] }; templates: { id: string; name: string; workoutType: string; exercises: Ex[] }[]; today: string; weightUnit: string; distUnit: string }) {
  const r = useRouter();
  const [v, setV] = useState(initial ?? { date: date ?? today, time: "", name: "", workoutType: "Strength", durationMin: "", notes: "", exercises: [] as Ex[] });
  const [saveTpl, setSaveTpl] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const upEx = (i: number, f: (e: Ex) => Ex) => setV((o) => ({ ...o, exercises: o.exercises.map((e, j) => (j === i ? f(e) : e)) }));
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const res = await saveWorkoutAction({ ...v, saveAsTemplate: saveTpl, exercises: v.exercises.map((x) => ({ ...x, sets: x.sets })) }, id);
        setBusy(false);
        if (res.errors) setErr(Object.values(res.errors)[0]);
        else r.push("/app/workouts");
      }}
    >
      {!id && templates.length > 0 && (
        <div className="field">
          <label className="label" htmlFor="wt-tpl">Start from a template</label>
          <select id="wt-tpl" className="input" defaultValue="" onChange={(e) => { const t = templates.find((x) => x.id === e.target.value); if (t) setV((o) => ({ ...o, name: t.name, workoutType: t.workoutType, exercises: structuredClone(t.exercises) })); }}>
            <option value="">—</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field"><label className="label" htmlFor="w-name">Workout name</label><input id="w-name" className="input" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Upper body A" /></div>
        <div className="field"><label className="label" htmlFor="w-type">Type</label><select id="w-type" className="input" value={v.workoutType} onChange={(e) => setV({ ...v, workoutType: e.target.value })}>{WORKOUT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="field"><label className="label" htmlFor="w-date">Date</label><input id="w-date" type="date" max={today} className="input" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></div>
        <div className="field"><label className="label" htmlFor="w-time">Time</label><input id="w-time" type="time" className="input" value={v.time} onChange={(e) => setV({ ...v, time: e.target.value })} /></div>
        <div className="field"><label className="label" htmlFor="w-dur">Minutes</label><input id="w-dur" type="number" min="0" className="input" value={v.durationMin} onChange={(e) => setV({ ...v, durationMin: e.target.value })} /></div>
      </div>
      <div className="space-y-3">
        {v.exercises.map((ex, i) => (
          <fieldset key={i} className="border-2 border-stone-200 p-3">
            <legend className="sr-only">Exercise {i + 1}</legend>
            <div className="flex gap-2">
              <label className="sr-only" htmlFor={`ex-${i}`}>Exercise name</label>
              <input id={`ex-${i}`} className="input" placeholder="Exercise (e.g. Goblet squat)" value={ex.name} onChange={(e) => upEx(i, (x) => ({ ...x, name: e.target.value }))} required />
              <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove ${ex.name || "exercise"}`} onClick={() => setV({ ...v, exercises: v.exercises.filter((_, j) => j !== i) })}>✕</button>
            </div>
            <table className="mt-2 w-full text-sm">
              <thead><tr className="text-left text-xs uppercase text-stone-700"><th className="w-8">Set</th><th>Reps</th><th>{weightUnit}</th><th>{distUnit}</th><th>Secs</th><th>Rest</th><th /></tr></thead>
              <tbody>
                {ex.sets.map((s, k) => (
                  <tr key={k}>
                    <td className="font-bold">{k + 1}</td>
                    {(["reps", "weight", "distance", "durationSec", "restSec"] as const).map((f) => (
                      <td key={f} className="pr-1 py-0.5"><input aria-label={`Set ${k + 1} ${f}`} type="number" min="0" step={f === "weight" || f === "distance" ? "0.1" : "1"} inputMode="decimal" className="input !min-h-9 !px-1.5 !py-1" value={s[f]} onChange={(e) => upEx(i, (x) => ({ ...x, sets: x.sets.map((y, m) => (m === k ? { ...y, [f]: e.target.value } : y)) }))} /></td>
                    ))}
                    <td><button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove set ${k + 1}`} onClick={() => upEx(i, (x) => ({ ...x, sets: x.sets.filter((_, m) => m !== k) }))}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" className="btn btn-outline btn-sm mt-2" onClick={() => upEx(i, (x) => ({ ...x, sets: [...x.sets, x.sets.length ? { ...x.sets[x.sets.length - 1] } : blankSet()] }))}>+ Set</button>
          </fieldset>
        ))}
        <button type="button" className="btn btn-outline" onClick={() => setV({ ...v, exercises: [...v.exercises, { name: "", notes: "", sets: [blankSet()] }] })}>+ Add exercise</button>
      </div>
      <div className="field"><label className="label" htmlFor="w-notes">Notes</label><textarea id="w-notes" className="input" rows={3} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={saveTpl} onChange={(e) => setSaveTpl(e.target.checked)} className="h-5 w-5 accent-[#556B2F]" /> Save as a reusable template</label>
      {err && <p role="alert" className="error-text">{err}</p>}
      <button className="btn btn-primary justify-self-start" disabled={busy}>{busy ? "Saving…" : "Save workout"}</button>
    </form>
  );
}
