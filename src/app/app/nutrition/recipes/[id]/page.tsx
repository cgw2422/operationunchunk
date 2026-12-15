import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { recipePerServing } from "@/lib/tracking/nutrition";
import { RecipeEditor } from "@/components/app/RecipeEditor";
import { logRecipeAction, deleteRecipeAction } from "../../../actions";
import { ConfirmButton, SubmitButton } from "@/components/ui/client";

export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const r = await db.recipe.findFirst({ where: { id, userId: u.id }, include: { ingredients: { orderBy: { sortOrder: "asc" } } } });
  if (!r) notFound();
  const p = recipePerServing(r);
  return (
    <div className="space-y-5">
      <Link href="/app/nutrition/recipes" className="text-sm font-semibold text-mission underline">← Recipes</Link>
      <h1 className="font-display text-5xl">{r.name}</h1>
      <p className="text-stone-700">{p.calories} cal · {p.proteinG} g protein · {p.carbsG} g carbs · {p.fatG} g fat per serving</p>
      <form action={logRecipeAction} className="panel flex flex-wrap items-end gap-3 p-4">
        <input type="hidden" name="recipeId" value={r.id} />
        <div className="field"><label className="label" htmlFor="lr-s">Servings eaten</label><input id="lr-s" name="servings" type="number" step="0.25" min="0.25" defaultValue="1" className="input w-28" /></div>
        <div className="field"><label className="label" htmlFor="lr-m">Meal</label><select id="lr-m" name="mealCategory" className="input">{ctx.prefs.mealCategories.map((m) => <option key={m}>{m}</option>)}</select></div>
        <div className="field"><label className="label" htmlFor="lr-d">Date</label><input id="lr-d" name="date" type="date" defaultValue={ctx.today} max={ctx.today} className="input" /></div>
        <SubmitButton className="btn btn-primary">Log it</SubmitButton>
      </form>
      <section className="panel p-4"><h2 className="font-heading text-lg font-extrabold">Edit recipe</h2><div className="mt-3"><RecipeEditor id={r.id} initial={{ name: r.name, description: r.description ?? "", servings: Number(r.servings), prepMinutes: r.prepMinutes, cookMinutes: r.cookMinutes, instructions: r.instructions ?? "", ingredients: r.ingredients.map((i) => ({ text: i.text, calories: i.calories, proteinG: Number(i.proteinG), carbsG: Number(i.carbsG), fatG: Number(i.fatG) })) }} /></div></section>
      <form action={deleteRecipeAction}><input type="hidden" name="id" value={r.id} /><ConfirmButton className="btn btn-outline btn-sm text-danger" message="Delete this recipe?">Delete recipe</ConfirmButton></form>
    </div>
  );
}
