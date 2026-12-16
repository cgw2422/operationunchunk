"use client";
// Full Edit Operation form. Every field persists through saveOperationAction; changes to dates,
// weights and goals are recorded in the operation's goal history.
import { useActionState } from "react";
import { saveOperationAction, type FormState } from "@/app/app/actions";
import { SubmitButton } from "@/components/ui/client";

type Units = { weight: string; volume: string };

function Field({ name, label, d, e, unit, hint, textarea, ...p }: { name: string; label: string; d: Record<string, string>; e: Record<string, string>; unit?: string; hint?: string; textarea?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = `op-${name}`;
  const desc = e[name] ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      <div className="flex items-center gap-2">
        {textarea
          ? <textarea id={id} name={name} defaultValue={d[name] ?? ""} rows={3} className="input" aria-invalid={!!e[name]} aria-describedby={desc} />
          : <input id={id} name={name} defaultValue={d[name] ?? ""} className="input" aria-invalid={!!e[name]} aria-describedby={desc} {...p} />}
        {unit && <span className="w-12 shrink-0 text-sm font-bold text-stone-700">{unit}</span>}
      </div>
      {hint && !e[name] && <p id={`${id}-hint`} className="hint">{hint}</p>}
      {e[name] && <p id={`${id}-err`} className="error-text">{e[name]}</p>}
    </div>
  );
}

export function OperationEditForm({ d, id, units, today }: { d: Record<string, string>; id: string; units: Units; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveOperationAction, {});
  const e = state.errors ?? {};
  const P = { d, e };
  return (
    <form action={action} className="grid gap-6" noValidate>
      <input type="hidden" name="id" value={id} />
      <fieldset className="grid gap-4">
        <legend className="eyebrow mb-2 text-mission">About this operation</legend>
        <Field {...P} name="name" label="Operation name" required maxLength={80} />
        <Field {...P} name="description" label="Description" textarea hint="A short description for yourself. Private." />
        <Field {...P} name="motivation" label="Personal motivation & purpose" textarea hint="Why you're doing this. Private unless you write it into a mission log yourself." />
      </fieldset>
      <fieldset className="grid gap-4 border-t border-stone-200 pt-4 sm:grid-cols-2">
        <legend className="eyebrow mb-2 text-mission">Dates & weight goals</legend>
        <Field {...P} name="startDate" label="Start date" type="date" required max={today} hint="Day 1. Changing it renumbers your daily missions." />
        <Field {...P} name="targetDate" label="Target date (optional)" type="date" />
        <Field {...P} name="startWeight" label="Starting weight" type="number" step="0.1" inputMode="decimal" required unit={units.weight} hint="Your weigh-in history is never changed." />
        <Field {...P} name="goalWeight" label="Current goal weight (optional)" type="number" step="0.1" inputMode="decimal" unit={units.weight} />
        <div className="sm:col-span-2"><Field {...P} name="changeNote" label="Note for your goal history (optional)" maxLength={500} placeholder="e.g. Extending my goal after a great first month" /></div>
      </fieldset>
      <fieldset className="grid gap-4 border-t border-stone-200 pt-4 sm:grid-cols-3">
        <legend className="eyebrow mb-2 text-mission">Nutrition goals (daily)</legend>
        <Field {...P} name="goalCalories" label="Calories" type="number" inputMode="numeric" unit="kcal" />
        <Field {...P} name="goalProteinG" label="Protein" type="number" inputMode="numeric" unit="g" />
        <Field {...P} name="goalCarbsG" label="Carbs" type="number" inputMode="numeric" unit="g" />
        <Field {...P} name="goalFatG" label="Fat" type="number" inputMode="numeric" unit="g" />
        <Field {...P} name="goalFiberG" label="Fiber" type="number" inputMode="numeric" unit="g" />
        <Field {...P} name="goalWater" label="Water" type="number" inputMode="numeric" unit={units.volume} />
      </fieldset>
      <fieldset className="grid gap-4 border-t border-stone-200 pt-4 sm:grid-cols-3">
        <legend className="eyebrow mb-2 text-mission">Activity & rest goals</legend>
        <Field {...P} name="goalSteps" label="Steps per day" type="number" inputMode="numeric" />
        <Field {...P} name="goalActiveMinutes" label="Active minutes per day" type="number" inputMode="numeric" unit="min" />
        <Field {...P} name="goalExerciseMinutes" label="Exercise per day" type="number" inputMode="numeric" unit="min" />
        <Field {...P} name="goalWorkoutsPerWeek" label="Workouts per week" type="number" inputMode="numeric" />
        <Field {...P} name="goalSleepHours" label="Sleep" type="number" step="0.5" inputMode="decimal" unit="hours" />
      </fieldset>
      <fieldset className="grid gap-4 border-t border-stone-200 pt-4 sm:grid-cols-2">
        <legend className="eyebrow mb-2 text-mission">Faith & family goals</legend>
        <Field {...P} name="faithGoals" label="Faith goals" textarea hint="One per line, e.g. Read a chapter a day. Private." />
        <Field {...P} name="familyGoals" label="Family goals" textarea hint="One per line, e.g. Saturday hikes with Eli. Private." />
      </fieldset>
      <p className="text-xs text-stone-700">Goals are yours; the app never suggests calorie targets or timelines. Talk with your doctor before starting a new diet or exercise plan.</p>
      {e._ && <p role="alert" className="error-text">{e._}</p>}
      {state.ok && <p role="status" className="font-semibold text-mission">{state.message}</p>}
      {Object.keys(e).length > 0 && !e._ && <p role="alert" className="error-text">Please fix the highlighted field.</p>}
      <div className="flex flex-wrap gap-2"><SubmitButton className="btn btn-primary">Save operation</SubmitButton></div>
    </form>
  );
}
