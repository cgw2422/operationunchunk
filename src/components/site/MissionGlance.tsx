import Link from "next/link";
import { getMissionAtAGlance } from "@/lib/public/progress";
import { formatWeight, round, fromGrams, weightLabel } from "@/shared/units";
import { formatShortDate } from "@/shared/dates";
import { ProgressBar } from "@/components/ui";

export async function MissionGlance({ variant = "home" }: { variant?: "home" | "page" }) {
  const m = await getMissionAtAGlance();
  if (!m) {
    return (
      <section aria-labelledby="glance-title" className="canvas-dark text-bone">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-6">
          <h2 id="glance-title" className="font-display text-3xl text-signal sm:text-4xl">Mission at a Glance</h2>
          <p className="mt-3 max-w-2xl text-bone/85">
            The operation is just getting started. Verified numbers will appear here as soon as the first progress update is published — no guesses, no made-up stats.
          </p>
          <Link href="/newsletter" className="btn btn-primary mt-5">Get updates by email</Link>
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
    tiles.push({ label: "Goal weight", value: formatWeight(m.goalGrams, u) });
  }
  tiles.push({ label: "Days into the operation", value: String(m.daysIn) });
  return (
    <section aria-labelledby="glance-title" className="canvas-dark text-bone">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="glance-title" className="font-display text-3xl text-signal sm:text-4xl">Mission at a Glance</h2>
          {m.lastUpdated && <p className="text-xs uppercase tracking-wider text-bone/70">Last updated {m.lastUpdated.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>}
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden border-2 border-bone/20 bg-bone/20 sm:grid-cols-3 lg:grid-cols-5">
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
          <p>Operation started {formatShortDate(m.startDate)}. Numbers come from published, approved updates only.</p>
          {variant === "home" && <Link href="/progress" className="font-bold uppercase tracking-wider text-signal hover:underline">See full progress →</Link>}
        </div>
      </div>
    </section>
  );
}
