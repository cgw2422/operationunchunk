"use client";
import { useActionState } from "react";
import { saveJournalAction, type JournalState } from "@/app/app/journal/actions";
import { SubmitButton } from "@/components/ui/client";

type V = Partial<Record<"id" | "date" | "title" | "mood" | "energy" | "feeling" | "victories" | "challenges" | "lessons" | "faithReflection" | "notes" | "content", string>>;
const AREAS: [keyof V, string, string][] = [
  ["feeling", "How I'm feeling", ""],
  ["victories", "Victories", "Wins today, big or small"],
  ["challenges", "Challenges", "What was hard"],
  ["lessons", "Lessons learned", ""],
  ["faithReflection", "Faith reflection", "What is God teaching me?"],
  ["content", "Journal", "Anything else on your heart"],
  ["notes", "Private notes", "Never included in articles unless you tick it"],
];

function Rating({ name, label, value }: { name: string; label: string; value?: string }) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="flex-1">
            <input type="radio" name={name} value={n} defaultChecked={value === String(n)} className="peer sr-only" />
            <span className="flex h-12 cursor-pointer items-center justify-center rounded-md border-2 border-stone-300 font-bold peer-checked:border-charcoal peer-checked:bg-charcoal peer-checked:text-bone peer-focus-visible:ring-2">{n}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function JournalForm({ v, today }: { v: V; today: string }) {
  const [state, action] = useActionState<JournalState, FormData>(saveJournalAction, {});
  const err = state.errors ?? {};
  return (
    <form action={action} className="space-y-4">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <div className="grid grid-cols-2 gap-3">
        <div className="field"><label className="label" htmlFor="j-date">Date</label><input id="j-date" name="date" type="date" max={today} defaultValue={v.date ?? today} className="input min-h-12" required />{err.date && <p className="error-text">{err.date}</p>}</div>
        <div className="field"><label className="label" htmlFor="j-title">Title</label><input id="j-title" name="title" defaultValue={v.title} maxLength={200} className="input min-h-12" placeholder="optional" /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Rating name="energy" label="Energy (1–5)" value={v.energy} />
        <Rating name="mood" label="Mood (1–5)" value={v.mood} />
      </div>
      {AREAS.map(([k, label, hint]) => (
        <div key={k} className="field">
          <label className="label" htmlFor={`j-${k}`}>{label}</label>
          <textarea id={`j-${k}`} name={k} defaultValue={v[k]} rows={k === "content" ? 5 : 3} className="input" placeholder={hint} />
          {err[k] && <p className="error-text">{err[k]}</p>}
        </div>
      ))}
      {err._ && <p role="alert" className="error-text">{err._}</p>}
      <div className="sticky bottom-20 z-10 lg:bottom-4"><SubmitButton className="btn btn-primary min-h-12 w-full" pendingLabel="Saving…">Save entry</SubmitButton></div>
    </form>
  );
}
