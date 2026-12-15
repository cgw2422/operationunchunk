import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { recipePerServing } from "@/lib/tracking/nutrition";
import { RecipeEditor } from "@/components/app/RecipeEditor";
import { EmptyState } from "@/components/ui";

export const metadata = { title: "Recipes" };

export default async function RecipesPage() {
  const u = await requireTrackerPage();
  const recipes = await db.recipe.findMany({ where: { userId: u.id }, include: { ingredients: true }, orderBy: { name: "asc" } });
  return (
    <div className="space-y-5">
      <Link href="/app/nutrition" className="text-sm font-semibold text-mission underline">← Food diary</Link>
      <h1 className="font-display text-5xl">My recipes</h1>
      {recipes.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {recipes.map((r) => { const p = recipePerServing(r); return (
            <li key={r.id} className="panel p-4"><Link href={`/app/nutrition/recipes/${r.id}`} className="font-heading text-lg font-extrabold hover:text-mission">{r.name}</Link><p className="text-sm text-stone-700">{Number(r.servings)} servings · {p.calories} cal / {p.proteinG} g protein per serving</p></li>
          ); })}
        </ul>
      ) : <EmptyState title="No recipes yet">Build a recipe once, then log a serving in one tap. Publish favorites to the website from the admin Recipes section.</EmptyState>}
      <section className="panel p-4"><h2 className="font-heading text-lg font-extrabold">New recipe</h2><div className="mt-3"><RecipeEditor /></div></section>
    </div>
  );
}
