import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Card, Flash } from "@/components/admin/ui";
import { SubmitButton } from "@/components/ui/client";
import { saveScriptureAction } from "../actions";

export const metadata = { title: "Scripture library" };
export default async function ScriptureAdmin({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("articles.manage");
  const { msg } = await searchParams;
  const list = await db.scripture.findMany({ orderBy: { reference: "asc" } });
  const Form = ({ s }: { s?: (typeof list)[number] }) => (
    <form action={saveScriptureAction} className="grid gap-2 sm:grid-cols-[1fr_3fr]">
      {s && <input type="hidden" name="id" value={s.id} />}
      <div className="space-y-2"><div className="field"><label className="label" htmlFor={`r-${s?.id ?? "new"}`}>Reference</label><input id={`r-${s?.id ?? "new"}`} name="reference" defaultValue={s?.reference} required className="input" /></div><div className="field"><label className="label" htmlFor={`th-${s?.id ?? "new"}`}>Theme</label><input id={`th-${s?.id ?? "new"}`} name="theme" defaultValue={s?.theme ?? ""} className="input" /></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} /> In rotation</label></div>
      <div className="space-y-2"><div className="field"><label className="label" htmlFor={`x-${s?.id ?? "new"}`}>Text (KJV)</label><textarea id={`x-${s?.id ?? "new"}`} name="text" rows={2} defaultValue={s?.text} required className="input" /></div><div className="field"><label className="label" htmlFor={`rf-${s?.id ?? "new"}`}>Reflection (optional)</label><textarea id={`rf-${s?.id ?? "new"}`} name="reflection" rows={2} defaultValue={s?.reflection ?? ""} className="input" /></div><SubmitButton className="btn btn-outline btn-sm">{s ? "Save" : "Add scripture"}</SubmitButton></div>
    </form>
  );
  return (
    <div className="space-y-4">
      <AdminHeader title="Scripture library" description="The Scripture of the Day rotates through active verses. All scripture is King James Version — please verify text against a KJV Bible." />
      <Flash msg={msg} />
      <Card title="Add a verse"><Form /></Card>
      {list.map((s) => <details key={s.id} className="panel p-3"><summary className="cursor-pointer text-sm"><strong>{s.reference}</strong> {!s.active && "(not in rotation)"} — <span className="text-stone-700">{s.text.slice(0, 90)}…</span></summary><div className="mt-3"><Form s={s} /></div></details>)}
    </div>
  );
}
