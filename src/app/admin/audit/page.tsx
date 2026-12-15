import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Table } from "@/components/admin/ui";
import { Pagination } from "@/components/site/PageParts";

export const metadata = { title: "Audit log" };
export default async function Audit({ searchParams }: { searchParams: Promise<{ page?: string; action?: string }> }) {
  await requirePermissionPage("users.manage");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = sp.action ? { action: { startsWith: sp.action } } : {};
  const [rows, total] = await Promise.all([db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50, include: { actor: { select: { name: true } } } }), db.auditLog.count({ where })]);
  return (
    <div>
      <AdminHeader title="Audit log" description="Security and publishing events. Metadata never contains private tracking values." />
      <form className="mb-4 flex gap-2"><label htmlFor="af" className="sr-only">Filter by action</label><input id="af" name="action" defaultValue={sp.action} placeholder="e.g. mission., auth., article." className="input max-w-xs" /><button className="btn btn-dark">Filter</button></form>
      <Table head={["When", "Who", "Action", "Target", "Details"]}>
        {rows.map((r) => <tr key={r.id}><td className="whitespace-nowrap px-3 py-2 text-xs">{r.createdAt.toLocaleString()}</td><td className="px-3 py-2">{r.actor?.name ?? "system"}</td><td className="px-3 py-2 font-mono text-xs">{r.action}</td><td className="px-3 py-2 text-xs">{r.entityType} {r.entityId?.slice(0, 10)}</td><td className="max-w-sm truncate px-3 py-2 font-mono text-xs">{r.metadata ? JSON.stringify(r.metadata) : ""}</td></tr>)}
      </Table>
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / 50))} href={(p) => `/admin/audit?page=${p}${sp.action ? `&action=${encodeURIComponent(sp.action)}` : ""}`} />
    </div>
  );
}
