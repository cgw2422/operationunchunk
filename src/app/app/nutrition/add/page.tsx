import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { FoodEntryForm } from "@/components/app/FoodEntryForm";
import { savedFoodsFor } from "@/lib/tracking/foods";
import { fromDbDate, isLocalDate, localTimeOf } from "@/shared/dates";

export const metadata = { title: "Log food" };

export default async function AddFood({ searchParams }: { searchParams: Promise<{ date?: string; meal?: string; id?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const sp = await searchParams;
  const date = sp.date && isLocalDate(sp.date) ? sp.date : ctx.today;
  let defaults: Record<string, string> = sp.meal ? { mealCategory: sp.meal } : {};
  if (sp.id) {
    const e = await db.foodEntry.findFirst({ where: { id: sp.id, userId: u.id } });
    if (!e) notFound();
    const s = (x: unknown) => (x == null ? "" : String(Number(x)));
    defaults = { mealCategory: e.mealCategory, date: fromDbDate(e.localDate), time: localTimeOf(e.occurredAt, ctx.prefs.timezone), name: e.name, quantity: s(e.quantity), servingSize: s(e.servingSize), servingUnit: e.servingUnit ?? "", calories: String(e.calories), proteinG: s(e.proteinG), carbsG: s(e.carbsG), fatG: s(e.fatG), fiberG: s(e.fiberG), sugarG: s(e.sugarG), sodiumMg: s(e.sodiumMg), notes: e.notes ?? "", isEstimate: e.source !== "MANUAL" ? "on" : "" };
  }
  const meals = ctx.prefs.mealCategories.includes(defaults.mealCategory ?? "") || !defaults.mealCategory ? ctx.prefs.mealCategories : [...ctx.prefs.mealCategories, defaults.mealCategory];
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={`/app/nutrition?date=${defaults.date ?? date}`} className="text-sm font-semibold text-mission underline">← Back to food diary</Link>
      <h1 className="font-display mt-2 text-4xl">{sp.id ? "Edit food" : "Log food"}</h1>
      <div className="panel mt-4 p-4 sm:p-5">
        <FoodEntryForm meals={meals} foods={sp.id ? [] : await savedFoodsFor(u.id)} date={date} today={ctx.today} defaults={defaults} id={sp.id} returnTo={`/app/nutrition?date=${defaults.date ?? date}`} />
      </div>
      <p className="mt-3 text-xs text-stone-700">Barcode scanning, food databases and photo-based logging are planned for later. Manual entry always works.</p>
    </div>
  );
}
