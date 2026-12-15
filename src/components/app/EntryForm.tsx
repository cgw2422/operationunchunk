"use client";
import { useActionState, useState } from "react";
import type { EntryField, EntryTypeDef } from "@/shared/tracking";
import { saveEntryAction, type FormState } from "@/app/app/actions";
import { SubmitButton } from "@/components/ui/client";

export interface UnitLabels {
  weight: string;
  length: string;
  volume: string;
  distance: string;
}

export function EntryForm({ def, defaults, id, returnTo, units, today }: { def: EntryTypeDef; defaults: Record<string, string>; id?: string; returnTo: string; units: UnitLabels; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveEntryAction, {});
  const [vals, setVals] = useState<Record<string, string>>(defaults);
  const set = (k: string, v: string) => setVals((o) => ({ ...o, [k]: v }));
  const err = state.errors ?? {};
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="kind" value={def.kind} />
      {id && <input type="hidden" name="id" value={id} />}
      <input type="hidden" name="returnTo" value={returnTo} />
      <div className="grid grid-cols-2 gap-3">
        <div className="field">
          <label className="label" htmlFor="f-date">Date</label>
          <input id="f-date" name="date" type="date" max={today} defaultValue={vals.date || today} className="input" aria-invalid={!!err.date} />
          {err.date && <p className="error-text">{err.date}</p>}
        </div>
        {def.dated === "datetime" && (
          <div className="field">
            <label className="label" htmlFor="f-time">Time</label>
            <input id="f-time" name="time" type="time" defaultValue={vals.time} className="input" />
            <p className="hint">Blank = now</p>
          </div>
        )}
      </div>
      {def.fields.map((f) => (f.showIf && !f.showIf.in.includes(vals[f.showIf.field] ?? "") ? null : <FieldInput key={f.name} f={f} value={vals[f.name] ?? ""} onChange={(v) => set(f.name, v)} error={err[f.name]} units={units} isBodyFat={def.kind === "measurement" && vals.type === "body_fat"} />))}
      {err._ && <p role="alert" className="error-text">{err._}</p>}
      {state.ok && <p role="status" className="font-semibold text-mission">{state.message}</p>}
      <div className="flex flex-wrap gap-2">
        <SubmitButton className="btn btn-primary flex-1 sm:flex-none">{id ? "Save changes" : `Save ${def.label.toLowerCase()}`}</SubmitButton>
        {!id && (
          <button type="submit" name="stay" value="1" className="btn btn-outline">Save &amp; add another</button>
        )}
      </div>
    </form>
  );
}

function FieldInput({ f, value, onChange, error, units, isBodyFat }: { f: EntryField; value: string; onChange: (v: string) => void; error?: string; units: UnitLabels; isBodyFat: boolean }) {
  const id = `f-${f.name}`;
  const desc = error ? `${id}-err` : f.hint ? `${id}-hint` : undefined;
  const unit = f.type === "weight" ? units.weight : f.type === "length" ? (isBodyFat ? "%" : units.length) : f.type === "volume" ? units.volume : f.type === "distance" ? units.distance : f.type === "minutes" ? "min" : "";
  let control: React.ReactNode;
  switch (f.type) {
    case "textarea":
      control = <textarea id={id} name={f.name} value={value} onChange={(e) => onChange(e.target.value)} className="input" rows={4} placeholder={f.placeholder} aria-invalid={!!error} aria-describedby={desc} required={f.required} />;
      break;
    case "select":
      control = (
        <select id={id} name={f.name} value={value} onChange={(e) => onChange(e.target.value)} className="input" aria-invalid={!!error} aria-describedby={desc}>
          {!f.required && <option value="">—</option>}
          {f.required && !value && <option value="">Choose…</option>}
          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
      break;
    case "toggle":
      return (
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
          <input type="checkbox" name={f.name} checked={value === "on"} onChange={(e) => onChange(e.target.checked ? "on" : "")} className="h-6 w-6 accent-[#556B2F]" />
          {f.label}
        </label>
      );
    case "rating":
      return (
        <fieldset>
          <legend className="label">{f.label}</legend>
          <div className="mt-1 flex gap-1.5" role="radiogroup">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-[3px] border-2 text-lg font-bold ${value === String(n) ? "border-charcoal bg-charcoal text-bone" : "border-stone bg-[#fffdf8]"}`}>
                <input type="radio" name={f.name} value={n} checked={value === String(n)} onChange={() => onChange(String(n))} className="sr-only" />
                {n}
              </label>
            ))}
            {value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange("")}>Clear</button>}
          </div>
          <p className="hint mt-1">1 = low · 5 = high</p>
        </fieldset>
      );
    case "time":
      control = <input id={id} name={f.name} type="time" value={value} onChange={(e) => onChange(e.target.value)} className="input" aria-describedby={desc} />;
      break;
    case "text":
      control = <input id={id} name={f.name} type="text" value={value} onChange={(e) => onChange(e.target.value)} className="input" placeholder={f.placeholder} aria-invalid={!!error} aria-describedby={desc} />;
      break;
    default:
      control = (
        <div className="flex items-center gap-2">
          <input id={id} name={f.name} type="number" inputMode="decimal" step={f.step ?? 1} min={f.min} max={f.max} value={value} onChange={(e) => onChange(e.target.value)} className="input" aria-invalid={!!error} aria-describedby={desc} autoFocus={f.type === "weight"} />
          {unit && <span className="w-10 text-sm font-bold text-stone-700">{unit}</span>}
        </div>
      );
  }
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{f.label}{f.required && <span aria-hidden className="text-danger"> *</span>}</label>
      {control}
      {f.hint && !error && <p id={`${id}-hint`} className="hint">{f.hint}</p>}
      {error && <p id={`${id}-err`} className="error-text">{error}</p>}
    </div>
  );
}
