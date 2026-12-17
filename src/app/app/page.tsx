import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext, enabled } from "@/lib/tracking/context";
import { gatherDay, latestWeight, weightHistory } from "@/lib/tracking/day";
import { scriptureOfTheDay } from "@/lib/faith";
import { db } from "@/lib/db";
import { addDays, dbDate, formatLongDate, fromDbDate } from "@/shared/dates";
import { progressSummary, rollingAverage } from "@/shared/calculations";
import { formatWeight, formatVolume, formatMinutes, fromGrams, round, weightLabel } from "@/shared/units";
import { ProgressBar, Badge, EmptyState } from "@/components/ui";
import { WeightChart } from "@/components/charts/WeightChart";
import { WaterButtons } from "@/components/app/WaterButtons";
import { HabitCheck } from "@/components/app/HabitCheck";
import { DEFAULT_WIDGETS } from "@/shared/widgets";
import { latestReadings, readingWhen } from "@/lib/tracking/metrics";
import { activeFast, formatDuration } from "@/lib/tracking/fasting";
import { detectWeightMilestones } from "@/lib/tracking/milestones";
import { DASHBOARD_HEALTH, METRICS, formatMetric } from "@/shared/metrics";
import { bookmarkScriptureAction, operationStatusAction } from "./actions";

export const metadata = { title: "Mission Control" };

export default async function Dashboard() {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const { prefs, today, operation: op } = ctx;
  if (!op) {
    return (
      <div className="mx-auto max-w-2xl">
        <p className="eyebrow text-mission">{formatLongDate(today)}</p>
        <h1 className="font-display mt-1 text-5xl">Start your operation</h1>
        <p className="mt-3 text-stone-700">Set your start date, starting weight and (optionally) a goal. You can change everything later, and starting a new operation never erases history.</p>
        <Link href="/app/setup" className="btn btn-primary mt-5">Set up my operation</Link>
      </div>
    );
  }
  const day = await gatherDay(u.id, today);
  const s = day.stats;
  const lw = await latestWeight(u.id);
  const sum = progressSummary(op.startWeightGrams, lw?.weightGrams ?? null, op.goalWeightGrams);
  const hist = await weightHistory(u.id, addDays(today, -29), today);
  const avg = rollingAverage(hist);
  const wu = prefs.weightUnit;
  const chart = hist.map((p, i) => ({ date: p.date, weight: round(fromGrams(p.grams, wu), 1), avg: round(fromGrams(avg[i].grams, wu), 1) }));
  const summary = await db.dailySummary.findUnique({ where: { userId_localDate: { userId: u.id, localDate: dbDate(today) } }, include: { article: { select: { status: true, slug: true } } } });
  const published = await db.publishedDay.findFirst({ where: { userId: u.id, localDate: dbDate(today), revokedAt: null } });
  const scripture = await scriptureOfTheDay(today);
  const bookmarked = scripture ? await db.scriptureBookmark.findFirst({ where: { userId: u.id, scriptureId: scripture.id } }) : null;
  const widgets = (prefs.dashboardWidgets.length ? prefs.dashboardWidgets : DEFAULT_WIDGETS).filter((w) => {
    const map: Record<string, string> = { weight: "weight", trend: "weight", water: "water", habits: "habits", scripture: "faith", reflection: "journal" };
    return !map[w] || enabled(prefs, map[w] as never);
  });
  const lost = sum.lostGrams != null ? round(fromGrams(sum.lostGrams, wu), 1) : null;
  const units = { weightUnit: wu, lengthUnit: prefs.lengthUnit, volumeUnit: prefs.volumeUnit };
  await detectWeightMilestones(u.id);
  const [latest, fast, milestones, receipts] = await Promise.all([
    latestReadings(u.id, prefs.heightCm),
    activeFast(u.id),
    db.milestone.findMany({ where: { userId: u.id, achievedOn: { not: null } }, orderBy: { achievedOn: "desc" }, take: 3, select: { id: true, title: true, achievedOn: true } }),
    db.syncReceipt.count({ where: { userId: u.id, kind: "checkin", createdAt: { gte: new Date(Date.now() - 36 * 3600_000) } } }),
  ]);
  const todayLogged = (Object.values(latest).filter((r) => r && r.localDate === today && r.metric !== "bmi")).map((r) => METRICS[r!.metric].label);
  const actions: [href: string, label: string, emoji: string][] = [
    ["/app/check-in", "Daily check-in", "✅"],
    ["/app/log/weight", "Weight", "⚖️"],
    ["/app/log/health?kind=BLOOD_PRESSURE", "Blood pressure", "❤️"],
    ["/app/log/health?kind=BLOOD_GLUCOSE", "Glucose", "🩸"],
    ["/app/log/health?kind=BLOOD_KETONES", "Ketones", "🧪"],
    ["/app/water", "Water", "💧"],
    ["/app/nutrition/add", "Food", "🍽️"],
    ["/app/log/sleep", "Sleep", "😴"],
    ["/app/photos#add", "Progress photo", "📸"],
    ["/app/journal/new", "Journal", "📝"],
    ["/app/fasting", fast ? "End fast" : "Start fast", "⏱️"],
  ];

  const W: Record<string, React.ReactNode> = {
    mission: (
      <section key="mission" className="canvas-dark p-5 text-bone" aria-labelledby="w-mission">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="w-mission" className="font-display text-3xl text-signal">Today&apos;s Mission</h2>
            <p className="mt-1 text-sm text-bone/85">
              {summary?.status === "COMPLETED" ? "✓ Completed" : "In progress"} · Public: {published ? <Badge tone="green">Published</Badge> : summary?.article?.status === "SCHEDULED" ? <Badge tone="orange">Scheduled</Badge> : <Badge tone="stone">Private</Badge>}
            </p>
          </div>
          <Link href="/app/mission" className="btn btn-primary">{summary?.status === "COMPLETED" ? "Review / publish" : "Complete Today's Mission"}</Link>
        </div>
      </section>
    ),
    trend: (
      <section key="trend" className="panel p-4" aria-labelledby="w-trend">
        <div className="flex items-center justify-between"><h2 id="w-trend" className="font-heading text-lg font-extrabold">Last 30 days</h2><Link href="/app/weight" className="text-sm font-semibold text-mission underline">All weight</Link></div>
        <div className="mt-2">{chart.length ? <WeightChart data={chart} unit={weightLabel(wu)} goal={op.goalWeightGrams ? round(fromGrams(op.goalWeightGrams, wu), 1) : null} height={200} /> : <p className="text-sm text-stone-700">Your trend will show here after a couple of weigh-ins.</p>}</div>
      </section>
    ),
    today: (
      <section key="today" className="panel p-4" aria-labelledby="w-today">
        <h2 id="w-today" className="font-heading text-lg font-extrabold">Today&apos;s numbers</h2>
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {enabled(prefs, "nutrition") && <Num href="/app/nutrition" label="Calories" value={s.calories ? s.calories.toLocaleString() : "—"} goal={op.goalCalories ? `of ${op.goalCalories.toLocaleString()}` : undefined} />}
          {enabled(prefs, "nutrition") && <Num href="/app/nutrition" label="Protein" value={s.proteinG ? `${Math.round(s.proteinG)} g` : "—"} goal={op.goalProteinG ? `of ${op.goalProteinG} g` : undefined} />}
          {enabled(prefs, "water") && <Num href="/app/water" label="Water" value={s.waterMl ? formatVolume(s.waterMl, prefs.volumeUnit) : "—"} goal={op.goalWaterMl ? `of ${formatVolume(op.goalWaterMl, prefs.volumeUnit)}` : undefined} />}
          {enabled(prefs, "activity") && <Num href="/app/e/activity" label="Steps" value={s.steps ? s.steps.toLocaleString() : "—"} goal={op.goalSteps ? `of ${op.goalSteps.toLocaleString()}` : undefined} />}
          {enabled(prefs, "workouts") && <Num href="/app/workouts" label="Exercise" value={s.exerciseMinutes ? formatMinutes(s.exerciseMinutes) : "—"} />}
          {enabled(prefs, "sleep") && <Num href="/app/e/sleep" label="Sleep" value={s.sleepMinutes ? formatMinutes(s.sleepMinutes) : "—"} />}
        </dl>
      </section>
    ),
    water: (
      <section key="water" className="panel p-4" aria-labelledby="w-water">
        <h2 id="w-water" className="font-heading text-lg font-extrabold">Water · {formatVolume(s.waterMl, prefs.volumeUnit)}</h2>
        <div className="mt-3"><WaterButtons presetsMl={prefs.waterPresetsMl} unit={prefs.volumeUnit} date={today} /></div>
      </section>
    ),
    habits: (
      <section key="habits" className="panel p-4" aria-labelledby="w-habits">
        <div className="flex items-center justify-between"><h2 id="w-habits" className="font-heading text-lg font-extrabold">Daily habits</h2><Link href="/app/habits" className="text-sm font-semibold text-mission underline">Manage</Link></div>
        {day.habits.length ? (
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">{day.habits.map((h) => <li key={h.id}><HabitCheck id={h.id} name={h.name} done={h.completions.length > 0} date={today} /></li>)}</ul>
        ) : (
          <p className="mt-2 text-sm text-stone-700">No habits yet. <Link href="/app/habits" className="font-semibold text-mission underline">Add a few</Link> — or skip this, it&apos;s optional.</p>
        )}
      </section>
    ),
    scripture: scripture && (
      <section key="scripture" className="canvas-green p-5 text-white" aria-labelledby="w-scripture">
        <h2 id="w-scripture" className="eyebrow text-signal">Scripture of the day</h2>
        <blockquote className="mt-2 font-heading text-lg font-bold italic leading-snug">“{scripture.text}”</blockquote>
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-sm font-bold uppercase tracking-wider">— {scripture.reference} KJV</p>
          <form action={bookmarkScriptureAction}><input type="hidden" name="scriptureId" value={scripture.id} /><button className="btn btn-sm btn-outline border-white/70 text-white" type="submit">{bookmarked ? "★ Saved" : "☆ Save"}</button></form>
        </div>
        {scripture.reflection && <p className="mt-2 text-sm text-white/90">{scripture.reflection}</p>}
      </section>
    ),
    reflection: (
      <section key="reflection" className="panel p-4" aria-labelledby="w-reflection">
        <h2 id="w-reflection" className="font-heading text-lg font-extrabold">Daily reflection</h2>
        {day.journals.length ? <p className="mt-2 text-sm">✓ {day.journals.length} journal entr{day.journals.length === 1 ? "y" : "ies"} today.</p> : <p className="mt-2 text-sm text-stone-700">What went well today? What is God teaching me?</p>}
        <Link href="/app/log/journal" className="btn btn-outline btn-sm mt-3">Write a reflection</Link>
      </section>
    ),
  };

  return (
    <div className="space-y-4">
      <section aria-labelledby="mc-title" className="canvas-dark rounded-xl p-4 text-bone sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="eyebrow !text-[0.7rem] text-signal">{formatLongDate(today)}</p>
            <h1 id="mc-title" className="font-display mt-1 text-5xl leading-none">Day {ctx.dayNumber && ctx.dayNumber > 0 ? ctx.dayNumber : "—"}</h1>
            <p className="mt-1 text-sm text-bone/80">{op.name}{ctx.dayNumber != null && ctx.dayNumber <= 0 ? ` · starts ${fromDbDate(op.startDate)}` : ""}</p>
          </div>
          <Link href={`/app/operations/${op.id}`} className="btn btn-ghost btn-sm text-bone">Edit operation</Link>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
          {([
            ["Start", formatWeight(op.startWeightGrams, wu)],
            ["Current", lw ? formatWeight(lw.weightGrams, wu) : "—"],
            ["Goal", op.goalWeightGrams ? formatWeight(op.goalWeightGrams, wu) : "—"],
            [lost != null && lost < 0 ? "Change" : "Lost", lost == null ? "—" : `${Math.abs(lost).toFixed(1)} ${weightLabel(wu)}`],
            ["To go", sum.remainingGrams != null ? formatWeight(sum.remainingGrams, wu) : "—"],
          ] as const).map(([l, v]) => (
            <div key={l} className="rounded-lg bg-white/10 px-2 py-2">
              <dt className="text-[0.66rem] font-bold uppercase tracking-wider text-bone/70">{l}</dt>
              <dd className="font-display text-2xl leading-tight sm:text-3xl">{v}</dd>
            </div>
          ))}
        </dl>
        {lw && <p className="mt-2 text-xs text-bone/70">Current weight from {fromDbDate(lw.localDate) === today ? "today" : formatLongDate(fromDbDate(lw.localDate))}.</p>}
        {sum.goalProgress != null && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-sm font-semibold"><span>Mission progress</span><span>{Math.round(sum.goalProgress * 100)}%{sum.percentChange != null && sum.percentChange < 0 ? ` · ${Math.abs(round(sum.percentChange, 1))}% of body weight` : ""}</span></div>
            <ProgressBar value={sum.goalProgress} label="Progress toward goal weight" />
          </div>
        )}
      </section>

      <section aria-labelledby="mc-checkin" className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 id="mc-checkin" className="font-heading text-lg font-extrabold">Today&apos;s check-in</h2>
          <p className="text-sm text-stone-700">{todayLogged.length ? `Logged today: ${todayLogged.join(", ")}.` : receipts ? "Checked in recently. Nothing measured yet today." : "Not checked in yet today."}</p>
        </div>
        <Link href="/app/check-in" className="btn btn-primary min-h-12">{todayLogged.length ? "Add more" : "Check in now"}</Link>
      </section>

      <section aria-labelledby="mc-actions">
        <h2 id="mc-actions" className="sr-only">Quick actions</h2>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {actions.map(([href, label, emoji]) => (
            <li key={href}><Link href={href} className="flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-lg border-2 border-charcoal bg-[#fffdf8] p-2 text-center text-xs font-bold hover:bg-bone-200"><span aria-hidden className="text-2xl">{emoji}</span>{label}</Link></li>
          ))}
        </ul>
        {fast && <p className="mt-2 text-sm text-stone-700">Fast in progress: {formatDuration(Date.now() - fast.startedAt.getTime())}. <Link href="/app/fasting" className="font-semibold text-mission underline">Details</Link></p>}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="mc-recent" className="panel p-4">
          <div className="flex items-center justify-between"><h2 id="mc-recent" className="font-heading text-lg font-extrabold">Recent measurements</h2><Link href="/app/progress" className="text-sm font-semibold text-mission underline">Charts</Link></div>
          <ul className="mt-2 divide-y divide-stone-200">
            {(["weight", ...DASHBOARD_HEALTH] as const).map((k) => { const r = latest[k]; return (
              <li key={k} className="flex items-baseline justify-between gap-2 py-1.5 text-sm">
                <span className="font-semibold">{METRICS[k].label}</span>
                {r ? <span className="text-right"><b>{formatMetric(k, r.value, units)}</b> <span className="block text-xs text-stone-700 sm:inline">{readingWhen(r, prefs.timezone, today)}</span></span> : <span className="text-stone-500">Not yet recorded</span>}
              </li>); })}
          </ul>
        </section>
        <section aria-labelledby="mc-ms" className="panel p-4">
          <div className="flex items-center justify-between"><h2 id="mc-ms" className="font-heading text-lg font-extrabold">Recent milestones</h2><Link href="/app/milestones" className="text-sm font-semibold text-mission underline">All</Link></div>
          {milestones.length ? (
            <ul className="mt-2 space-y-1.5">{milestones.map((m) => <li key={m.id} className="text-sm"><b>{m.title}</b> <span className="text-stone-700">· {formatLongDate(fromDbDate(m.achievedOn!))}</span></li>)}</ul>
          ) : <p className="mt-2 text-sm text-stone-700">Milestones appear here as your weigh-ins reach them.</p>}
        </section>
      </div>

      {op.status === "PAUSED" && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-2 border-signal bg-[#fff5e8] p-3 text-sm">
          <span><strong>Operation paused.</strong> You can still log anything; resume whenever you&apos;re ready.</span>
          <form action={operationStatusAction}><input type="hidden" name="id" value={op.id} /><input type="hidden" name="action" value="resume" /><input type="hidden" name="returnTo" value="/app" /><button className="btn btn-primary btn-sm">Resume operation</button></form>
        </div>
      )}
      {widgets.map((w) => W[w])}
      {!widgets.length && <EmptyState title="More widgets available">Turn widgets on in Settings.</EmptyState>}
      <p className="text-right"><Link href="/app/settings#widgets" className="text-sm font-semibold text-mission underline">Customize widgets</Link></p>
    </div>
  );
}

function Num({ label, value, goal, href }: { label: string; value: string; goal?: string; href: string }) {
  return (
    <Link href={href} className="block border border-stone-200 bg-bone px-3 py-2 hover:border-charcoal">
      <dt className="text-[0.68rem] font-bold uppercase tracking-wider text-stone-700">{label}</dt>
      <dd className="font-display text-2xl">{value}</dd>
      {goal && <dd className="text-xs text-stone-700">{goal}</dd>}
    </Link>
  );
}
