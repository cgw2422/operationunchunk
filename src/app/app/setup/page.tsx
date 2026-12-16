import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { OperationForm } from "@/components/app/OperationForm";
import { unitLabels } from "@/lib/tracking/format";
import { fromDbDate, formatShortDate } from "@/shared/dates";
import { fromGrams, round, formatWeight } from "@/shared/units";
import { reactivateOperationAction } from "../actions";
import { Badge } from "@/components/ui";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata = { title: "Operation setup" };

export default async function SetupOperation({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const { new: isNew } = await searchParams;
  if (!isNew && ctx.operation) redirect(`/app/operations/${ctx.operation.id}`);
  const op = null as typeof ctx.operation;
  const wu = ctx.prefs.weightUnit;
  const ml2 = (ml: number | null) => (ml == null ? "" : String(Math.round(ctx.prefs.volumeUnit === "OZ" ? ml / 29.5735 : ml)));
  const d: Record<string, string> = op
    ? {
        name: op.name, startDate: fromDbDate(op.startDate), startWeight: String(round(fromGrams(op.startWeightGrams, wu), 1)), goalWeight: op.goalWeightGrams ? String(round(fromGrams(op.goalWeightGrams, wu), 1)) : "",
        goalCalories: op.goalCalories?.toString() ?? "", goalProteinG: op.goalProteinG?.toString() ?? "", goalWater: ml2(op.goalWaterMl), goalSteps: op.goalSteps?.toString() ?? "",
        goalSleepHours: op.goalSleepMinutes ? String(op.goalSleepMinutes / 60) : "", goalActiveMinutes: op.goalActiveMinutes?.toString() ?? "",
      }
    : { name: "Operation Unchunk", startDate: ctx.today };
  const all = await db.operation.findMany({ where: { userId: u.id }, orderBy: { startDate: "desc" } });
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-5xl">{op ? "Operation setup" : "Start an operation"}</h1>
        <p className="mt-1 text-sm text-stone-700">Units and time zone are in <Link className="font-semibold text-mission underline" href="/app/settings">Settings</Link> (currently {wu === "LB" ? "pounds" : "kilograms"}, {ctx.prefs.timezone}).</p>
      </div>
      <div className="panel p-5"><OperationForm d={d} id={op?.id} units={unitLabels(ctx.prefs)} today={ctx.today} /></div>
      {all.length > 0 && (
        <section className="panel p-5">
          <h2 className="font-heading text-lg font-extrabold">All operations</h2>
          <p className="text-sm text-stone-700">Starting a new operation keeps every entry — nothing is reset or deleted.</p>
          <ul className="mt-3 divide-y divide-stone-200">
            {all.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div><p className="font-semibold">{o.name} {o.status === "ACTIVE" ? <Badge tone="green">Active</Badge> : <Badge>{o.status.toLowerCase()}</Badge>}</p><p className="text-xs text-stone-700">Started {formatShortDate(fromDbDate(o.startDate))} at {formatWeight(o.startWeightGrams, wu)}{o.endDate ? ` · ended ${formatShortDate(fromDbDate(o.endDate))}` : ""}</p></div>
                {o.status !== "ACTIVE" && <form action={reactivateOperationAction}><input type="hidden" name="id" value={o.id} /><button className="btn btn-outline btn-sm">Make active</button></form>}
              </li>
            ))}
          </ul>
          {op && <Link href="/app/setup?new=1" className="btn btn-outline btn-sm mt-3">Start a new operation</Link>}
        </section>
      )}
    </div>
  );
}
