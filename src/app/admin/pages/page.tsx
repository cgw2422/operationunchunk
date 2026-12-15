import Link from "next/link";
import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Table } from "@/components/admin/ui";
import { Badge } from "@/components/ui";

export const metadata = { title: "Pages" };
export default async function Pages() {
  await requirePermissionPage("settings.manage");
  const pages = await db.page.findMany({ orderBy: { key: "asc" } });
  return (
    <div>
      <AdminHeader title="Pages" description="Edit My Journey, My Why, Contact and the legal pages. The homepage is edited in Site settings." />
      <Table head={["Page", "URL", "Status", "Updated"]}>
        {pages.map((p) => { const filled = (p.sections as { body?: string }[]).filter((s) => s.body && s.body.replace(/<[^>]+>/g, "").trim()).length; const total = (p.sections as unknown[]).length; return (
          <tr key={p.key}><td className="px-3 py-2"><Link className="font-semibold hover:underline" href={`/admin/pages/${p.key}`}>{p.title}</Link></td><td className="px-3 py-2 font-mono text-xs">/{p.key}</td><td className="px-3 py-2">{p.needsLegalReview ? <Badge tone="red">needs legal review</Badge> : <Badge tone="stone">{filled}/{total} sections written</Badge>}</td><td className="px-3 py-2 text-xs">{p.updatedAt.toLocaleDateString()}</td></tr>); })}
      </Table>
    </div>
  );
}
