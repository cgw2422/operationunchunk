import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { addDays, dbDate, isLocalDate, localTimeOf, eachDay, fromDbDate } from "@/shared/dates";
import { sumNutrients, macroSplit } from "@/shared/calculations";
import { DateNav } from "@/components/app/DateNav";
import { ProgressBar, Badge } from "@/components/ui";
import { ConfirmButton } from "@/components/ui/client";
import { deleteFoodEntryAction, quickFoodAction, logTemplateAction } from "../actions";
import { CopyMealsForm, SaveTemplateForm } from "@/components/app/NutritionForms";
import { signedPrivateUrl } from "@/lib/media";

export const metadata = { title: "Nutrition" };

export default async function NutritionPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const sp = await searchParams;
  const date = sp.date && isLocalDate(sp.date) && sp.date <= ctx.today ? sp.date : ctx.today;
  const entries = await db.foodEntry.findMany({ where: { userId: u.id, localDate: dbDate(date) }, orderBy: { occurredAt: "asc" } });
  const totals = sumNutrients(entries);
  const split = macroSplit(totals);
  const op = ctx.operation;
  const meals = [...ctx.prefs.mealCategories, ...[...new Set(entries.map((e) => e.mealCategory))].filter((m) => !ctx.prefs.mealCategories.includes(m))];
  const quick = await db.food.findMany({ where: { userId: u.id, OR: [{ isFavorite: true }, { lastUsedAt: { not: null } }] }, orderBy: [{ isFavorite: "desc" }, { lastUsedAt: "desc" }], take: 8 });
  const templates = await db.mealTemplate.findMany({ where: { userId: u.id }, include: { items: { include: { food: true } } }, orderBy: { name: "asc" } });
  const from = addDays(ctx.today, -6);
  const week = await db.foodEntry.groupBy({ by: ["localDate"], where: { userId: u.id, localDate: { gte: dbDate(from) } }, _sum: { calories: true, proteinG: true } });
  const weekDays = week.length;
  const weekAvgCal = weekDays ? Math.round(week.reduce((a, w) => a + (w._sum.calories ?? 0), 0) / weekDays) : null;
  const weekAvgP = weekDays ? Math.round(week.reduce((a, w) => a + Number(w._sum.proteinG ?? 0), 0) / weekDays) : null;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-5xl">Nutrition</h1>
        <div className="flex gap-2">
          <Link href="/app/nutrition/foods" className="btn btn-outline btn-sm">My foods</Link>
          <Link href="/app/nutrition/recipes" className="btn btn-outline btn-sm">Recipes</Link>
        </div>
      </div>
      <DateNav date={date} today={ctx.today} base="/app/nutrition" />
      <section className="panel grid gap-4 p-4 sm:grid-cols-[1fr_auto]">
        <div>
          <p className="font-display text-4xl">{totals.calories.toLocaleString()} <span className="text-lg text-stone-700">cal{op?.goalCalories ? ` / ${op.goalCalories.toLocaleString()}` : ""}</span></p>
          {op?.goalCalories ? <ProgressBar value={totals.calories / op.goalCalories} label="Calories toward daily goal" tone="mission" className="mt-2" /> : null}
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
            <div className="border border-stone-200 py-1.5"><dt className="text-xs font-bold uppercase text-stone-700">Protein</dt><dd className="font-bold">{Math.round(totals.proteinG)} g{op?.goalProteinG ? <span className="font-normal text-stone-700"> / {op.goalProteinG}</span> : ""}</dd><dd className="text-xs text-stone-700">{split.protein}%</dd></div>
            <div className="border border-stone-200 py-1.5"><dt className="text-xs font-bold uppercase text-stone-700">Carbs</dt><dd className="font-bold">{Math.round(totals.carbsG)} g</dd><dd className="text-xs text-stone-700">{split.carbs}%</dd></div>
            <div className="border border-stone-200 py-1.5"><dt className="text-xs font-bold uppercase text-stone-700">Fat</dt><dd className="font-bold">{Math.round(totals.fatG)} g</dd><dd className="text-xs text-stone-700">{split.fat}%</dd></div>
          </dl>
          {(totals.fiberG > 0 || totals.sodiumMg > 0) && <p className="mt-2 text-xs text-stone-700">Fiber {totals.fiberG} g · Sugar {totals.sugarG} g · Sodium {totals.sodiumMg} mg</p>}
          {entries.some((e) => e.source !== "MANUAL") && <p className="mt-1 text-xs text-stone-700">* Includes estimated values.</p>}
        </div>
        <div className="text-sm sm:w-48 sm:border-l sm:border-stone-200 sm:pl-4">
          <p className="font-bold">Last 7 days</p>
          <p>Avg calories: {weekAvgCal?.toLocaleString() ?? "—"}</p>
          <p>Avg protein: {weekAvgP != null ? `${weekAvgP} g` : "—"}</p>
          <p className="text-xs text-stone-700">({weekDays} day{weekDays === 1 ? "" : "s"} logged)</p>
          <Link href="/app/reports" className="mt-1 inline-block text-xs font-semibold text-mission underline">Monthly summary →</Link>
        </div>
      </section>
      <Link href={`/app/nutrition/add?date=${date}`} className="btn btn-primary w-full sm:w-auto">+ Log food</Link>
      {quick.length > 0 && (
        <section aria-labelledby="qf">
          <h2 id="qf" className="eyebrow text-mission">One-tap: favorites &amp; recent</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {quick.map((f) => (
              <li key={f.id}>
                <form action={quickFoodAction} className="flex">
                  <input type="hidden" name="foodId" value={f.id} /><input type="hidden" name="date" value={date} />
                  <select name="mealCategory" aria-label={`Meal for ${f.name}`} className="input !min-h-9 !w-24 !rounded-r-none !py-1 !text-xs" defaultValue={meals[0]}>{meals.map((m) => <option key={m}>{m}</option>)}</select>
                  <button type="submit" className="btn btn-sm btn-outline !rounded-l-none !border-l-0">{f.isFavorite ? "★ " : ""}{f.name} <span className="font-normal normal-case">({f.calories})</span></button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="space-y-4">
        {meals.map((m) => {
          const items = entries.filter((e) => e.mealCategory === m);
          const t = sumNutrients(items);
          return (
            <section key={m} className="panel" aria-labelledby={`meal-${m}`}>
              <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2">
                <h2 id={`meal-${m}`} className="font-heading font-extrabold">{m}</h2>
                <span className="text-sm text-stone-700">{t.calories} cal · {Math.round(t.proteinG)} g protein</span>
              </div>
              {items.length ? (
                <ul className="divide-y divide-stone-200">
                  {items.map((e) => (
                    <li key={e.id} className="flex items-start gap-3 px-4 py-2.5">
                      {e.photoId && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={signedPrivateUrl(e.photoId)} alt="" className="h-12 w-12 shrink-0 rounded-[3px] object-cover" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{e.name} {e.source !== "MANUAL" && <Badge>Estimate</Badge>}</p>
                        <p className="text-xs text-stone-700">{Number(e.quantity)} × {e.servingSize ? `${Number(e.servingSize)} ` : ""}{e.servingUnit ?? "serving"} · {e.calories} cal · P {Number(e.proteinG)} · C {Number(e.carbsG)} · F {Number(e.fatG)} · {localTimeOf(e.occurredAt, ctx.prefs.timezone)}</p>
                      </div>
                      <Link href={`/app/nutrition/add?id=${e.id}`} className="btn btn-ghost btn-sm">Edit</Link>
                      <form action={deleteFoodEntryAction}><input type="hidden" name="id" value={e.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete this food entry?">✕</ConfirmButton></form>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-3 text-sm text-stone-700">Nothing logged.</p>
              )}
              <div className="flex flex-wrap gap-2 border-t border-stone-200 px-4 py-2">
                <Link href={`/app/nutrition/add?date=${date}&meal=${encodeURIComponent(m)}`} className="btn btn-ghost btn-sm">+ Add to {m}</Link>
                {items.length > 0 && <SaveTemplateForm date={date} mealCategory={m} />}
                {templates.filter((t) => !t.mealCategory || t.mealCategory === m).map((t) => (
                  <form key={t.id} action={logTemplateAction}><input type="hidden" name="templateId" value={t.id} /><input type="hidden" name="date" value={date} /><input type="hidden" name="mealCategory" value={m} /><button className="btn btn-ghost btn-sm" type="submit">↺ {t.name}</button></form>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <section className="panel p-4">
        <h2 className="font-heading font-extrabold">Copy meals</h2>
        <CopyMealsForm to={date} defaultFrom={addDays(date, -1)} meals={meals} />
      </section>
      <p className="text-xs text-stone-700">This is a personal log, not medical or individualized nutrition advice. Talk with your doctor or a registered dietitian about what&apos;s right for you.</p>
    </div>
  );
}
