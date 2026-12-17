import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { canApprove } from "@/lib/mission";
import { detectWeightMilestones } from "@/lib/tracking/milestones";
import { formatLongDate, fromDbDate } from "@/shared/dates";
import { formatWeight } from "@/shared/units";
import { Badge } from "@/components/ui";
import { SubmitButton, ConfirmButton } from "@/components/ui/client";
import { savePersonalMilestoneAction, deleteMilestoneAction, milestonePublicAction } from "./actions";

export const metadata = { title: "Milestones" };

export default async function MilestonesPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const u = await requireTrackerPage("/app/milestones");
  const { msg } = await searchParams;
  await detectWeightMilestones(u.id);
  const ctx = await getTrackerContext(u.id);
  const wu = ctx.prefs.weightUnit;
  const all = await db.milestone.findMany({ where: { userId: u.id, ...(ctx.operation ? { OR: [{ operationId: ctx.operation.id }, { operationId: null }] } : {}) }, orderBy: [{ achievedOn: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }] });
  const pub = new Set((await db.publicMilestone.findMany({ where: { sourceId: { in: all.map((m) => m.id) }, revokedAt: null }, select: { sourceId: true } })).map((p) => p.sourceId));
  const mayPublish = canApprove(u);
  const auto = all.filter((m) => m.ruleKey);
  const personal = all.filter((m) => !m.ruleKey);
  const Row = ({ m }: { m: (typeof all)[number] }) => (
    <li className="panel p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{m.achievedOn ? "🏆" : "⛰️"} {m.title}{m.targetWeightGrams != null && !m.ruleKey && <span className="font-normal text-stone-700"> · {formatWeight(m.targetWeightGrams, wu)}</span>}</span>
        <span className="flex items-center gap-2">
          {m.achievedOn ? <span className="text-stone-700">{formatLongDate(fromDbDate(m.achievedOn))}</span> : <span className="text-stone-500">Not yet</span>}
          {pub.has(m.id) ? <Badge tone="orange">Public</Badge> : <Badge>Private</Badge>}
        </span>
      </div>
      {m.description && <p className="mt-1 text-stone-700">{m.description}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {m.achievedOn && (pub.has(m.id) || mayPublish) && (
          <form action={milestonePublicAction}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="public" value={pub.has(m.id) ? "0" : "1"} />
            <ConfirmButton className="btn btn-outline btn-sm" message={pub.has(m.id) ? "Remove this milestone from the public site?" : "Share this milestone (title, description and date) on the public site?"}>{pub.has(m.id) ? "Make private" : "Make public"}</ConfirmButton></form>
        )}
        {!m.ruleKey && <form action={deleteMilestoneAction}><input type="hidden" name="id" value={m.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete this milestone?">Delete</ConfirmButton></form>}
      </div>
    </li>
  );
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="font-display text-5xl">Milestones</h1>
        <p className="text-sm text-stone-700">🔒 Private by default. Weight milestones are dated automatically from the weigh-ins you record; they move if you correct a weigh-in.</p>
      </div>
      {msg && <p role="status" className="rounded-md border border-mission/30 bg-mission/10 px-3 py-2 text-sm font-semibold">{msg}</p>}
      <section aria-labelledby="auto">
        <h2 id="auto" className="font-heading text-lg font-extrabold">Weight milestones</h2>
        {auto.length ? <ul className="mt-2 space-y-2">{auto.map((m) => <Row key={m.id} m={m} />)}</ul> : <p className="mt-2 text-sm text-stone-700">Set your starting weight on your operation to see these.</p>}
      </section>
      <section aria-labelledby="personal">
        <h2 id="personal" className="font-heading text-lg font-extrabold">Personal milestones</h2>
        {personal.length ? <ul className="mt-2 space-y-2">{personal.map((m) => <Row key={m.id} m={m} />)}</ul> : <p className="mt-2 text-sm text-stone-700">A hike with the kids, a smaller belt notch, a doctor&apos;s visit that went well…</p>}
        <form action={savePersonalMilestoneAction} className="panel mt-3 grid gap-3 p-4">
          <h3 className="font-heading font-extrabold">Add a milestone</h3>
          <div className="field"><label className="label" htmlFor="m-t">Title</label><input id="m-t" name="title" required maxLength={120} className="input min-h-12" /></div>
          <div className="field"><label className="label" htmlFor="m-d">Description</label><input id="m-d" name="description" maxLength={500} className="input min-h-12" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="field"><label className="label" htmlFor="m-a">Achieved on</label><input id="m-a" name="achievedOn" type="date" max={ctx.today} className="input min-h-12" /><p className="hint">Blank = still ahead</p></div>
            <div className="field"><label className="label" htmlFor="m-w">Target weight ({wu === "LB" ? "lb" : "kg"})</label><input id="m-w" name="targetWeight" inputMode="decimal" className="input min-h-12" /><p className="hint">Optional; dated from weigh-ins</p></div>
          </div>
          <SubmitButton className="btn btn-primary min-h-12">Save milestone</SubmitButton>
        </form>
      </section>
    </div>
  );
}
