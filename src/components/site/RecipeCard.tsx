export interface RecipeData {
  servings?: number | null;
  prepMinutes?: number | null;
  cookMinutes?: number | null;
  ingredients?: string[];
  instructions?: string[];
  nutrition?: { calories?: number | null; proteinG?: number | null; carbsG?: number | null; fatG?: number | null } | null;
  notes?: string | null;
}

export function RecipeCard({ r }: { r: RecipeData }) {
  const n = r.nutrition ?? {};
  const meta: [string, string | null][] = [
    ["Servings", r.servings ? String(r.servings) : null],
    ["Prep", r.prepMinutes ? `${r.prepMinutes} min` : null],
    ["Cook", r.cookMinutes ? `${r.cookMinutes} min` : null],
    ["Calories / serving", n.calories != null ? String(n.calories) : null],
    ["Protein", n.proteinG != null ? `${n.proteinG} g` : null],
    ["Carbs", n.carbsG != null ? `${n.carbsG} g` : null],
    ["Fat", n.fatG != null ? `${n.fatG} g` : null],
  ];
  return (
    <section aria-labelledby="recipe-h" className="mb-10 border-2 border-charcoal bg-[#fffdf8]">
      <h2 id="recipe-h" className="canvas-green px-5 py-3 font-display text-3xl text-bone">The Recipe</h2>
      <dl className="grid grid-cols-2 gap-px border-b-2 border-charcoal bg-stone-200 sm:grid-cols-4">
        {meta.filter(([, v]) => v).map(([l, v]) => <div key={l} className="bg-[#fffdf8] p-3"><dt className="eyebrow !text-[0.66rem] text-stone-700">{l}</dt><dd className="font-display text-2xl">{v}</dd></div>)}
      </dl>
      <div className="grid gap-6 p-5 md:grid-cols-[2fr_3fr]">
        {!!r.ingredients?.length && <div><h3 className="font-heading text-lg font-extrabold">Ingredients</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-[0.95rem]">{r.ingredients.map((i, k) => <li key={k}>{i}</li>)}</ul></div>}
        {!!r.instructions?.length && <div><h3 className="font-heading text-lg font-extrabold">Instructions</h3><ol className="mt-2 list-decimal space-y-2 pl-5 text-[0.95rem]">{r.instructions.map((i, k) => <li key={k}>{i}</li>)}</ol></div>}
      </div>
      {r.notes && <p className="border-t border-stone-200 px-5 py-3 text-sm text-stone-700">{r.notes}</p>}
      {n.calories != null && <p className="px-5 pb-4 text-xs text-stone-700">Nutrition is an estimate per serving.</p>}
    </section>
  );
}
