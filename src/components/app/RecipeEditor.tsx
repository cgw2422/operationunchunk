"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveRecipeAction } from "@/app/app/actions";

type Ing = { text: string; calories: number; proteinG: number; carbsG: number; fatG: number };

export function RecipeEditor({ initial, id }: { initial?: { name: string; description: string; servings: number; prepMinutes: number | null; cookMinutes: number | null; instructions: string; ingredients: Ing[] }; id?: string }) {
  const r = useRouter();
  const [v, setV] = useState(initial ?? { name: "", description: "", servings: 4, prepMinutes: null, cookMinutes: null, instructions: "", ingredients: [{ text: "", calories: 0, proteinG: 0, carbsG: 0, fatG: 0 }] });
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const tot = v.ingredients.reduce((a, i) => ({ c: a.c + (+i.calories || 0), p: a.p + (+i.proteinG || 0) }), { c: 0, p: 0 });
  const setIng = (idx: number, k: keyof Ing, val: string) => setV((o) => ({ ...o, ingredients: o.ingredients.map((x, j) => (j === idx ? { ...x, [k]: k === "text" ? val : Number(val) } : x)) }));
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        const res = await saveRecipeAction(v, id);
        setSaving(false);
        if (res.errors) setErr(Object.values(res.errors)[0]);
        else r.push(`/app/nutrition/recipes/${res.id}`);
      }}
    >
      <div className="field"><label className="label" htmlFor="rn">Recipe name</label><input id="rn" className="input" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
      <div className="field"><label className="label" htmlFor="rd">Description</label><textarea id="rd" className="input" rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></div>
      <div className="grid grid-cols-3 gap-3">
        <div className="field"><label className="label" htmlFor="rs">Servings</label><input id="rs" type="number" step="0.5" min="0.5" className="input" value={v.servings} onChange={(e) => setV({ ...v, servings: Number(e.target.value) })} /></div>
        <div className="field"><label className="label" htmlFor="rp">Prep (min)</label><input id="rp" type="number" min="0" className="input" value={v.prepMinutes ?? ""} onChange={(e) => setV({ ...v, prepMinutes: e.target.value ? Number(e.target.value) : null })} /></div>
        <div className="field"><label className="label" htmlFor="rc">Cook (min)</label><input id="rc" type="number" min="0" className="input" value={v.cookMinutes ?? ""} onChange={(e) => setV({ ...v, cookMinutes: e.target.value ? Number(e.target.value) : null })} /></div>
      </div>
      <fieldset>
        <legend className="label">Ingredients (with nutrition for the amount used)</legend>
        <div className="mt-2 space-y-2">
          {v.ingredients.map((i, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_repeat(4,4.5rem)_auto] items-center gap-1.5 text-sm max-sm:grid-cols-4">
              <input aria-label={`Ingredient ${idx + 1}`} className="input max-sm:col-span-4" placeholder="1 lb chicken breast" value={i.text} onChange={(e) => setIng(idx, "text", e.target.value)} />
              <input aria-label="Calories" className="input" type="number" min="0" placeholder="cal" value={i.calories || ""} onChange={(e) => setIng(idx, "calories", e.target.value)} />
              <input aria-label="Protein grams" className="input" type="number" step="0.1" min="0" placeholder="P" value={i.proteinG || ""} onChange={(e) => setIng(idx, "proteinG", e.target.value)} />
              <input aria-label="Carb grams" className="input" type="number" step="0.1" min="0" placeholder="C" value={i.carbsG || ""} onChange={(e) => setIng(idx, "carbsG", e.target.value)} />
              <input aria-label="Fat grams" className="input" type="number" step="0.1" min="0" placeholder="F" value={i.fatG || ""} onChange={(e) => setIng(idx, "fatG", e.target.value)} />
              <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove ingredient" onClick={() => setV({ ...v, ingredients: v.ingredients.filter((_, j) => j !== idx) })}>✕</button>
            </div>
          ))}
        </div>
        <button type="button" className="btn btn-outline btn-sm mt-2" onClick={() => setV({ ...v, ingredients: [...v.ingredients, { text: "", calories: 0, proteinG: 0, carbsG: 0, fatG: 0 }] })}>+ Ingredient</button>
        <p className="hint mt-2">Per serving: {Math.round(tot.c / (v.servings || 1))} cal · {Math.round((tot.p / (v.servings || 1)) * 10) / 10} g protein</p>
      </fieldset>
      <div className="field"><label className="label" htmlFor="ri">Instructions (one step per line)</label><textarea id="ri" className="input" rows={6} value={v.instructions} onChange={(e) => setV({ ...v, instructions: e.target.value })} /></div>
      {err && <p role="alert" className="error-text">{err}</p>}
      <button className="btn btn-primary justify-self-start" disabled={saving}>{saving ? "Saving…" : "Save recipe"}</button>
    </form>
  );
}
