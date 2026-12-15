import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { SavedFoodForm } from "@/components/app/SavedFoodForm";
import { toggleFavoriteAction, deleteFoodAction, deleteTemplateAction } from "../../actions";
import { ConfirmButton } from "@/components/ui/client";
import { Badge, EmptyState } from "@/components/ui";

export const metadata = { title: "My foods" };

export default async function FoodsPage({ searchParams }: { searchParams: Promise<{ edit?: string; q?: string }> }) {
  const u = await requireTrackerPage();
  const sp = await searchParams;
  const foods = await db.food.findMany({ where: { userId: u.id, ...(sp.q ? { name: { contains: sp.q, mode: "insensitive" } } : {}) }, orderBy: [{ isFavorite: "desc" }, { name: "asc" }] });
  const editing = sp.edit ? foods.find((f) => f.id === sp.edit) : null;
  const templates = await db.mealTemplate.findMany({ where: { userId: u.id }, include: { items: { include: { food: true } } } });
  const s = (x: unknown) => (x == null ? "" : String(Number(x)));
  return (
    <div className="space-y-5">
      <Link href="/app/nutrition" className="text-sm font-semibold text-mission underline">← Food diary</Link>
      <h1 className="font-display text-5xl">My foods</h1>
      <section className="panel p-4">
        <h2 className="font-heading text-lg font-extrabold">{editing ? `Edit ${editing.name}` : "Add a food"}</h2>
        <div className="mt-3">
          <SavedFoodForm key={editing?.id ?? "new"} id={editing?.id} d={editing ? { name: editing.name, brand: editing.brand ?? "", servingSize: s(editing.servingSize), servingUnit: editing.servingUnit, calories: String(editing.calories), proteinG: s(editing.proteinG), carbsG: s(editing.carbsG), fatG: s(editing.fatG), fiberG: s(editing.fiberG), sugarG: s(editing.sugarG), sodiumMg: s(editing.sodiumMg), isFavorite: editing.isFavorite ? "on" : "", isEstimate: editing.source !== "MANUAL" ? "on" : "" } : {}} />
        </div>
      </section>
      <form className="flex gap-2"><label htmlFor="fq" className="sr-only">Search foods</label><input id="fq" name="q" defaultValue={sp.q} placeholder="Search my foods" className="input" /><button className="btn btn-outline">Search</button></form>
      {foods.length ? (
        <ul className="divide-y divide-stone-200 border-y border-stone-200 bg-[#fffdf8]">
          {foods.map((f) => (
            <li key={f.id} className="flex items-center gap-2 px-3 py-2">
              <form action={toggleFavoriteAction}><input type="hidden" name="id" value={f.id} /><button className="btn btn-ghost btn-sm" aria-label={f.isFavorite ? `Unfavorite ${f.name}` : `Favorite ${f.name}`} aria-pressed={f.isFavorite}>{f.isFavorite ? "★" : "☆"}</button></form>
              <div className="min-w-0 flex-1"><p className="font-semibold">{f.name} {f.source !== "MANUAL" && <Badge>Estimate</Badge>}</p><p className="text-xs text-stone-700">{Number(f.servingSize)} {f.servingUnit} · {f.calories} cal · P {Number(f.proteinG)} · C {Number(f.carbsG)} · F {Number(f.fatG)}</p></div>
              <Link href={`?edit=${f.id}`} className="btn btn-ghost btn-sm">Edit</Link>
              <form action={deleteFoodAction}><input type="hidden" name="id" value={f.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message={`Delete ${f.name} from your foods? Past diary entries stay.`}>Delete</ConfirmButton></form>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No saved foods yet">Tick “Save to my foods” when logging, or add one above.</EmptyState>}
      <section>
        <h2 className="font-heading text-lg font-extrabold">Meal templates</h2>
        {templates.length ? (
          <ul className="mt-2 divide-y divide-stone-200 border-y border-stone-200 bg-[#fffdf8]">
            {templates.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <div><p className="font-semibold">{t.name}</p><p className="text-xs text-stone-700">{t.items.map((i) => i.food.name).join(", ")}</p></div>
                <form action={deleteTemplateAction}><input type="hidden" name="id" value={t.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete this template?">Delete</ConfirmButton></form>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1 text-sm text-stone-700">Save any meal in your diary as a template to re-log it in one tap.</p>}
      </section>
    </div>
  );
}
