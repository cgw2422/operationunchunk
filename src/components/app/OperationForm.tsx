"use client";
import { useActionState } from "react";
import { saveOperationAction, type FormState } from "@/app/app/actions";
import { SubmitButton } from "@/components/ui/client";

export function OperationForm({ d, id, units, today }: { d: Record<string, string>; id?: string; units: { weight: string; volume: string }; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveOperationAction, {});
  const e = state.errors ?? {};
  const F = ({ name, label, unit, hint, ...p }: { name: string; label: string; unit?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className="field">
      <label className="label" htmlFor={`op-${name}`}>{label}</label>
      <div className="flex items-center gap-2">
        <input id={`op-${name}`} name={name} defaultValue={d[name] ?? ""} className="input" aria-invalid={!!e[name]} {...p} />
        {unit && <span className="w-12 text-sm font-bold text-stone-700">{unit}</span>}
      </div>
      {hint && !e[name] && <p className="hint">{hint}</p>}
      {e[name] && <p className="error-text">{e[name]}</p>}
    </div>
  );
  return (
    <form action={action} className="grid gap-4">
      {id && <input type="hidden" name="id" value={id} />}
      <F name="name" label="Operation name" required placeholder="Operation Unchunk" />
      <div className="grid gap-4 sm:grid-cols-2">
        <F name="startDate" label="Start date" type="date" required max={today} hint="Day 1 of the operation." />
        <F name="startWeight" label="Starting weight" type="number" step="0.1" inputMode="decimal" required unit={units.weight} />
        <F name="goalWeight" label="Goal weight (optional)" type="number" step="0.1" inputMode="decimal" unit={units.weight} hint="Your call. We never suggest goals or timelines." />
      </div>
      <fieldset className="grid gap-4 border-t border-stone-200 pt-4 sm:grid-cols-2">
        <legend className="eyebrow mb-2 text-mission">Optional daily goals</legend>
        <F name="goalCalories" label="Calories" type="number" inputMode="numeric" unit="kcal" />
        <F name="goalProteinG" label="Protein" type="number" inputMode="numeric" unit="g" />
        <F name="goalWater" label="Water" type="number" inputMode="numeric" unit={units.volume} />
        <F name="goalSteps" label="Steps" type="number" inputMode="numeric" />
        <F name="goalSleepHours" label="Sleep" type="number" step="0.5" inputMode="decimal" unit="hours" />
        <F name="goalActiveMinutes" label="Active minutes" type="number" inputMode="numeric" unit="min" />
      </fieldset>
      <p className="text-xs text-stone-700">Talk with your doctor before starting a new diet or exercise plan. Goals here are yours — the app doesn&apos;t recommend calorie targets or timelines.</p>
      {e._ && <p role="alert" className="error-text">{e._}</p>}
      <SubmitButton className="btn btn-primary">{id ? "Save operation" : "Start operation"}</SubmitButton>
    </form>
  );
}
