"use client";
// The 60-second daily check-in. Every field is optional. Save one section or everything at once.
// Fields are empty on load: previous values are shown underneath for reference, never pre-filled.
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { enqueue, newClientId, postCheckIn } from "./offline-queue";

type Field = { name: string; label: string; unit?: string; mode: "decimal" | "numeric" | "text"; step?: string; placeholder?: string; area?: boolean; rating?: boolean };
type Section = { key: string; title: string; fields: Field[] };

export interface CheckInProps {
  userId: string;
  today: string;
  nowTime: string;
  units: { weight: string; length: string; volume: string };
  last: Record<string, string | null>;
}

const EDIT_URL: Record<string, (id: string, date: string) => string> = {
  weight: (id) => `/app/log/weight?id=${id}`, measurement: (id) => `/app/log/measurement?id=${id}`, health: (id) => `/app/log/health?id=${id}`,
  sleep: (id) => `/app/log/sleep?id=${id}`, activity: (id) => `/app/log/activity?id=${id}`, water: (id) => `/app/log/water?id=${id}`,
  mood: (id) => `/app/log/mood?id=${id}`, journal: (id) => `/app/journal/${id}`, food: (_id, d) => `/app/nutrition?date=${d}`,
};
const SAVED_LABEL: Record<string, string> = { weight: "Weight", waist: "Waist", bloodPressure: "Blood pressure", glucose: "Glucose", ketones: "Ketones", restingHeartRate: "Resting heart rate", sleep: "Sleep", steps: "Steps", water: "Water", calories: "Calories & protein", mood: "Energy & mood", journal: "Notes" };

export function CheckInForm({ userId, today, nowTime, units, last }: CheckInProps) {
  const router = useRouter();
  const sections: Section[] = useMemo(() => [
    { key: "body", title: "Body", fields: [
      { name: "weight", label: "Weight", unit: units.weight, mode: "decimal", step: "0.1" },
      { name: "waist", label: "Waist", unit: units.length, mode: "decimal", step: "0.1" },
    ] },
    { key: "health", title: "Health", fields: [
      { name: "systolic", label: "Systolic", unit: "mmHg", mode: "numeric", placeholder: "top" },
      { name: "diastolic", label: "Diastolic", unit: "mmHg", mode: "numeric", placeholder: "bottom" },
      { name: "glucose", label: "Blood glucose", unit: "mg/dL", mode: "numeric" },
      { name: "ketones", label: "Blood ketones", unit: "mmol/L", mode: "decimal", step: "0.1" },
      { name: "restingHeartRate", label: "Resting heart rate", unit: "bpm", mode: "numeric" },
    ] },
    { key: "lifestyle", title: "Lifestyle", fields: [
      { name: "sleepHours", label: "Sleep", unit: "hours", mode: "decimal", step: "0.25", placeholder: "e.g. 7.5" },
      { name: "steps", label: "Steps", mode: "numeric" },
      { name: "water", label: "Water", unit: units.volume, mode: "numeric" },
      { name: "calories", label: "Calories eaten", unit: "cal", mode: "numeric" },
      { name: "protein", label: "Protein eaten", unit: "g", mode: "numeric" },
      { name: "energy", label: "Energy", mode: "numeric", rating: true },
      { name: "mood", label: "Mood", mode: "numeric", rating: true },
    ] },
    { key: "notes", title: "Notes", fields: [
      { name: "feeling", label: "How I'm feeling", mode: "text", area: true },
      { name: "victories", label: "Victories", mode: "text", area: true },
      { name: "challenges", label: "Challenges", mode: "text", area: true },
      { name: "notes", label: "General notes", mode: "text", area: true },
    ] },
  ], [units]);

  const [values, setValues] = useState<Record<string, string>>({});
  const [date, setDate] = useState(today);
  const [time, setTime] = useState(nowTime);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<{ field: string; kind: string; id: string; date: string }[]>([]);
  const [queued, setQueued] = useState<string[]>([]);
  const [online, setOnline] = useState(true);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const up = () => setOnline(navigator.onLine);
    up();
    window.addEventListener("online", up);
    window.addEventListener("offline", up);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", up); };
  }, []);

  const filled = (names: string[]) => names.filter((n) => (values[n] ?? "").trim() !== "");
  const allNames = sections.flatMap((s) => s.fields.map((f) => f.name));
  const unsaved = filled(allNames).length;

  // Warn before leaving with unsaved values (no popup during normal entry).
  useEffect(() => {
    if (!unsaved) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [unsaved]);

  async function submit(sectionKey: string | null, confirmUnusual = false) {
    const names = sectionKey ? sections.find((s) => s.key === sectionKey)!.fields.map((f) => f.name) : allNames;
    const send = filled(names);
    if (!send.length) { setErrors({ _: sectionKey ? "Fill in something in this section first." : "Fill in at least one field." }); return; }
    const payload = { clientId: newClientId(), date, time, values: Object.fromEntries(send.map((n) => [n, values[n].trim()])), confirmUnusual };
    setBusy(sectionKey ?? "all");
    setErrors({});
    setConfirm({});
    const clear = () => setValues((v) => { const n = { ...v }; for (const k of send) delete n[k]; return n; });
    const r = navigator.onLine ? await postCheckIn(payload) : ({ network: true } as const);
    setBusy(null);
    if ("network" in r) {
      // Offline: keep it on this device and sync automatically when back online.
      const label = send.map((n) => sections.flatMap((s) => s.fields).find((f) => f.name === n)!.label).join(", ");
      await enqueue({ clientId: payload.clientId, userId, payload: { ...payload, confirmUnusual: true }, createdAt: Date.now(), status: "pending", label });
      setQueued((q) => [...q, label]);
      clear();
      status.current?.focus();
      return;
    }
    if (r.body.confirm) { setConfirm(r.body.confirm); return; }
    if (!r.ok) { setErrors(r.body.errors ?? { _: r.status === 401 ? "You're signed out. Sign in again." : "Couldn't save. Please try again." }); return; }
    setSaved((s) => [...s, ...(r.body.saved ?? []).map((x) => ({ ...x, date }))]);
    clear();
    status.current?.focus();
    router.refresh();
  }

  const input = (f: Field) => {
    const id = `ci-${f.name}`;
    const err = errors[f.name];
    const hint = last[f.name];
    if (f.rating) {
      return (
        <fieldset key={f.name} className="min-w-0">
          <legend className="label">{f.label} <span className="font-normal text-stone-700">(1 low – 5 high)</span></legend>
          <div className="mt-1 grid grid-cols-5 gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-pressed={values[f.name] === String(n)} onClick={() => setValues((v) => ({ ...v, [f.name]: v[f.name] === String(n) ? "" : String(n) }))}
                className="min-h-12 rounded-md border-2 border-charcoal bg-[#fffdf8] font-display text-xl aria-pressed:bg-charcoal aria-pressed:text-signal">{n}</button>
            ))}
          </div>
          <p className="mt-1 text-xs text-stone-700">{hint ? `Last: ${hint}` : "Not yet recorded"}</p>
        </fieldset>
      );
    }
    return (
      <div key={f.name} className={f.area ? "sm:col-span-2" : "min-w-0"}>
        <label className="label" htmlFor={id}>{f.label}{f.unit && <span className="font-normal text-stone-700"> ({f.unit})</span>}</label>
        {f.area ? (
          <textarea id={id} rows={2} value={values[f.name] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} className="input mt-1 text-base" aria-invalid={!!err} aria-describedby={err ? `${id}-e` : undefined} />
        ) : (
          <input id={id} type="text" inputMode={f.mode} autoComplete="off" enterKeyHint="next" placeholder={f.placeholder} value={values[f.name] ?? ""}
            onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
            className="input mt-1 h-12 font-heading text-xl font-extrabold" aria-invalid={!!err} aria-describedby={`${id}-h${err ? ` ${id}-e` : ""}`} />
        )}
        {!f.area && <p id={`${id}-h`} className="mt-1 text-xs text-stone-700">{hint ? `Last: ${hint}` : "Not yet recorded"}</p>}
        {err && <p id={`${id}-e`} role="alert" className="error-text">{err}</p>}
        {confirm[f.name] && <p role="alert" className="mt-1 rounded-md border-2 border-signal bg-[#fff5e8] p-2 text-sm">{confirm[f.name]}</p>}
      </div>
    );
  };

  const needsConfirm = Object.keys(confirm).length > 0;
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(null, needsConfirm); }} className="space-y-4 pb-24" noValidate>
      <div className="panel grid grid-cols-2 gap-3 p-4">
        <div><label className="label" htmlFor="ci-date">Date</label><input id="ci-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="input mt-1 h-12" /></div>
        <div><label className="label" htmlFor="ci-time">Time</label><input id="ci-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className="input mt-1 h-12" /></div>
        {date !== today && <p className="col-span-2 text-sm font-semibold text-mission">Entering a past check-in for {date}.</p>}
        {errors.date && <p role="alert" className="error-text col-span-2">{errors.date}</p>}
      </div>

      {sections.map((s) => {
        const n = filled(s.fields.map((f) => f.name)).length;
        return (
          <section key={s.key} aria-labelledby={`ci-s-${s.key}`} className="panel p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id={`ci-s-${s.key}`} className="font-heading text-lg font-extrabold">{s.title}</h2>
              {n > 0 && <span className="text-xs font-bold text-mission-700" aria-live="polite">{n} unsaved</span>}
            </div>
            <div className={`grid gap-3 ${s.key === "notes" ? "sm:grid-cols-2" : "grid-cols-2"}`}>{s.fields.map(input)}</div>
            <button type="button" onClick={() => submit(s.key, needsConfirm)} disabled={busy != null || n === 0} className="btn btn-outline btn-sm mt-3 min-h-11">
              {busy === s.key ? "Saving…" : `Save ${s.title.toLowerCase()} only`}
            </button>
          </section>
        );
      })}

      <p ref={status} tabIndex={-1} role="status" aria-live="polite" className="outline-none">
        {errors._ && <span className="error-text block">{errors._}</span>}
      </p>
      {saved.length > 0 && (
        <section aria-label="Saved" className="panel border-mission p-4">
          <h2 className="font-heading font-extrabold text-mission">✓ Saved</h2>
          <ul className="mt-2 divide-y divide-stone-200 text-sm">
            {saved.map((x, i) => (
              <li key={`${x.id}-${i}`} className="flex items-center justify-between gap-2 py-1.5">
                <span>{SAVED_LABEL[x.field] ?? x.field} <span className="text-stone-700">· {x.date}</span></span>
                <a href={EDIT_URL[x.kind]?.(x.id, x.date) ?? "#"} className="font-semibold text-mission underline">Edit</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {queued.length > 0 && (
        <section aria-label="Waiting to sync" className="rounded-md border-2 border-signal bg-[#fff5e8] p-4 text-sm">
          <p className="font-bold">⏳ Saved on this phone. Not synced yet.</p>
          <p>{queued.join(" · ")} will sync automatically when you&apos;re back online.</p>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t-2 border-charcoal bg-bone/95 px-4 py-2 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <p className="flex-1 text-xs font-semibold text-stone-700" aria-live="polite">
            {!online ? "Offline: saves stay on this phone until you reconnect." : unsaved ? `${unsaved} unsaved field${unsaved === 1 ? "" : "s"}` : saved.length ? "All saved" : "Everything is optional."}
          </p>
          <button type="submit" disabled={busy != null || unsaved === 0} className="btn btn-primary min-h-12 px-6">
            {busy === "all" ? "Saving…" : needsConfirm ? "Save anyway" : "Save check-in"}
          </button>
        </div>
      </div>
    </form>
  );
}
