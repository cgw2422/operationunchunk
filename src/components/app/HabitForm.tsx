"use client";
import { useActionState, useState } from "react";
import { saveHabitAction, type FormState } from "@/app/app/actions";
import { SubmitButton } from "@/components/ui/client";

export function HabitForm({ habit, days }: { habit?: { id: string; name: string; category: string; frequency: string; daysOfWeek: number[]; timesPerWeek: number | null; reminderTime: string | null }; days: string[] }) {
  const [state, action] = useActionState<FormState, FormData>(saveHabitAction, {});
  const [freq, setFreq] = useState(habit?.frequency ?? "DAILY");
  const e = state.errors ?? {};
  return (
    <form action={action} className="grid gap-3">
      {habit && <input type="hidden" name="id" value={habit.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="field sm:col-span-2"><label className="label" htmlFor="h-name">Habit</label><input id="h-name" name="name" defaultValue={habit?.name} required className="input" placeholder="e.g. Walk after dinner" />{e.name && <p className="error-text">{e.name}</p>}</div>
        <div className="field"><label className="label" htmlFor="h-cat">Category</label><select id="h-cat" name="category" defaultValue={habit?.category ?? "health"} className="input">{["health", "faith", "family", "growth", "general"].map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</select></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="field"><label className="label" htmlFor="h-freq">Schedule</label><select id="h-freq" name="frequency" value={freq} onChange={(ev) => setFreq(ev.target.value)} className="input"><option value="DAILY">Every day</option><option value="WEEKLY">Weekly goal</option><option value="CUSTOM">Specific days</option></select></div>
        {freq === "WEEKLY" && <div className="field"><label className="label" htmlFor="h-tpw">Times per week</label><input id="h-tpw" name="timesPerWeek" type="number" min="1" max="7" defaultValue={habit?.timesPerWeek ?? 3} className="input" /></div>}
        <div className="field"><label className="label" htmlFor="h-rem">Reminder time (optional)</label><input id="h-rem" name="reminderTime" type="time" defaultValue={habit?.reminderTime ?? ""} className="input" /><p className="hint">Shown in the app; push reminders are not enabled.</p></div>
      </div>
      {freq === "CUSTOM" && (
        <fieldset><legend className="label">Days</legend><div className="mt-1 flex flex-wrap gap-1.5">{days.map((d, i) => <label key={d} className="flex items-center gap-1 rounded-[3px] border border-stone px-2 py-1.5 text-sm"><input type="checkbox" name="daysOfWeek" value={i} defaultChecked={habit?.daysOfWeek.includes(i)} className="accent-[#556B2F]" />{d}</label>)}</div>{e.daysOfWeek && <p className="error-text">{e.daysOfWeek}</p>}</fieldset>
      )}
      {e._ && <p className="error-text">{e._}</p>}
      <SubmitButton className="btn btn-primary justify-self-start">{habit ? "Save habit" : "Add habit"}</SubmitButton>
    </form>
  );
}
