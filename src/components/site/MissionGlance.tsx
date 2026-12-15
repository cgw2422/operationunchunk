import Link from "next/link";
import { getMissionAtAGlance } from "@/lib/public/progress";
import { formatWeight, round, fromGrams, weightLabel } from "@/shared/units";
import { formatShortDate } from "@/shared/dates";
import { ProgressBar } from "@/components/ui";
import { BrandImage } from "@/components/brand/BrandImage";
import { getSettings } from "@/lib/settings";

const LG_COLS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" };

export async function MissionGlance({ variant = "home" }: { variant?: "home" | "page" }) {
  if (variant === "home") return <GlanceBar />;
  const [m, s] = await Promise.all([getMissionAtAGlance(), getSettings()]);
  const empty = s.homepage.glanceEmpty;
  const joinLabel = s.homepage.joinCta;
  if (!m) {
    return (
      <section aria-labelledby="glance-title" className="canvas-dark text-bone">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-6">
          <h2 id="glance-title" className="font-display text-3xl text-signal sm:text-4xl">Mission at a Glance</h2>
          <p className="mt-3 max-w-2xl text-lg text-bone/90">{empty}</p>
          <Link href="/newsletter#join" className="btn btn-primary mt-5">{joinLabel}</Link>
        </div>
      </section>
    );
  }
  const u = m.weightUnit;
  const lost = m.lostGrams != null ? round(fromGrams(m.lostGrams, u), 1) : null;
  const tiles: { label: string; value: string; accent?: boolean }[] = [];
  if (m.showWeights) {
    tiles.push({ label: "Starting weight", value: formatWeight(m.startGrams, u) });
    tiles.push({ label: "Current weight", value: formatWeight(m.currentGrams, u) });
    tiles.push({ label: lost != null && lost < 0 ? "Total change" : "Total lost", value: lost == null ? "—" : `${Math.abs(lost).toFixed(1)} ${weightLabel(u)}`, accent: true });
    if (m.avg7Grams != null) tiles.push({ label: "7-day average", value: formatWeight(m.avg7Grams, u) });
    if (m.goalGrams != null) tiles.push({ label: "Goal weight", value: formatWeight(m.goalGrams, u) });
  }
  tiles.push({ label: "Days into the mission", value: String(m.daysIn) });
  return (
    <section aria-labelledby="glance-title" className="canvas-dark text-bone">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="glance-title" className="font-display text-3xl text-signal sm:text-4xl">Mission at a Glance</h2>
          {m.lastUpdated && <p className="text-xs uppercase tracking-wider text-bone/70">Last updated {m.lastUpdated.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>}
        </div>
        <dl className={`mt-5 grid grid-cols-2 gap-px overflow-hidden border-2 border-bone/20 bg-bone/20 sm:grid-cols-3 ${LG_COLS[tiles.length] ?? "lg:grid-cols-6"}`}>
          {tiles.map((t) => (
            <div key={t.label} className={t.accent ? "bg-mission px-4 py-4" : "bg-charcoal px-4 py-4"}>
              <dt className="eyebrow !text-[0.66rem] text-bone/75">{t.label}</dt>
              <dd className="font-display mt-1 text-3xl sm:text-4xl">{t.value}</dd>
            </div>
          ))}
        </dl>
        {m.goalProgress != null && (
          <div className="mt-5">
            <div className="mb-1.5 flex justify-between text-sm">
              <span className="font-heading font-extrabold uppercase tracking-wider">Overall mission progress</span>
              <span className="font-display text-xl text-signal">{Math.round(m.goalProgress * 100)}%</span>
            </div>
            <ProgressBar value={m.goalProgress} label="Overall mission progress toward goal weight" />
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-bone/80">
          <p>Mission started {formatShortDate(m.startDate)}.</p>
          {variant !== "page" && <Link href="/progress" className="font-bold uppercase tracking-wider text-signal hover:underline">See full progress →</Link>}
        </div>
      </div>
    </section>
  );
}

/**
 * Homepage "Mission at a Glance" bar from the approved mockup: a cream plate overlapping the bottom of
 * the hero. Numbers come only from published updates (PublishedOperation/PublishedDay); until there is one,
 * the editable empty-state message is shown.
 */
async function GlanceBar() {
  const [m, s] = await Promise.all([getMissionAtAGlance(), getSettings()]);
  const title = (
    <div className="flex items-center gap-3 lg:pr-6">
      <BrandImage asset="mountain" height={44} alt="" className="shrink-0" />
      <h2 id="glance-title" className="font-display text-[1.7rem] leading-[0.9] text-mission sm:text-[1.9rem]">
        Mission <span className="lg:block">at a Glance</span>
      </h2>
    </div>
  );
  const shell = (children: React.ReactNode) => (
    <section aria-labelledby="glance-title" className="relative z-20 mx-auto -mt-10 max-w-[1240px] px-3 sm:-mt-14 sm:px-6">
      <div className="paper rounded-xl border border-stone-200 px-4 py-4 shadow-[0_10px_30px_-12px_rgba(32,35,30,.55)] sm:px-6 sm:py-5">{children}</div>
    </section>
  );
  if (!m) {
    return shell(
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-8">
        {title}
        <p className="flex-1 border-stone-200 text-[0.98rem] text-charcoal/85 lg:border-l lg:pl-8">
          {s.homepage.glanceEmpty}
        </p>
        <Link href="#join" className="btn btn-primary btn-sm shrink-0 self-start rounded-md lg:self-center">{s.homepage.joinCta}</Link>
      </div>,
    );
  }
  const u = m.weightUnit;
  const unit = weightLabel(u);
  const lost = m.lostGrams != null ? round(fromGrams(m.lostGrams, u), 1) : null;
  const stats: { label: string; value: string }[] = [];
  if (m.showWeights) {
    stats.push({ label: "Starting weight", value: formatWeight(m.startGrams, u) });
    stats.push({ label: "Current weight", value: formatWeight(m.currentGrams, u) });
    stats.push({ label: lost != null && lost < 0 ? "Total change" : "Total lost", value: lost == null ? "—" : `${Math.abs(lost).toFixed(1)} ${unit}` });
    if (m.goalGrams != null) stats.push({ label: "Goal weight", value: formatWeight(m.goalGrams, u) });
  } else {
    stats.push({ label: "Days into the operation", value: String(m.daysIn) });
  }
  const toGo = m.showWeights && m.startGrams != null && m.goalGrams != null ? Math.abs(round(fromGrams(m.startGrams - m.goalGrams, u), 1)) : null;
  return shell(
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-0">
      <div className="flex items-center justify-between gap-3">
        {title}
        <Link href="/progress" className="font-nav shrink-0 text-sm text-mission hover:underline lg:hidden">Full progress →</Link>
      </div>
      <dl className={`grid flex-[1.6] divide-x divide-stone ${stats.length >= 4 ? "grid-cols-4" : stats.length === 3 ? "grid-cols-3" : "grid-cols-1"} lg:border-l lg:border-stone`}>
        {stats.map((t) => (
          <div key={t.label} className="px-1.5 text-center sm:px-3">
            <dt className="font-nav text-[0.7rem] leading-tight text-charcoal/80 sm:text-[0.8rem]">{t.label}</dt>
            <dd className="font-heading mt-1 text-[1.05rem] font-extrabold leading-none tracking-tight min-[400px]:text-xl sm:text-[1.7rem]"><GlanceValue value={t.value} /></dd>
          </div>
        ))}
      </dl>
      {m.goalProgress != null && (
        <div className="flex-1 lg:border-l lg:border-stone lg:pl-6">
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <span className="font-nav text-sm sm:text-base">Mission progress</span>
            <span className="text-xs font-semibold text-charcoal/80 sm:text-sm">
              {lost != null && toGo != null ? `${Math.max(0, lost).toFixed(1)} ${unit} of ${toGo.toFixed(0)} ${unit} · ` : ""}
              <span className="font-bold text-charcoal">{(m.goalProgress * 100).toFixed(1)}%</span>
            </span>
          </div>
          <ProgressBar value={m.goalProgress} tone="mission" label="Overall mission progress toward goal weight" />
          <p className="mt-1.5 text-[0.7rem] text-stone-700">
            Day {m.daysIn}{m.lastUpdated ? ` · updated ${m.lastUpdated.toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}
          </p>
        </div>
      )}
    </div>,
  );
}

/** Number in the large face, unit smaller and kept on the same line ("280.0 lb"). */
function GlanceValue({ value }: { value: string }) {
  const m = /^(\S+)\s+(\S+)$/.exec(value);
  if (!m) return <>{value}</>;
  return <span className="whitespace-nowrap">{m[1]}<span className="ml-0.5 text-[0.6em] font-bold">{m[2]}</span></span>;
}
