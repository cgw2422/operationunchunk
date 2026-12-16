import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { operationDefaults, operationProgress } from "@/lib/tracking/operation-view";
import { TRACKED_FIELDS } from "@/lib/tracking/operations";
import { publicOperationDrift, canApprove } from "@/lib/mission";
import { unitLabels } from "@/lib/tracking/format";
import { signedPrivateUrl } from "@/lib/media";
import { VALID_TIMEZONES, formatLongDate, formatShortDate, fromDbDate, formatInstant } from "@/shared/dates";
import { formatWeight, fromGrams, round, fromMl, fromCm, weightLabel } from "@/shared/units";
import { OperationEditForm } from "@/components/app/OperationEditForm";
import { DeleteOperationForm } from "@/components/app/OperationControls";
import { PreferencesForm } from "@/components/app/SettingsForms";
import { OperationStatusButtons, StatusBadge } from "@/components/app/OperationStatus";
import { Alert, ProgressBar } from "@/components/ui";
import { SubmitButton, ConfirmButton } from "@/components/ui/client";
import { syncPublicOperationAction, uploadOperationCoverAction, saveOperationMilestoneAction } from "../../actions";

export const metadata = { title: "Edit operation" };

export default async function EditOperationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  const { id } = await params;
  const u = await requireTrackerPage(`/app/operations/${id}`);
  const ctx = await getTrackerContext(u.id);
  const op = await db.operation.findFirst({ where: { id, userId: u.id } });
  if (!op) notFound();
  const { msg } = await searchParams;
  const p = ctx.prefs;
  const wu = p.weightUnit;
  const [prog, changes, habits, drift] = await Promise.all([
    operationProgress(u.id, op, ctx.today),
    db.operationChange.findMany({ where: { operationId: op.id }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.habit.findMany({ where: { userId: u.id, archivedAt: null }, orderBy: { sortOrder: "asc" } }),
    publicOperationDrift(op.id),
  ]);
  const fmtVal = (field: string, v: unknown) => {
    if (v == null || v === "") return "—";
    if (field.endsWith("WeightGrams")) return formatWeight(Number(v), wu);
    if (field === "startDate" || field === "targetDate") return formatShortDate(String(v));
    if (field === "goalWaterMl") return `${Math.round(fromMl(Number(v), p.volumeUnit))} ${p.volumeUnit.toLowerCase()}`;
    if (field === "goalSleepMinutes") return `${Number(v) / 60} h`;
    const s = String(v);
    return s.length > 60 ? `${s.slice(0, 60)}…` : s;
  };
  const sec = "panel scroll-mt-20 p-4 sm:p-5";
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link href="/app/operations" className="text-sm font-semibold text-mission underline">← All operations</Link>
        <div className="mt-2 flex flex-wrap items-center gap-2"><h1 className="font-display text-4xl sm:text-5xl">Edit operation</h1><StatusBadge status={op.status} /></div>
        <p className="mt-1 text-sm text-stone-700">{op.name} · started {formatLongDate(fromDbDate(op.startDate))}{op.endDate ? ` · ended ${formatLongDate(fromDbDate(op.endDate))}` : ` · day ${prog.dayNumber}`}</p>
      </div>
      {msg && <Alert tone={msg.startsWith("⚠️") ? "error" : "success"}>{msg.replace(/^⚠️\s*/, "")}</Alert>}

      <nav aria-label="Edit operation sections" className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-semibold">
        {[["details", "Details & goals"], ["milestones", "Milestones"], ["cover", "Cover"], ["habits", "Habits"], ["tracking", "Tracking preferences"], ["status", "Status"], ["history", "Goal history"]].map(([h, l]) => <a key={h} href={`#${h}`} className="underline">{l}</a>)}
      </nav>

      <section className={sec} aria-labelledby="calc-h">
        <h2 id="calc-h" className="font-heading text-lg font-extrabold">Where things stand</h2>
        <p className="hint">Recalculated from your current settings every time. Weigh-ins are never changed.</p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <Stat l="Day" v={op.endDate ? `${prog.dayNumber} (ended)` : String(prog.dayNumber)} />
          <Stat l="Current" v={formatWeight(prog.currentGrams, wu)} />
          <Stat l={prog.lostGrams != null && prog.lostGrams < 0 ? "Change" : "Lost"} v={prog.lostGrams == null ? "—" : `${Math.abs(round(fromGrams(prog.lostGrams, wu), 1))} ${weightLabel(wu)}`} />
          <Stat l="To goal" v={prog.remainingGrams == null ? "—" : formatWeight(prog.remainingGrams, wu)} />
        </dl>
        {prog.goalProgress != null && <div className="mt-3"><div className="mb-1 flex justify-between text-sm font-semibold"><span>Progress toward goal</span><span>{Math.round(prog.goalProgress * 100)}%</span></div><ProgressBar value={prog.goalProgress} label="Progress toward goal weight" /></div>}
        <p className="mt-2 text-xs text-stone-700">{prog.missions} daily mission{prog.missions === 1 ? "" : "s"} ({prog.completed} completed) · {prog.weighIns} days with a weigh-in</p>
      </section>

      {drift?.any && (
        <section id="public" className={`${sec} border-signal`} aria-labelledby="pub-h">
          <h2 id="pub-h" className="font-heading text-lg font-extrabold">Public progress shows earlier values</h2>
          <p className="mt-1 text-sm">Your changes are private until you approve them for the public progress page.</p>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {drift.headline && <li>Public: {drift.published.name}, started {formatShortDate(fromDbDate(drift.published.startDate))}, {formatWeight(drift.published.startWeightGrams, wu)} → goal {formatWeight(drift.published.goalWeightGrams, wu)}. Now: {op.name}, {formatShortDate(fromDbDate(op.startDate))}, {formatWeight(op.startWeightGrams, wu)} → {formatWeight(op.goalWeightGrams, wu)}.</li>}
            {drift.staleDays > 0 && <li>{drift.staleDays} published day{drift.staleDays === 1 ? "" : "s"} would be renumbered (titles that start “Day N:” too; the old version is kept in each article&apos;s revision history and URLs don&apos;t change).</li>}
          </ul>
          {canApprove(u) && (
            <form action={syncPublicOperationAction} className="mt-3 space-y-2">
              <input type="hidden" name="id" value={op.id} />
              <label className="flex items-start gap-2 text-sm font-semibold"><input type="checkbox" name="confirm" className="mt-1" /> I approve updating the public progress page with these values.</label>
              <SubmitButton className="btn btn-primary btn-sm">Update public progress</SubmitButton>
            </form>
          )}
        </section>
      )}

      <section id="details" className={sec} aria-labelledby="det-h">
        <h2 id="det-h" className="mb-3 font-heading text-lg font-extrabold">Details & goals</h2>
        <OperationEditForm d={operationDefaults(op, p)} id={op.id} units={unitLabels(p)} today={ctx.today} />
      </section>

      <section id="milestones" className={sec} aria-labelledby="ms-h">
        <h2 id="ms-h" className="font-heading text-lg font-extrabold">Intermediate milestones</h2>
        <p className="hint">Weight milestones show as reached from your weigh-ins automatically. Mark any milestone achieved yourself, too.</p>
        <ul className="mt-3 divide-y divide-stone-200">
          {prog.milestones.map((m) => (
            <li key={m.id} className="py-2">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{m.achievedOn || m.reachedOn ? "🏆" : "⛰️"} {m.title}{m.targetWeightGrams != null && <span className="font-normal text-stone-700"> · {formatWeight(m.targetWeightGrams, wu)}</span>}</span>
                  <span className="text-xs text-stone-700">{m.achievedOn ? `Achieved ${formatShortDate(m.achievedOn)}` : m.reachedOn ? `Reached ${formatShortDate(m.reachedOn)} (from weigh-ins)` : "Ahead"} · Edit</span>
                </summary>
                <MilestoneForm opId={op.id} wu={wu} m={{ id: m.id, title: m.title, description: m.description ?? "", targetWeight: m.targetWeightGrams != null ? String(round(fromGrams(m.targetWeightGrams, wu), 1)) : "", achievedOn: m.achievedOn ?? "" }} today={ctx.today} suggested={m.reachedOn} />
              </details>
            </li>
          ))}
        </ul>
        <details className="mt-2" open={prog.milestones.length === 0}><summary className="cursor-pointer text-sm font-semibold">+ Add a milestone</summary>
          <MilestoneForm opId={op.id} wu={wu} m={{ id: "", title: "", description: "", targetWeight: "", achievedOn: "" }} today={ctx.today} /></details>
      </section>

      <section id="cover" className={sec} aria-labelledby="cv-h">
        <h2 id="cv-h" className="font-heading text-lg font-extrabold">Cover image</h2>
        <p className="hint">Shown on your dashboard. Private: it's never published.</p>
        {op.coverImageId && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={signedPrivateUrl(op.coverImageId)} alt="Operation cover" className="mt-2 aspect-[3/1] w-full border border-stone-300 object-cover" />
        )}
        <form action={uploadOperationCoverAction} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={op.id} />
          <div className="field"><label className="label" htmlFor="cover">{op.coverImageId ? "Replace with" : "Image"}</label><input id="cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="input" /></div>
          <SubmitButton className="btn btn-outline btn-sm">Upload</SubmitButton>
          {op.coverImageId && <button name="remove" value="1" className="btn btn-ghost btn-sm text-danger">Remove cover</button>}
        </form>
      </section>

      <section id="habits" className={sec} aria-labelledby="hb-h">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="hb-h" className="font-heading text-lg font-extrabold">Daily habits</h2><Link href="/app/habits#new" className="btn btn-outline btn-sm">+ Add a habit</Link></div>
        {habits.length ? <ul className="mt-2 divide-y divide-stone-200">{habits.map((h) => <li key={h.id} className="flex items-center justify-between gap-2 py-1.5 text-sm"><span><strong>{h.name}</strong> <span className="text-stone-700">· {h.frequency.toLowerCase()}</span></span><Link href={`/app/habits?edit=${h.id}`} className="font-semibold text-mission underline">Edit</Link></li>)}</ul>
          : <p className="mt-2 text-sm text-stone-700">No custom habits yet.</p>}
      </section>

      <section id="tracking" className={sec} aria-labelledby="tp-h">
        <h2 id="tp-h" className="mb-3 font-heading text-lg font-extrabold">Tracking preferences</h2>
        <PreferencesForm timezones={VALID_TIMEZONES} d={{
          timezone: p.timezone, weightUnit: p.weightUnit, lengthUnit: p.lengthUnit, volumeUnit: p.volumeUnit, disabled: p.disabledCategories,
          mealCategories: p.mealCategories.join(", "), waterPresets: p.waterPresetsMl.map((m) => round(fromMl(m, p.volumeUnit), 0)).join(", "),
          showBmi: p.showBmi, height: p.heightCm == null ? "" : String(round(fromCm(Number(p.heightCm), p.lengthUnit), 1)),
        }} />
      </section>

      <section id="status" className={sec} aria-labelledby="st-h">
        <h2 id="st-h" className="font-heading text-lg font-extrabold">Status</h2>
        <p className="hint mb-3">Pausing, completing or archiving never deletes anything. You can always reopen.</p>
        <OperationStatusButtons op={{ id: op.id, status: op.status, name: op.name }} today={ctx.today} returnTo={`/app/operations/${op.id}#status`} />
      </section>

      <section id="history" className={sec} aria-labelledby="gh-h">
        <h2 id="gh-h" className="font-heading text-lg font-extrabold">Goal history</h2>
        {changes.length ? (
          <ol className="mt-2 divide-y divide-stone-200 text-sm">{changes.map((c) => (
            <li key={c.id} className="py-1.5"><span className="text-xs text-stone-700">{formatInstant(c.createdAt, p.timezone)}</span><br /><strong>{TRACKED_FIELDS[c.field] ?? c.field}:</strong> {fmtVal(c.field, c.fromValue)} → {fmtVal(c.field, c.toValue)}{c.note && <span className="block text-stone-700">“{c.note}”</span>}</li>
          ))}</ol>
        ) : <p className="mt-2 text-sm text-stone-700">No adjustments yet. Changes to your start date, weights, goals and status are recorded here.</p>}
      </section>

      <section className={`${sec} border-danger`} aria-labelledby="dz-h">
        <details><summary id="dz-h" className="cursor-pointer font-heading text-lg font-extrabold text-danger">Delete this operation…</summary>
          <p className="mt-2 text-sm">Your weigh-ins, meals and other entries stay in your history. To keep everything, archive the operation instead.</p>
          <div className="mt-3"><DeleteOperationForm id={op.id} name={op.name} /></div></details>
      </section>
    </div>
  );
}

function Stat({ l, v }: { l: string; v: string }) {
  return <div className="border border-stone-200 bg-white p-2"><dt className="text-[0.7rem] font-bold uppercase text-stone-700">{l}</dt><dd className="font-display text-2xl">{v}</dd></div>;
}

function MilestoneForm({ opId, m, wu, today, suggested }: { opId: string; m: { id: string; title: string; description: string; targetWeight: string; achievedOn: string }; wu: "LB" | "KG"; today: string; suggested?: string | null }) {
  const k = m.id || "new";
  return (
    <div className="mt-2 border border-stone-200 bg-[#fffdf8] p-3">
      <form action={saveOperationMilestoneAction} className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="operationId" value={opId} />
        {m.id && <input type="hidden" name="id" value={m.id} />}
        <div className="field sm:col-span-2"><label className="label" htmlFor={`ms-t-${k}`}>Milestone</label><input id={`ms-t-${k}`} name="title" defaultValue={m.title} required maxLength={120} className="input" placeholder="e.g. First 25 lb" /></div>
        <div className="field"><label className="label" htmlFor={`ms-w-${k}`}>Target weight (optional)</label><div className="flex items-center gap-2"><input id={`ms-w-${k}`} name="targetWeight" type="number" step="0.1" inputMode="decimal" defaultValue={m.targetWeight} className="input" /><span className="text-sm font-bold">{wu === "LB" ? "lb" : "kg"}</span></div></div>
        <div className="field"><label className="label" htmlFor={`ms-a-${k}`}>Achieved on (optional)</label><input id={`ms-a-${k}`} name="achievedOn" type="date" max={today} defaultValue={m.achievedOn || ""} className="input" />{suggested && !m.achievedOn && <p className="hint">Your weigh-ins reached it on {suggested}.</p>}</div>
        <div className="field sm:col-span-2"><label className="label" htmlFor={`ms-d-${k}`}>Notes (optional)</label><input id={`ms-d-${k}`} name="description" defaultValue={m.description} maxLength={500} className="input" /></div>
        <div className="flex flex-wrap gap-2 sm:col-span-2"><SubmitButton className="btn btn-outline btn-sm">{m.id ? "Save milestone" : "Add milestone"}</SubmitButton></div>
      </form>
      {m.id && <form action={saveOperationMilestoneAction} className="mt-2"><input type="hidden" name="operationId" value={opId} /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="delete" value="1" /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Remove this milestone? Weigh-ins aren't affected.">Remove milestone</ConfirmButton></form>}
    </div>
  );
}
