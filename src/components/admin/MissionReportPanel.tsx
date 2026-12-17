"use client";
import { useState, useTransition } from "react";
import { missionReportOptionsAction, fillMissionReportAction } from "@/app/admin/newsletters/actions";
import { isMissionReport } from "@/shared/mission-report";
import { Alert } from "@/components/ui";

type Options = Extract<Awaited<ReturnType<typeof missionReportOptionsAction>>, { ok: true }>["options"];

/** Choose a date and exactly what goes in; the server fills the values from your own records. */
export function MissionReportPanel({ props, onProps }: { props: Record<string, unknown>; onProps: (p: Record<string, unknown>) => void }) {
  const report = isMissionReport(props.report) ? props.report : null;
  const sel0 = (props.selection ?? {}) as { metrics?: string[]; milestoneIds?: string[]; journal?: { id: string; sections: string[] }[]; photoIds?: string[] };
  const [date, setDate] = useState<string>((props.date as string) || report?.date || new Date().toLocaleDateString("en-CA"));
  const [opts, setOpts] = useState<Options | null>(null);
  const [metrics, setMetrics] = useState<string[]>(sel0.metrics ?? ["bloodPressure", "glucose", "ketones"]);
  const [milestones, setMilestones] = useState<string[]>(sel0.milestoneIds ?? []);
  const [journal, setJournal] = useState<Record<string, string[]>>(Object.fromEntries((sel0.journal ?? []).map((j) => [j.id, j.sections])));
  const [photos, setPhotos] = useState<string[]>(sel0.photoIds ?? []);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const load = () => start(async () => {
    setErr(null);
    const r = await missionReportOptionsAction(date);
    if (!r.ok) { setErr(r.error); return; }
    setOpts(r.options);
  });
  const fill = () => start(async () => {
    setErr(null);
    const selection = { metrics, milestoneIds: milestones, journal: Object.entries(journal).filter(([, s]) => s.length).map(([id, sections]) => ({ id, sections })), photoIds: photos };
    const r = await fillMissionReportAction(date, selection);
    if (!r.ok) { setErr(r.error); return; }
    onProps({ date, selection, report: r.report });
  });

  return (
    <div className="space-y-3 rounded border border-stone-300 bg-bone p-3 text-sm">
      <div className="field"><label className="label" htmlFor="mr-date">Report date</label><input id="mr-date" type="date" className="input" value={date} onChange={(e) => { setDate(e.target.value); setOpts(null); }} /></div>
      <button type="button" className="btn btn-outline btn-sm" onClick={load} disabled={pending}>{pending && !opts ? "Loading…" : "Choose what to include"}</button>
      {err && <Alert tone="error">{err}</Alert>}
      {opts && (
        <div className="space-y-3">
          <p className="text-xs text-stone-700">Day, start, current, change, total lost, goal, remaining and % are always included. Health stats you tick are shared in this newsletter even if they&apos;re private on the website. Only you can fill this, from your own records.</p>
          <fieldset><legend className="label">Stats</legend>
            {opts.metrics.map((m) => (
              <label key={m.key} className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={metrics.includes(m.key)} onChange={() => toggle(metrics, setMetrics, m.key)} /> {m.label} <span className="text-xs text-stone-600">{m.value ?? "not recorded on this date"}</span></label>
            ))}
          </fieldset>
          {opts.milestones.length > 0 && <fieldset><legend className="label">Milestones</legend>{opts.milestones.map((m) => <label key={m.id} className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={milestones.includes(m.id)} onChange={() => toggle(milestones, setMilestones, m.id)} /> {m.title} <span className="text-xs text-stone-600">{m.date}</span></label>)}</fieldset>}
          {opts.journals.length > 0 && <fieldset><legend className="label">Journal (this date)</legend>{opts.journals.map((j) => (
            <div key={j.id} className="py-1"><p className="font-semibold">{j.title}</p>{j.sections.map((s) => <label key={s.key} className="ml-3 flex items-center gap-2"><input type="checkbox" checked={(journal[j.id] ?? []).includes(s.key)} onChange={() => setJournal((J) => ({ ...J, [j.id]: (J[j.id] ?? []).includes(s.key) ? J[j.id].filter((x) => x !== s.key) : [...(J[j.id] ?? []), s.key] }))} /> {s.label}</label>)}</div>
          ))}</fieldset>}
          {opts.photos.length > 0 ? <fieldset><legend className="label">Public progress photos (this date)</legend>{opts.photos.map((p) => <label key={p.id} className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={photos.includes(p.id)} onChange={() => toggle(photos, setPhotos, p.id)} /> {p.caption}</label>)}</fieldset>
            : <p className="text-xs text-stone-700">No public progress photos from this date. Make a photo public in Progress photos to include it.</p>}
          <button type="button" className="btn btn-primary btn-sm" onClick={fill} disabled={pending}>{pending ? "Filling…" : report ? "Refill report" : "Fill report"}</button>
        </div>
      )}
      {report && <p className="text-xs text-stone-700">Filled for {report.dateLabel} at {new Date(report.builtAt).toLocaleString()}. The values are frozen; refill to update them.</p>}
    </div>
  );
}
