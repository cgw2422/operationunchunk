import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Card, Flash } from "@/components/admin/ui";
import { SubmitButton, ConfirmButton } from "@/components/ui/client";
import { saveCategoryAction, deleteCategoryAction, deleteTagAction } from "../actions";

export const metadata = { title: "Categories & tags" };

export default async function Categories({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("articles.manage");
  const { msg } = await searchParams;
  const [cats, tags] = await Promise.all([
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { articles: true } } } }),
    db.tag.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { articles: true } } } }),
  ]);
  return (
    <div className="space-y-6">
      <AdminHeader title="Categories & tags" />
      <Flash msg={msg} />
      <Card title="Categories">
        <ul className="divide-y divide-stone-200">
          {cats.map((c) => (
            <li key={c.id} className="py-3">
              <form action={saveCategoryAction} className="grid items-end gap-2 sm:grid-cols-[2fr_2fr_3fr_5rem_auto]">
                <input type="hidden" name="id" value={c.id} />
                <div className="field"><label className="label" htmlFor={`n-${c.id}`}>Name</label><input id={`n-${c.id}`} name="name" defaultValue={c.name} className="input" /></div>
                <div className="field"><label className="label" htmlFor={`s-${c.id}`}>Slug</label><input id={`s-${c.id}`} name="slug" defaultValue={c.slug} className="input" /></div>
                <div className="field"><label className="label" htmlFor={`d-${c.id}`}>Description</label><input id={`d-${c.id}`} name="description" defaultValue={c.description ?? ""} className="input" /></div>
                <div className="field"><label className="label" htmlFor={`o-${c.id}`}>Order</label><input id={`o-${c.id}`} name="sortOrder" type="number" defaultValue={c.sortOrder} className="input" /></div>
                <SubmitButton className="btn btn-outline btn-sm">Save</SubmitButton>
              </form>
              <form action={deleteCategoryAction} className="mt-1 text-xs"><input type="hidden" name="id" value={c.id} /><span className="text-stone-700">{c._count.articles} article(s) · </span><ConfirmButton className="text-danger underline" message={`Delete “${c.name}”?`}>Delete</ConfirmButton></form>
            </li>
          ))}
        </ul>
        <form action={saveCategoryAction} className="mt-4 flex flex-wrap items-end gap-2 border-t-2 border-charcoal pt-4">
          <div className="field"><label className="label" htmlFor="nc">New category</label><input id="nc" name="name" required className="input" /></div>
          <SubmitButton className="btn btn-primary btn-sm">Add category</SubmitButton>
        </form>
      </Card>
      <Card title="Tags">
        <p className="hint mb-2">Tags are created from the article editor.</p>
        <ul className="flex flex-wrap gap-2">{tags.map((t) => <li key={t.id} className="flex items-center gap-1 border border-stone-300 bg-white px-2 py-1 text-sm">#{t.name} <span className="text-stone-700">({t._count.articles})</span><form action={deleteTagAction}><input type="hidden" name="id" value={t.id} /><ConfirmButton className="px-1 text-danger" message={`Remove tag ${t.name}?`} aria-label={`Remove tag ${t.name}`}>✕</ConfirmButton></form></li>)}{!tags.length && <li className="text-sm text-stone-700">No tags yet.</li>}</ul>
      </Card>
    </div>
  );
}
