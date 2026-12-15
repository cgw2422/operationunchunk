import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Card, Flash } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { updatePublicMilestoneAction } from "../actions";

export const metadata = { title: "Public milestones" };
export default async function MilestonesAdmin({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("articles.publish");
  const { msg } = await searchParams;
  const ms = await db.publicMilestone.findMany({ orderBy: { achievedOn: "desc" } });
  return (
    <div className="space-y-4">
      <AdminHeader title="Public milestones" description="Milestones become public only when you approve them in Complete Today's Mission. Here you can edit the public wording or hide one." />
      <Flash msg={msg} />
      {ms.length === 0 && <p className="text-sm text-stone-700">No public milestones yet.</p>}
      {ms.map((m) => (
        <Card key={m.id} title={undefined}>
          <form action={updatePublicMilestoneAction} className="grid gap-2 sm:grid-cols-[2fr_3fr_auto] sm:items-end">
            <input type="hidden" name="id" value={m.id} />
            <div className="field"><label className="label" htmlFor={`t-${m.id}`}>Title · {m.achievedOn.toISOString().slice(0, 10)}</label><input id={`t-${m.id}`} name="title" defaultValue={m.title} className="input" /></div>
            <div className="field"><label className="label" htmlFor={`d-${m.id}`}>Description</label><input id={`d-${m.id}`} name="description" defaultValue={m.description ?? ""} className="input" /></div>
            <SubmitButton className="btn btn-outline btn-sm">Save</SubmitButton>
          </form>
          <form action={updatePublicMilestoneAction} className="mt-2 flex items-center gap-2"><input type="hidden" name="id" value={m.id} /><input type="hidden" name="action" value={m.revokedAt ? "restore" : "revoke"} /><Badge tone={m.revokedAt ? "stone" : "green"}>{m.revokedAt ? "hidden" : "public"}</Badge><SubmitButton className="btn btn-ghost btn-sm">{m.revokedAt ? "Show again" : "Hide from public"}</SubmitButton></form>
        </Card>
      ))}
    </div>
  );
}
