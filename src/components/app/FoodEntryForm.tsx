"use client";
import { useActionState, useMemo, useState } from "react";
import { saveFoodEntryAction, type FormState } from "@/app/app/actions";
import { SubmitButton } from "@/components/ui/client";

export interface SavedFood { id: string; name: string; brand: string | null; servingSize: number; servingUnit: string; calories: number; proteinG: number; carbsG: number; fatG: number; isEstimate: boolean }

export function FoodEntryForm({ meals, foods, date, today, defaults = {}, id, returnTo }: { meals: string[]; foods: SavedFood[]; date: string; today: string; defaults?: Record<string, string>; id?: string; returnTo?: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveFoodEntryAction, {});
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<SavedFood | null>(null);
  const [qty, setQty] = useState(defaults.quantity || "1");
  const [more, setMore] = useState(!!(defaults.fiberG || defaults.sugarG || defaults.sodiumMg));
  const matches = useMemo(() => (q.length < 1 ? [] : foods.filter((f) => f.name.toLowerCase().includes(q.toLowerCase())).slice(0, 8)), [q, foods]);
  const e = state.errors ?? {};
  const n = Number(qty) || 1;
  const val = (k: keyof SavedFood) => (picked ? String(Math.round(Number(picked[k]) * n * 10) / 10) : defaults[k as string] ?? "");
  return (
    <form action={action} className="grid gap-4" key={picked?.id ?? "manual"}>
      {id && <input type="hidden" name="id" value={id} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      {picked && <input type="hidden" name="foodId" value={picked.id} />}
      {!id && foods.length > 0 && (
        <div className="field relative">
          <label className="label" htmlFor="food-search">Search my saved foods</label>
          <input id="food-search" className="input" value={q} onChange={(ev) => { setQ(ev.target.value); setPicked(null); }} placeholder="Start typing…" autoComplete="off" role="combobox" aria-expanded={matches.length > 0} aria-controls="food-results" />
          {matches.length > 0 && !picked && (
            <ul id="food-results" role="listbox" className="absolute top-full z-10 mt-1 w-full border-2 border-charcoal bg-[#fffdf8] shadow-lg">
              {matches.map((f) => (
                <li key={f.id} role="option" aria-selected={false}>
                  <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-bone-200" onClick={() => { setPicked(f); setQ(f.name); }}>
                    <span className="font-semibold">{f.name}</span> <span className="text-stone-700">· {f.servingSize} {f.servingUnit} · {f.calories} cal</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="field">
          <label className="label" htmlFor="fe-meal">Meal</label>
          <select id="fe-meal" name="mealCategory" defaultValue={defaults.mealCategory ?? guessMeal(meals)} className="input">{meals.map((m) => <option key={m}>{m}</option>)}</select>
        </div>
        <div className="field"><label className="label" htmlFor="fe-date">Date</label><input id="fe-date" type="date" name="date" defaultValue={defaults.date ?? date} max={today} className="input" /></div>
        <div className="field"><label className="label" htmlFor="fe-time">Time</label><input id="fe-time" type="time" name="time" defaultValue={defaults.time ?? ""} className="input" /></div>
      </div>
      <div className="field">
        <label className="label" htmlFor="fe-name">Food</label>
        <input id="fe-name" name="name" required defaultValue={picked?.name ?? defaults.name ?? q} className="input" aria-invalid={!!e.name} placeholder="e.g. Grilled chicken salad" />
        {e.name && <p className="error-text">{e.name}</p>}
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="field"><label className="label" htmlFor="fe-qty">Servings</label><input id="fe-qty" name="quantity" type="number" step="0.25" min="0.25" inputMode="decimal" value={qty} onChange={(ev) => setQty(ev.target.value)} className="input" /></div>
        <div className="field"><label className="label" htmlFor="fe-ss">Serving size</label><input id="fe-ss" name="servingSize" type="number" step="0.1" inputMode="decimal" defaultValue={picked ? String(picked.servingSize) : defaults.servingSize ?? ""} className="input" /></div>
        <div className="field"><label className="label" htmlFor="fe-su">Unit</label><input id="fe-su" name="servingUnit" defaultValue={picked?.servingUnit ?? defaults.servingUnit ?? ""} placeholder="cup, oz, g" className="input" /></div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["calories", "proteinG", "carbsG", "fatG"] as const).map((k) => (
          <div key={k} className="field">
            <label className="label" htmlFor={`fe-${k}`}>{{ calories: "Calories", proteinG: "Protein (g)", carbsG: "Carbs (g)", fatG: "Fat (g)" }[k]}</label>
            <input id={`fe-${k}`} name={k} type="number" step={k === "calories" ? 1 : 0.1} min="0" inputMode="decimal" defaultValue={val(k)} className="input" aria-invalid={!!e[k]} />
            {e[k] && <p className="error-text">{e[k]}</p>}
          </div>
        ))}
      </div>
      {picked && <p className="hint">Totals are for {n} serving{n === 1 ? "" : "s"}. Edit any number to override.</p>}
      <button type="button" className="justify-self-start text-sm font-semibold text-mission underline" onClick={() => setMore((m) => !m)} aria-expanded={more}>{more ? "Hide" : "Show"} fiber, sugar &amp; sodium</button>
      {more && (
        <div className="grid grid-cols-3 gap-3">
          <div className="field"><label className="label" htmlFor="fe-fiber">Fiber (g)</label><input id="fe-fiber" name="fiberG" type="number" step="0.1" min="0" defaultValue={defaults.fiberG ?? ""} className="input" /></div>
          <div className="field"><label className="label" htmlFor="fe-sugar">Sugar (g)</label><input id="fe-sugar" name="sugarG" type="number" step="0.1" min="0" defaultValue={defaults.sugarG ?? ""} className="input" /></div>
          <div className="field"><label className="label" htmlFor="fe-sodium">Sodium (mg)</label><input id="fe-sodium" name="sodiumMg" type="number" min="0" defaultValue={defaults.sodiumMg ?? ""} className="input" /></div>
        </div>
      )}
      <div className="field"><label className="label" htmlFor="fe-photo">Meal photo (optional, private)</label><input id="fe-photo" name="photo" type="file" accept="image/*" capture="environment" className="input" /><p className="hint">Location data is stripped from photos automatically.</p></div>
      <div className="field"><label className="label" htmlFor="fe-notes">Notes</label><textarea id="fe-notes" name="notes" defaultValue={defaults.notes ?? ""} rows={2} className="input" /></div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="isEstimate" defaultChecked={picked?.isEstimate || defaults.isEstimate === "on"} className="h-5 w-5 accent-[#556B2F]" /> These numbers are an estimate</label>
        {!id && !picked && <label className="flex items-center gap-2"><input type="checkbox" name="saveToLibrary" className="h-5 w-5 accent-[#556B2F]" /> Save to my foods</label>}
      </div>
      {e._ && <p role="alert" className="error-text">{e._}</p>}
      {state.ok && <p role="status" className="font-semibold text-mission">{state.message}</p>}
      <div className="flex flex-wrap gap-2">
        <SubmitButton className="btn btn-primary">{id ? "Save changes" : "Log food"}</SubmitButton>
        {!id && <button type="submit" name="another" value="1" className="btn btn-outline">Log &amp; add another</button>}
      </div>
    </form>
  );
}

function guessMeal(meals: string[]) {
  const h = new Date().getHours();
  const want = h < 10 ? "Breakfast" : h < 15 ? "Lunch" : h < 21 ? "Dinner" : "Snacks";
  return meals.includes(want) ? want : meals[0];
}
