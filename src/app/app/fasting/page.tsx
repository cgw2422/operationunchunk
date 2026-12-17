import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { activeFast, listFasts, formatDuration } from "@/lib/tracking/fasting";
import { localDateOf, localTimeOf, formatShortDate } from "@/shared/dates";
import { SubmitButton, ConfirmButton } from "@/components/ui/client";
import { startFastAction, endFastAction, updateFastAction, deleteFastAction } from "./actions";

export const metadata = { title: "Fasting" };

function DT({ prefix, label, value, tz, required }: { prefix: string; label: string; value: Date | null; tz: string; required?: boolean }) {
  return (
    <fieldset className="grid grid-cols-2 gap-2">
      <legend className="label">{label}</legend>
      <input aria-label={`${label} date`} type="date" name={`${prefix}Date`} defaultValue={value ? localDateOf(value, tz) : ""} required={required} className="input min-h-12" />
      <input aria-label={`${label} time`} type="time" name={`${prefix}Time`} defaultValue={value ? localTimeOf(value, tz) : ""} required={required} className="input min-h-12" />
    </fieldset>
  );
}

export default async function FastingPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; edit?: string }> }) {
  const u = await requireTrackerPage("/app/fasting");
  const { prefs } = await getTrackerContext(u.id);
  const tz = prefs.timezone;
  const sp = await searchParams;
  const [active, history] = await Promise.all([activeFast(u.id), listFasts(u.id, 50)]);
  const now = new Date();
  const fmt = (d: Date) => `${formatShortDate(localDateOf(d, tz))}, ${d.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" })}`;
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <h1 className="font-display text-5xl">Fasting</h1>
        <p className="mt-1 text-sm text-stone-700">🔒 Private. A simple log of when you started and stopped eating. No streaks, targets or records here on purpose.</p>
      </div>
      {sp.msg && <p role="status" className="rounded-md border border-mission/30 bg-mission/10 px-3 py-2 text-sm font-semibold">{sp.msg}</p>}
      {sp.err && <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{sp.err}</p>}

      <section className="panel p-4" aria-labelledby="now">
        {active ? (
          <>
            <h2 id="now" className="font-heading text-lg font-extrabold">Fast in progress</h2>
            <p className="font-display mt-1 text-4xl">{formatDuration(now.getTime() - active.startedAt.getTime())}</p>
            <p className="text-sm text-stone-700">Started {fmt(active.startedAt)}. Elapsed time updates when you reopen this page.</p>
            <form action={endFastAction} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={active.id} />
              <details><summary className="cursor-pointer text-sm font-semibold">Ended earlier? Set the time</summary><div className="mt-2"><DT prefix="end" label="Ended" value={null} tz={tz} /></div></details>
              <div className="field"><label className="label" htmlFor="end-notes">Notes</label><textarea id="end-notes" name="notes" defaultValue={active.notes ?? ""} rows={2} className="input" /></div>
              <SubmitButton className="btn btn-primary min-h-12 w-full" pendingLabel="Saving…">End fast now</SubmitButton>
            </form>
          </>
        ) : (
          <>
            <h2 id="now" className="font-heading text-lg font-extrabold">Start a fast</h2>
            <form action={startFastAction} className="mt-3 space-y-3">
              <details><summary className="cursor-pointer text-sm font-semibold">Started earlier? Set the time</summary><div className="mt-2"><DT prefix="start" label="Started" value={null} tz={tz} /></div></details>
              <div className="field"><label className="label" htmlFor="start-notes">Notes</label><textarea id="start-notes" name="notes" rows={2} className="input" /></div>
              <SubmitButton className="btn btn-primary min-h-12 w-full" pendingLabel="Saving…">Start fast now</SubmitButton>
            </form>
          </>
        )}
      </section>

      <section className="rounded-lg border-2 border-signal bg-[#fff5e8] p-4 text-sm" aria-labelledby="safety">
        <h2 id="safety" className="font-heading text-lg font-extrabold">Health &amp; safety</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Fasting isn&apos;t right for everyone. Talk with your doctor first, especially if you have diabetes, take insulin or blood-pressure medication, are pregnant or breastfeeding, are under 18, or have a history of disordered eating.</li>
          <li>Stop and eat if you feel dizzy, faint, confused, shaky, or unwell. Seek medical help for chest pain, fainting or severe symptoms.</li>
          <li>Stay hydrated. Longer is not better; this log is for noting what you did, not for pushing further.</li>
        </ul>
      </section>

      <section aria-labelledby="hist">
        <h2 id="hist" className="font-heading text-lg font-extrabold">History</h2>
        {history.length === 0 ? <p className="mt-2 text-sm text-stone-700">No fasts logged yet.</p> : (
          <ul className="mt-2 space-y-2">
            {history.map((f) => (
              <li key={f.id} className="panel p-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span><b>{fmt(f.startedAt)}</b> → {f.endedAt ? fmt(f.endedAt) : "in progress"}</span>
                  <span className="text-stone-700">{formatDuration((f.endedAt ?? now).getTime() - f.startedAt.getTime())}</span>
                </div>
                {f.notes && <p className="mt-1 text-stone-700">{f.notes}</p>}
                <details className="mt-2" open={sp.edit === f.id}>
                  <summary className="cursor-pointer font-semibold text-mission">Edit</summary>
                  <form action={updateFastAction} className="mt-2 space-y-2">
                    <input type="hidden" name="id" value={f.id} />
                    <DT prefix="start" label="Started" value={f.startedAt} tz={tz} required />
                    <DT prefix="end" label="Ended (leave blank if still fasting)" value={f.endedAt} tz={tz} />
                    <div className="field"><label className="label" htmlFor={`n-${f.id}`}>Notes</label><textarea id={`n-${f.id}`} name="notes" defaultValue={f.notes ?? ""} rows={2} className="input" /></div>
                    <div className="flex gap-2">
                      <SubmitButton className="btn btn-primary btn-sm">Save</SubmitButton>
                    </div>
                  </form>
                  <form action={deleteFastAction} className="mt-2"><input type="hidden" name="id" value={f.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete this fast from your log?">Delete</ConfirmButton></form>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
