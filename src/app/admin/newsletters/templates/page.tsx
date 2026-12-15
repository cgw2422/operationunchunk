import Link from "next/link";
import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Card, Flash, Table } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/ui/client";
import { BLOCK_MAP } from "@/shared/newsletter";
import { templateAdminAction, deleteReusableBlockAction } from "../actions";

export const metadata = { title: "Newsletter templates" };

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("newsletters.manage");
  const { msg } = await searchParams;
  const [templates, blocks] = await Promise.all([
    db.newsletterTemplate.findMany({ orderBy: [{ kind: "asc" }, { isDefault: "desc" }, { name: "asc" }] }),
    db.reusableBlock.findMany({ where: { scope: "newsletter" }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div className="space-y-6">
      <AdminHeader title="Templates & blocks" description="Templates are starting layouts for new issues. Save any issue's layout as a template from its Preview tab, and save single blocks for reuse from the block settings panel." back={{ href: "/admin/newsletters", label: "Issues" }} />
      <Flash msg={msg} />
      <Table head={["Template", "Kind", "Blocks", ""]}>
        {templates.map((t) => (
          <tr key={t.id}>
            <td className="px-3 py-2"><Link className="font-semibold hover:underline" href={t.kind === "welcome" ? "/admin/newsletters/welcome" : `/admin/newsletters/templates/${t.id}`}>{t.name}</Link> {t.isDefault && <Badge tone="green">default</Badge>}<div className="text-xs text-stone-700">{t.description}</div></td>
            <td className="px-3 py-2">{t.kind}</td>
            <td className="px-3 py-2">{Array.isArray(t.blocks) ? t.blocks.length : 0}</td>
            <td className="px-3 py-2">
              {t.kind === "issue" && (
                <div className="flex flex-wrap gap-1">
                  {!t.isDefault && <form action={templateAdminAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="op" value="default" /><SubmitButton className="btn btn-ghost btn-sm">Make default</SubmitButton></form>}
                  <form action={templateAdminAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="op" value="duplicate" /><SubmitButton className="btn btn-ghost btn-sm">Duplicate</SubmitButton></form>
                  {!t.isDefault && <form action={templateAdminAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="op" value="delete" /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message={`Delete template “${t.name}”?`}>Delete</ConfirmButton></form>}
                </div>
              )}
            </td>
          </tr>
        ))}
      </Table>
      <Card title="Reusable blocks">
        {blocks.length === 0 ? <p className="text-sm text-stone-700">None yet. In the designer, select a block and choose “Save block for reuse”.</p> : (
          <ul className="divide-y divide-stone-200 text-sm">{blocks.map((b) => {
            const type = (b.block as { type?: string })?.type ?? "";
            return <li key={b.id} className="flex items-center gap-2 py-2"><span className="flex-1"><strong>{b.name}</strong> <span className="text-stone-700">· {BLOCK_MAP[type]?.label ?? type}</span></span><form action={deleteReusableBlockAction}><input type="hidden" name="id" value={b.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message={`Delete “${b.name}”?`}>Delete</ConfirmButton></form></li>;
          })}</ul>
        )}
      </Card>
    </div>
  );
}
