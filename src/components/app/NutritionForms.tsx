"use client";
import { useActionState, useState } from "react";
import { copyMealsAction, saveTemplateAction, type FormState } from "@/app/app/actions";
import { SubmitButton } from "@/components/ui/client";

export function CopyMealsForm({ to, defaultFrom, meals }: { to: string; defaultFrom: string; meals: string[] }) {
  const [state, action] = useActionState<FormState, FormData>(copyMealsAction, {});
  return (
    <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="to" value={to} />
      <div className="field"><label className="label" htmlFor="cm-from">From</label><input id="cm-from" type="date" name="from" defaultValue={defaultFrom} className="input" /></div>
      <div className="field"><label className="label" htmlFor="cm-meal">Meal</label><select id="cm-meal" name="mealCategory" className="input"><option value="">All meals</option>{meals.map((m) => <option key={m}>{m}</option>)}</select></div>
      <SubmitButton className="btn btn-outline">Copy to this day</SubmitButton>
      <p role="status" className={state.errors ? "error-text w-full" : "w-full text-sm font-semibold text-mission"}>{state.errors ? Object.values(state.errors)[0] : state.message}</p>
    </form>
  );
}

export function SaveTemplateForm({ date, mealCategory }: { date: string; mealCategory: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(saveTemplateAction, {});
  if (!open) return <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>Save as template</button>;
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="date" value={date} /><input type="hidden" name="mealCategory" value={mealCategory} />
      <label className="sr-only" htmlFor={`tpl-${mealCategory}`}>Template name</label>
      <input id={`tpl-${mealCategory}`} name="name" placeholder="Template name" className="input !min-h-9 !py-1" autoFocus />
      <SubmitButton className="btn btn-sm btn-green">Save</SubmitButton>
      <span role="status" className="text-xs">{state.errors ? Object.values(state.errors)[0] : state.message}</span>
    </form>
  );
}
