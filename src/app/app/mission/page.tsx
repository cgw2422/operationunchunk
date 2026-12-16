import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { gatherDay } from "@/lib/tracking/day";
import { db } from "@/lib/db";
import * as mission from "@/lib/mission";
import { isLocalDate, formatLongDate, addDays, operationDay, fromDbDate, formatInstant } from "@/shared/dates";
import { formatWeight, formatVolume, formatMinutes } from "@/shared/units";
import { signedPrivateUrl } from "@/lib/media";
import { siteUrl } from "@/lib/env";
import { DayDetail } from "@/components/app/DayDetail";
import { DayEditor } from "@/components/app/DayEditor";
import { Alert, Badge } from "@/components/ui";
import { SubmitButton, CopyButton, ConfirmButton } from "@/components/ui/client";
import { completeDayAction, reopenDayAction, saveDraftAction, approveAction, unpublishAction, recaptureStatsAction, moveDateAction, updatePublishedAction } from "./actions";

export const metadata = { title: "Complete Today's Mission" };

export default async function MissionPage({ searchParams }: { searchParams: Promise<{ date?: string; msg?: string }> }) {
  const u = await requireTrackerPage("/app/mission");
  const ctx = await getTrackerContext(u.id);
  const sp = await searchParams;
  const date = sp.date && isLocalDate(sp.date) && sp.date <= ctx.today ? sp.date : ctx.today;
  // A past date may belong to an earlier (completed) operation: edit it in that operation's context.
  const covering = await db.operation.findFirst({ where: { userId: u.id, status: { not: "ARCHIVED" }, startDate: { lte: new Date(`${date}T00:00:00Z`) }, OR: [{ endDate: null }, { endDate: { gte: new Date(`${date}T00:00:00Z`) } }] }, orderBy: { startDate: "desc" } });
  const op = covering ?? ctx.operation;
  if (!op) {
    return (
      <div className="space-y-4"><h1 className="font-display text-5xl">Today&apos;s Mission</h1>
        <Alert tone="info">Set up your operation first — start date and starting weight.</Alert><Link href="/app/setup" className="btn btn-primary">Set up my operation</Link></div>
    );
  }
  const startLocal = fromDbDate(op.startDate);
  if (date < startLocal) {
    return <div className="space-y-4"><h1 className="font-display text-5xl">Today&apos;s Mission</h1><Alert tone="info">That date is before your operation started ({formatLongDate(startLocal)}).</Alert></div>;
  }
  const [summary, day] = await Promise.all([mission.getSummary(u.id, date), gatherDay(u.id, date)]);
  const dayNumber = summary?.dayNumber ?? operationDay(startLocal, date);
  const draft = mission.readDraft(summary?.publishDraft);
  const approved = mission.readApproved(summary?.publishDraft);
  const payload = mission.buildPayload(day, dayNumber, draft);
  const completed = summary?.status === "COMPLETED";
  const art = summary?.article ?? null;
  const published = summary ? await mission.publicSnapshotFor(u.id, summary) : await db.publishedDay.findUnique({ where: { userId_localDate: { userId: u.id, localDate: new Date(`${date}T00:00:00Z`) } } });
  const isLive = !!published && !published.revokedAt && art?.status === "PUBLISHED";
  const staleStats = completed && !!summary?.stats && mission.statsDiffer(summary.stats, day.stats);
  const changes = isLive ? mission.publicChanges(approved, payload, draft, { weight: (g) => formatWeight(g, ctx.prefs.weightUnit), volume: (ml) => formatVolume(ml, ctx.prefs.volumeUnit) }) : [];
  const returnTo = `/app/mission?date=${date}`;
  const pendingJob = summary ? await db.publishingJob.findFirst({ where: { entityType: "DailySummary", entityId: summary.id, status: { in: ["PENDING", "RUNNING", "FAILED"] } }, orderBy: { createdAt: "desc" } }) : null;
  const url = art ? siteUrl(`/articles/${art.slug}`) : "";
  const canApprove = mission.canApprove(u);
  const wu = ctx.prefs.weightUnit;
  const msg = sp.msg;
  const stepCls = "panel scroll-mt-20 p-4 sm:p-5";
  const stepH = (n: number, t: string, done?: boolean) => (
    <h2 className="flex items-center gap-2 font-heading text-xl font-extrabold"><span aria-hidden className={`grid h-7 w-7 place-items-center rounded-full text-sm ${done ? "bg-mission text-bone" : "bg-charcoal text-bone"}`}>{done ? "✓" : n}</span>{t}</h2>
  );

  return (
    <div className="space-y-5">
      <header className="canvas-dark -mx-4 px-4 py-6 text-bone sm:mx-0 sm:px-6">
        <p className="eyebrow text-signal">Day {dayNumber} · {formatLongDate(date)}</p>
        <h1 className="font-display text-5xl sm:text-6xl">Complete Today&apos;s Mission</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <Link href={`?date=${addDays(date, -1)}`} className="btn btn-ghost btn-sm text-bone">← Previous day</Link>
          {date < ctx.today && <Link href={`?date=${addDays(date, 1)}`} className="btn btn-ghost btn-sm text-bone">Next day →</Link>}
          <Badge tone={completed ? "green" : "stone"}>{completed ? "Completed" : "Open"}</Badge>
          {isLive && <Badge tone="green">Published</Badge>}
          {art?.status === "SCHEDULED" && <Badge tone="orange">Scheduled {art.scheduledAt ? formatInstant(art.scheduledAt, ctx.prefs.timezone) : ""}</Badge>}
          {published?.revokedAt && <Badge tone="stone">Unpublished</Badge>}
        </div>
      </header>
      {msg && <Alert tone={msg.startsWith("⚠️") ? "error" : "success"}>{msg.replace(/^⚠️\s*/, "")}</Alert>}
      {pendingJob?.status === "FAILED" && <Alert tone="error" title="Publishing failed">{pendingJob.lastError}. Approve again to retry.</Alert>}

      {/* 1. Review */}
      <section id="review" className={stepCls} aria-labelledby="s1">
        <div id="s1">{stepH(1, "Review your day", completed)}</div>
        <p className="mt-1 text-sm text-stone-700">Everything here is private. Fix anything missing before you complete the day.</p>
        {staleStats && (
          <Alert tone="info" title="Your entries changed since you completed this day">
            The private stats snapshot is from when you completed it. <form action={recaptureStatsAction} className="inline"><input type="hidden" name="date" value={date} /><SubmitButton className="btn btn-outline btn-sm ml-1">Re-capture stats</SubmitButton></form>
            {isLive && <span className="mt-1 block">The public version doesn&apos;t change until you choose <a href="#public-changes" className="underline">Update published mission</a>.</span>}
          </Alert>
        )}
        <div className="mt-4"><DayDetail day={day} prefs={ctx.prefs} editable={false} /></div>
        <details id="edit-day" className="mt-4 scroll-mt-20" open={staleStats || undefined}>
          <summary className="cursor-pointer font-heading text-lg font-extrabold">Edit this day&apos;s entries</summary>
          <p className="hint mt-1">Correct weights, meals, water, activity, reflections and photos. Changes are private{isLive ? "; the published mission keeps its current public version until you update it" : ""}.</p>
          <div className="mt-3"><DayEditor day={day} prefs={ctx.prefs} today={ctx.today} returnTo={returnTo} /></div>
        </details>
        <details id="correct-date" className="mt-3 scroll-mt-20">
          <summary className="cursor-pointer text-sm font-semibold">Correct the mission date</summary>
          <form action={moveDateAction} className="mt-2 flex flex-wrap items-end gap-2">
            <input type="hidden" name="date" value={date} />
            <div className="field"><label className="label" htmlFor="newDate">Correct date</label><input id="newDate" name="newDate" type="date" max={ctx.today} min={fromDbDate(op.startDate)} defaultValue={addDays(date, -1)} className="input w-auto" /></div>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" className="mt-1" /> Move this day&apos;s mission and every entry logged on {formatLongDate(date)} to the new date.</label>
            <SubmitButton className="btn btn-outline btn-sm">Move to this date</SubmitButton>
          </form>
          <p className="hint mt-1">Nothing is deleted. The day number is recalculated.{art ? " The article keeps its URL; a published version updates only when you update the published mission." : ""}</p>
        </details>
        <div className="mt-4 flex flex-wrap gap-2">
          <form action={completeDayAction}><input type="hidden" name="date" value={date} /><SubmitButton className="btn btn-primary">{completed ? "Re-capture today's stats" : "Complete the day"}</SubmitButton></form>
          {completed && <form action={reopenDayAction}><input type="hidden" name="date" value={date} /><SubmitButton className="btn btn-ghost">Reopen day</SubmitButton></form>}
        </div>
        <p className="hint mt-2">Completing a day is private and separate from publishing. You can complete without ever publishing.</p>
      </section>

      {/* 2 + 3. Choose public fields and write the log */}
      <section id="share" className={stepCls} aria-labelledby="s2">
        <div id="s2">{stepH(2, "Choose what goes public & write your log", !!art)}</div>
        {!completed && <p className="mt-2 text-sm">You can write and save your log now. Complete the day to generate the mission log article.</p>}
        {(
          <form action={saveDraftAction} className="mt-3 space-y-5">
            <input type="hidden" name="date" value={date} />
            <fieldset>
              <legend className="label">Statistics</legend>
              <p className="hint mb-2">Only checked items can appear publicly. Health, mood, journal and prayer entries are never shared automatically.</p>
              <div className="grid gap-1 sm:grid-cols-2">{mission.PUBLIC_STAT_KEYS.map((k) => (
                <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name="stats" value={k} defaultChecked={draft.stats.includes(k)} /> {mission.PUBLIC_STAT_LABELS[k]}</label>
              ))}</div>
            </fieldset>
            {day.foods.length > 0 && (
              <fieldset><legend className="label">Meals to show in “What I Ate”</legend>
                <div className="grid gap-1 sm:grid-cols-2">{day.foods.map((f) => (
                  <label key={f.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="mealIds" value={f.id} defaultChecked={draft.mealIds.includes(f.id)} /> {f.mealCategory}: {f.name}{f.source !== "MANUAL" ? " (estimate)" : ""}</label>
                ))}</div></fieldset>
            )}
            {day.photos.length > 0 && (
              <fieldset><legend className="label">Progress photos to publish</legend>
                <p className="hint mb-2">Published photos are re-encoded copies with location data removed. Unchecking later removes the public copy.</p>
                <div className="flex flex-wrap gap-3">{day.photos.map((p) => (
                  <label key={p.id} className="flex flex-col items-center gap-1 text-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={signedPrivateUrl(p.mediaId)} alt={`Private ${p.pose.toLowerCase()} progress photo`} className="h-28 w-auto border border-stone-300" />
                    <span><input type="checkbox" name="photoMediaIds" value={p.mediaId} defaultChecked={draft.photoMediaIds.includes(p.mediaId)} /> Publish</span>
                  </label>
                ))}</div></fieldset>
            )}
            {(day.moments.length > 0 || day.milestones.length > 0) && (
              <fieldset><legend className="label">Wins & milestones to share</legend>
                <div className="grid gap-1">{day.moments.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="momentIds" value={m.id} defaultChecked={draft.momentIds.includes(m.id)} /> {m.title}</label>
                ))}{day.milestones.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="milestoneIds" value={m.id} defaultChecked={draft.milestoneIds.includes(m.id)} /> 🏆 {m.title}</label>
                ))}</div></fieldset>
            )}
            <fieldset className="space-y-3">
              <legend className="label">Mission log</legend>
              {mission.LOG_FIELDS.map(([k, label, hint]) => {
                const long = !["title", "scriptureRef"].includes(k);
                return (
                  <div key={k} className="field">
                    <label className="label" htmlFor={`log-${k}`}>{label}</label>
                    {long ? <textarea id={`log-${k}`} name={`log.${k}`} defaultValue={draft.log[k] ?? ""} rows={k === "scriptureText" ? 2 : 3} className="input" />
                      : <input id={`log-${k}`} name={`log.${k}`} defaultValue={draft.log[k] ?? ""} className="input" maxLength={k === "title" ? 120 : 80} />}
                    {hint && <p className="hint">{hint}</p>}
                  </div>
                );
              })}
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <SubmitButton className="btn btn-outline">{isLive ? "Save private changes" : "Save draft"}</SubmitButton>
              {isLive && <a href="#public-changes" className="btn btn-ghost">Preview public changes ↓</a>}
              {completed && art?.status !== "PUBLISHED" && art?.status !== "SCHEDULED" && <SubmitButton className="btn btn-primary" name="generate" value="1">{art ? "Save & regenerate mission log" : "Save & generate mission log"}</SubmitButton>}
            </div>
            {isLive && <p className="hint">Saving keeps changes private. The public mission changes only when you choose <strong>Update published mission</strong> below.</p>}
            {art?.status === "SCHEDULED" && <p className="hint">The article is scheduled, so it isn&apos;t regenerated. Edit its text in the <Link className="underline" href={`/admin/articles/${art.id}`}>article editor</Link>; stat/photo selection changes apply when you approve again.</p>}
          </form>
        )}
      </section>

      {/* 4. Preview */}
      <section id="preview" className={stepCls} aria-labelledby="s3">
        <div id="s3">{stepH(3, "Preview exactly what will be public", !!approved)}</div>
        {!completed ? <p className="mt-2 text-sm">Complete the day first.</p> : (
          <div className="mt-3 space-y-3">
            <div className="border-2 border-dashed border-mission bg-bone p-4">
              <p className="eyebrow text-mission">Public preview · Day {dayNumber}</p>
              <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <P l="Weight" v={payload.weightGrams != null ? formatWeight(payload.weightGrams, wu) : null} />
                <P l="Calories" v={payload.stats.calories != null ? `${payload.stats.calories}${payload.stats.caloriesEstimated ? " (incl. estimates)" : ""}` : null} />
                <P l="Protein" v={payload.stats.proteinG != null ? `${payload.stats.proteinG} g` : null} />
                <P l="Water" v={payload.stats.waterMl != null ? formatVolume(Number(payload.stats.waterMl), ctx.prefs.volumeUnit) : null} />
                <P l="Steps" v={payload.stats.steps != null ? Number(payload.stats.steps).toLocaleString() : null} />
                <P l="Exercise" v={payload.stats.exerciseMinutes != null ? formatMinutes(Number(payload.stats.exerciseMinutes)) : null} />
                <P l="Sleep" v={payload.stats.sleepMinutes != null ? formatMinutes(Number(payload.stats.sleepMinutes)) : null} />
                <P l="Habits" v={payload.stats.habitsDue != null ? `${payload.stats.habitsDone}/${payload.stats.habitsDue}` : null} />
              </dl>
              {payload.meals.length > 0 && <p className="mt-2 text-sm"><strong>Meals:</strong> {payload.meals.map((m) => m.name).join(", ")}</p>}
              {payload.highlights.length > 0 && <p className="mt-1 text-sm"><strong>Wins:</strong> {payload.highlights.map((h) => h.title).join(" · ")}</p>}
              <p className="mt-1 text-sm"><strong>Photos:</strong> {payload.photoSourceIds.length || "none"}</p>
              <p className="hint mt-2">Items showing “—” will not be published.</p>
            </div>
            {art ? (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>Mission log: <strong>{art.title}</strong> <Badge tone="stone">{art.status.toLowerCase()}</Badge></span>
                <Link href={`/admin/articles/${art.id}/preview`} className="btn btn-outline btn-sm" target="_blank">Preview article</Link>
                <Link href={`/admin/articles/${art.id}`} className="btn btn-ghost btn-sm">Edit in editor</Link>
              </div>
            ) : <p className="text-sm">Generate the mission log in step 2 to preview the article.</p>}
          </div>
        )}
      </section>

      {/* Published: compare and update */}
      {isLive && art && (
        <section id="public-changes" className={stepCls} aria-labelledby="pc-h">
          <h2 id="pc-h" className="font-heading text-xl font-extrabold">Published mission: public changes</h2>
          <p className="mt-1 text-sm text-stone-700">What would change on the public site if you update now. Only items you chose to share are compared; private details never appear here.</p>
          {changes.length ? (
            <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm">
              <thead><tr className="border-b-2 border-charcoal"><th className="py-1 pr-2">Item</th><th className="py-1 pr-2">Public now</th><th className="py-1">After update</th></tr></thead>
              <tbody>{changes.map((c) => <tr key={c.label} className="border-b border-stone-200 align-top"><th scope="row" className="py-1 pr-2 font-semibold">{c.label}</th><td className="py-1 pr-2 text-stone-700 line-through decoration-stone-400">{c.before}</td><td className="py-1 font-semibold">{c.after}</td></tr>)}</tbody>
            </table></div>
          ) : <p className="mt-3 text-sm font-semibold">No public changes. The published mission matches your current selections.</p>}
          {canApprove && (
            <form action={updatePublishedAction} className="mt-4 space-y-2">
              <input type="hidden" name="date" value={date} />
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="refreshArticle" defaultChecked className="mt-1" /> Also refresh the article text from my mission log (the current article is saved in its revision history).</label>
              <label className="flex items-start gap-2 text-sm font-semibold"><input type="checkbox" name="confirm" className="mt-1" /> I reviewed these changes and approve updating the published mission.</label>
              <div className="flex flex-wrap gap-2">
                <SubmitButton className="btn btn-primary">Update published mission</SubmitButton>
                <Link href={`/admin/articles/${art.id}/preview`} className="btn btn-outline" target="_blank">Preview current article</Link>
              </div>
              <p className="hint">The article keeps its URL ({`/articles/${art.slug}`}) and original publish date. Newsletters that were already approved or sent keep their own copy and don&apos;t change.</p>
            </form>
          )}
          <form action={unpublishAction} className="mt-3"><input type="hidden" name="date" value={date} />
            <ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Unpublish this day? The public snapshot, published photos and the article will be hidden until you publish again at the same URL.">Unpublish mission</ConfirmButton></form>
        </section>
      )}

      {/* 5. Approve */}
      {!isLive && <section id="approve" className={stepCls} aria-labelledby="s4">
        <div id="s4">{stepH(4, "Approve & publish", isLive)}</div>
        {!canApprove ? <p className="mt-2 text-sm">Your account doesn&apos;t have publishing permission. Your day is saved privately.</p>
          : !completed || !art ? <p className="mt-2 text-sm">Complete the day and generate the mission log first.</p> : (
          <form action={approveAction} className="mt-3 space-y-3">
            <input type="hidden" name="date" value={date} />
            <fieldset className="space-y-1 text-sm"><legend className="label">When</legend>
              <label className="flex items-center gap-2"><input type="radio" name="mode" value="now" defaultChecked /> Publish now</label>
              <label className="flex flex-wrap items-center gap-2"><input type="radio" name="mode" value="schedule" /> Schedule for
                <input type="date" name="schedDate" aria-label="Schedule date" defaultValue={ctx.today} min={ctx.today} className="input w-auto py-1" />
                <input type="time" name="schedTime" aria-label="Schedule time" defaultValue="19:00" className="input w-auto py-1" />
                <span className="hint">({ctx.prefs.timezone})</span></label>
            </fieldset>
            <label className="flex items-start gap-2 text-sm font-semibold"><input type="checkbox" name="confirm" className="mt-1" /> I reviewed the preview and approve publishing these items publicly.</label>
            <SubmitButton className="btn btn-primary">{isLive ? "Approve changes & republish" : "Approve & publish"}</SubmitButton>
          </form>
        )}
      </section>}

      {/* 6. After publishing */}
      {art && (isLive || art.status === "SCHEDULED") && (
        <section id="published" className={stepCls} aria-labelledby="s5">
          <div id="s5">{stepH(5, isLive ? "It's live — share the mission" : "Scheduled", isLive)}</div>
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <code className="break-all bg-bone px-2 py-1 text-sm">{url}</code>
              <CopyButton text={url} label="Copy link" />
              {isLive && <a href={`/articles/${art.slug}`} target="_blank" className="btn btn-outline btn-sm">View</a>}
              <Link href="/progress" className="btn btn-ghost btn-sm" target="_blank">Public progress</Link>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/admin/newsletters/new?missionLog=${art.id}`} className="btn btn-outline btn-sm">Create newsletter draft from this log</Link>
              <Link href={`/admin/social?article=${art.id}`} className="btn btn-ghost btn-sm">Social graphics</Link>
            </div>
            <details><summary className="cursor-pointer text-sm font-semibold">Social captions</summary>
              <ul className="mt-2 space-y-3">{mission.socialCaptions(dayNumber, draft, url).map((c) => (
                <li key={c.label}><p className="label">{c.label}</p><pre className="whitespace-pre-wrap border border-stone-200 bg-white p-2 text-sm">{c.text}</pre><CopyButton text={c.text} label="Copy caption" /></li>
              ))}</ul></details>
            {!isLive && <form action={unpublishAction}><input type="hidden" name="date" value={date} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Cancel the scheduled publish and hide this day?">Cancel scheduled publish</ConfirmButton></form>}
          </div>
        </section>
      )}
      {published?.revokedAt && <p className="text-sm text-stone-700">This day was unpublished. Approve again above to republish at the same permanent URL.</p>}
    </div>
  );
}

function P({ l, v }: { l: string; v: string | null }) {
  return <div><dt className="text-xs font-bold uppercase text-stone-700">{l}</dt><dd className="font-semibold">{v ?? "—"}</dd></div>;
}
