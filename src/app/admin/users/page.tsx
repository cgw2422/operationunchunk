import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Card, Flash } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { createUserAction, updateUserRolesAction } from "../actions";

export const metadata = { title: "Users & roles" };
export default async function Users({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("users.manage");
  const { msg } = await searchParams;
  // Account metadata only. Admins never see other users' tracking, health or faith data.
  const [users, roles] = await Promise.all([
    db.user.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true, status: true, isFounder: true, mfaEnabled: true, lastLoginAt: true, roles: { select: { role: { select: { key: true } } } } } }),
    db.role.findMany({ orderBy: { name: "asc" } }),
  ]);
  const assignable = roles.filter((r) => r.key !== "founder");
  return (
    <div className="space-y-6">
      <AdminHeader title="Users & roles" description="Public registration is off. Accounts created here are for trusted helpers (editors). Admin roles don't grant access to anyone's private tracking data." />
      <Flash msg={msg} />
      <Card title="Roles">
        <ul className="grid gap-2 text-sm sm:grid-cols-2">{roles.map((r) => <li key={r.id}><strong>{r.name}</strong> — <span className="text-stone-700">{r.description}</span><div className="text-xs text-stone-700">{r.permissions.join(", ") || "no admin permissions"}</div></li>)}</ul>
      </Card>
      <Card title="Users">
        <ul className="divide-y divide-stone-200">{users.map((u) => (
          <li key={u.id} className="py-3">
            <p className="text-sm"><strong>{u.name}</strong> · {u.email} {u.isFounder && <Badge tone="orange">founder</Badge>} <Badge tone={u.status === "ACTIVE" ? "green" : "stone"}>{u.status.toLowerCase()}</Badge> {u.mfaEnabled ? <Badge tone="green">2FA</Badge> : <Badge tone="stone">no 2FA</Badge>} <span className="text-xs text-stone-700">Last sign-in: {u.lastLoginAt?.toLocaleString() ?? "never"}</span></p>
            {!u.isFounder && (
              <form action={updateUserRolesAction} className="mt-2 flex flex-wrap items-center gap-3 text-sm"><input type="hidden" name="id" value={u.id} />
                {assignable.map((r) => <label key={r.id} className="flex items-center gap-1"><input type="checkbox" name="roles" value={r.key} defaultChecked={u.roles.some((x) => x.role.key === r.key)} /> {r.name}</label>)}
                <label className="flex items-center gap-1"><span className="sr-only">Status</span><select name="status" defaultValue={u.status} className="input py-1"><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option></select></label>
                <SubmitButton className="btn btn-outline btn-sm">Update</SubmitButton>
              </form>
            )}
          </li>))}</ul>
      </Card>
      <Card title="Add a helper account">
        <form action={createUserAction} className="grid gap-3 sm:grid-cols-2">
          <div className="field"><label className="label" htmlFor="nu-n">Name</label><input id="nu-n" name="name" required className="input" /></div>
          <div className="field"><label className="label" htmlFor="nu-e">Email</label><input id="nu-e" name="email" type="email" required className="input" /></div>
          <div className="field"><label className="label" htmlFor="nu-p">Temporary password (12+ characters)</label><input id="nu-p" name="password" type="password" minLength={12} required autoComplete="new-password" className="input" /></div>
          <fieldset><legend className="label">Roles</legend><div className="flex flex-wrap gap-3 text-sm">{assignable.map((r) => <label key={r.id} className="flex items-center gap-1"><input type="checkbox" name="roles" value={r.key} defaultChecked={r.key === "content_editor"} /> {r.name}</label>)}</div></fieldset>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="adult" required /> I confirm this person is 18 or older.</label>
          <div><SubmitButton className="btn btn-primary btn-sm">Create account</SubmitButton></div>
        </form>
      </Card>
    </div>
  );
}
