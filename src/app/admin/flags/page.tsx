import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { FEATURE_FLAGS } from "@/lib/settings";
import { AdminHeader, Flash } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { ConfirmButton } from "@/components/ui/client";
import { toggleFlagAction } from "../actions";

export const metadata = { title: "Feature flags" };
const LOCKED = new Set(["shop", "premium_membership"]);
export default async function Flags({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("settings.manage");
  const { msg } = await searchParams;
  const rows = new Map((await db.featureFlag.findMany()).map((f) => [f.key, f]));
  return (
    <div className="max-w-3xl">
      <AdminHeader title="Feature flags" description="Future features stay off until you're ready. Turning a flag on is logged." />
      <Flash msg={msg} />
      <ul className="space-y-3">{FEATURE_FLAGS.map((f) => { const on = rows.get(f.key)?.enabled ?? false; return (
        <li key={f.key} className="panel flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="font-mono text-sm font-bold">{f.key} <Badge tone={on ? "green" : "stone"}>{on ? "on" : "off"}</Badge>{LOCKED.has(f.key) && <Badge tone="dark">locked off</Badge>}</p><p className="text-sm text-stone-700">{f.description}</p></div>
          {!LOCKED.has(f.key) && rows.has(f.key) && <form action={toggleFlagAction}><input type="hidden" name="key" value={f.key} /><input type="hidden" name="enabled" value={on ? "0" : "1"} /><ConfirmButton className={on ? "btn btn-outline btn-sm" : "btn btn-primary btn-sm"} message={`Turn ${f.key} ${on ? "off" : "on"}?`}>{on ? "Turn off" : "Turn on"}</ConfirmButton></form>}
        </li>); })}</ul>
    </div>
  );
}
