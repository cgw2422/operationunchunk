import { z } from "zod";
import { db } from "../db";
import { dbDate, instantFromLocal, isLocalDate, localTimeOf, type LocalDate } from "@/shared/dates";
import { scaleNutrients } from "@/shared/calculations";
import { getTrackerContext } from "./context";
import { ValidationError } from "./fields";

const numOpt = z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().min(0).max(100000).nullable());

export const foodEntrySchema = z.object({
  date: z.string().refine(isLocalDate, "Invalid date"),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
  mealCategory: z.string().min(1).max(40),
  name: z.string().trim().min(1, "Food name is required").max(200),
  foodId: z.string().optional().or(z.literal("")),
  quantity: z.preprocess((v) => (v === "" || v == null ? 1 : Number(v)), z.number().positive("Quantity must be more than 0").max(1000)),
  servingSize: numOpt,
  servingUnit: z.string().max(30).optional().or(z.literal("")),
  calories: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int("Calories must be a whole number").min(0).max(20000).nullable()),
  proteinG: numOpt,
  carbsG: numOpt,
  fatG: numOpt,
  fiberG: numOpt,
  sugarG: numOpt,
  sodiumMg: numOpt,
  isEstimate: z.preprocess((v) => v === "on" || v === true, z.boolean()),
  notes: z.string().max(2000).optional().or(z.literal("")),
  saveToLibrary: z.preprocess((v) => v === "on" || v === true, z.boolean()),
  photoId: z.string().optional().or(z.literal("")),
});

export type FoodEntryInput = z.infer<typeof foodEntrySchema>;

function zodToValidation(e: z.ZodError): ValidationError {
  const errs: Record<string, string> = {};
  for (const i of e.issues) errs[String(i.path[0] ?? "_")] ??= i.message;
  return new ValidationError(errs);
}

export async function saveFoodEntry(userId: string, raw: Record<string, unknown>, id?: string | null) {
  const p = foodEntrySchema.safeParse(raw);
  if (!p.success) throw zodToValidation(p.error);
  const v = p.data;
  const ctx = await getTrackerContext(userId);
  if (v.date > ctx.today) throw new ValidationError({ date: "Entries can't be dated in the future." });
  let totals = { calories: v.calories, proteinG: v.proteinG ?? 0, carbsG: v.carbsG ?? 0, fatG: v.fatG ?? 0, fiberG: v.fiberG, sugarG: v.sugarG, sodiumMg: v.sodiumMg };
  let source: "MANUAL" | "ESTIMATE" = v.isEstimate ? "ESTIMATE" : "MANUAL";
  let foodId: string | null = null;
  if (v.foodId) {
    const f = await db.food.findFirst({ where: { id: v.foodId, userId } });
    if (!f) throw new ValidationError({ foodId: "Saved food not found." });
    foodId = f.id;
    if (v.calories == null) {
      totals = scaleNutrients(
        { calories: f.calories, proteinG: Number(f.proteinG), carbsG: Number(f.carbsG), fatG: Number(f.fatG), fiberG: f.fiberG == null ? null : Number(f.fiberG), sugarG: f.sugarG == null ? null : Number(f.sugarG), sodiumMg: f.sodiumMg },
        v.quantity,
      ) as typeof totals;
      if (f.source !== "MANUAL") source = "ESTIMATE";
    }
    await db.food.update({ where: { id: f.id }, data: { lastUsedAt: new Date() } });
  }
  if (totals.calories == null) throw new ValidationError({ calories: "Enter calories (an estimate is fine — tick 'estimate')." });
  if (v.photoId) {
    const ok = await db.mediaAsset.findFirst({ where: { id: v.photoId, ownerId: userId, visibility: "PRIVATE" } });
    if (!ok) throw new ValidationError({ photoId: "Photo not found." });
  }
  if (v.saveToLibrary && !foodId) {
    const per = scaleNutrients({ ...totals } as Record<string, number | null>, 1 / v.quantity);
    const f = await db.food.create({
      data: {
        userId, name: v.name, servingSize: v.servingSize ?? 1, servingUnit: v.servingUnit || "serving", calories: Math.round(Number(per.calories)),
        proteinG: per.proteinG ?? 0, carbsG: per.carbsG ?? 0, fatG: per.fatG ?? 0, fiberG: per.fiberG, sugarG: per.sugarG, sodiumMg: per.sodiumMg == null ? null : Math.round(Number(per.sodiumMg)),
        source, lastUsedAt: new Date(),
      },
    });
    foodId = f.id;
  }
  const time = v.time || localTimeOf(new Date(), ctx.prefs.timezone);
  const data = {
    localDate: dbDate(v.date), occurredAt: instantFromLocal(v.date, time, ctx.prefs.timezone), mealCategory: v.mealCategory, name: v.name, foodId,
    quantity: v.quantity, servingSize: v.servingSize, servingUnit: v.servingUnit || null,
    calories: Math.round(totals.calories), proteinG: totals.proteinG ?? 0, carbsG: totals.carbsG ?? 0, fatG: totals.fatG ?? 0, fiberG: totals.fiberG, sugarG: totals.sugarG,
    sodiumMg: totals.sodiumMg == null ? null : Math.round(totals.sodiumMg), source, notes: v.notes || null, photoId: v.photoId || null,
  };
  if (id) {
    const r = await db.foodEntry.updateMany({ where: { id, userId }, data });
    if (!r.count) throw new ValidationError({ _: "Entry not found." });
    return id;
  }
  return (await db.foodEntry.create({ data: { ...data, userId } })).id;
}

export async function quickLogFood(userId: string, foodId: string, date: LocalDate, mealCategory: string, quantity = 1) {
  return saveFoodEntry(userId, { date, mealCategory, name: (await db.food.findFirst({ where: { id: foodId, userId } }))?.name ?? "Food", foodId, quantity, calories: "" });
}

export async function deleteFoodEntry(userId: string, id: string) {
  return (await db.foodEntry.deleteMany({ where: { id, userId } })).count > 0;
}

export async function copyMeals(userId: string, from: LocalDate, to: LocalDate, mealCategory?: string) {
  const ctx = await getTrackerContext(userId);
  if (to > ctx.today) throw new ValidationError({ date: "Can't copy into the future." });
  const src = await db.foodEntry.findMany({ where: { userId, localDate: dbDate(from), ...(mealCategory ? { mealCategory } : {}) } });
  if (!src.length) throw new ValidationError({ _: "Nothing to copy from that day." });
  await db.foodEntry.createMany({
    data: src.map((e) => {
      const { id: _id, createdAt: _c, updatedAt: _u, localDate: _l, occurredAt, ...rest } = e;
      return { ...rest, localDate: dbDate(to), occurredAt: instantFromLocal(to, localTimeOf(occurredAt, ctx.prefs.timezone), ctx.prefs.timezone), photoId: null };
    }),
  });
  return src.length;
}

export async function saveMealTemplate(userId: string, name: string, date: LocalDate, mealCategory: string) {
  const entries = await db.foodEntry.findMany({ where: { userId, localDate: dbDate(date), mealCategory } });
  if (!entries.length) throw new ValidationError({ _: "That meal has no foods yet." });
  // Ensure each food exists in the library so the template can reference it.
  const items: { foodId: string; quantity: number }[] = [];
  for (const e of entries) {
    let foodId = e.foodId;
    if (!foodId) {
      const q = Number(e.quantity) || 1;
      const f = await db.food.create({
        data: { userId, name: e.name, servingSize: e.servingSize ?? 1, servingUnit: e.servingUnit ?? "serving", calories: Math.round(e.calories / q), proteinG: Number(e.proteinG) / q, carbsG: Number(e.carbsG) / q, fatG: Number(e.fatG) / q, source: e.source },
      });
      foodId = f.id;
    }
    items.push({ foodId, quantity: Number(e.quantity) || 1 });
  }
  return db.mealTemplate.create({ data: { userId, name: name.trim().slice(0, 100) || mealCategory, mealCategory, items: { create: items } } });
}

export async function logMealTemplate(userId: string, templateId: string, date: LocalDate, mealCategory?: string) {
  const t = await db.mealTemplate.findFirst({ where: { id: templateId, userId }, include: { items: { include: { food: true } } } });
  if (!t) throw new ValidationError({ _: "Template not found." });
  for (const it of t.items) await saveFoodEntry(userId, { date, mealCategory: mealCategory || t.mealCategory || "Snacks", name: it.food.name, foodId: it.foodId, quantity: Number(it.quantity), calories: "" });
  return t.items.length;
}

export const savedFoodSchema = z.object({
  name: z.string().trim().min(1).max(200),
  brand: z.string().max(100).optional().or(z.literal("")),
  servingSize: z.preprocess((v) => (v === "" || v == null ? 1 : Number(v)), z.number().positive().max(10000)),
  servingUnit: z.string().min(1).max(30).default("serving"),
  calories: z.preprocess((v) => Number(v), z.number().int().min(0).max(20000)),
  proteinG: numOpt, carbsG: numOpt, fatG: numOpt, fiberG: numOpt, sugarG: numOpt, sodiumMg: numOpt,
  isEstimate: z.preprocess((v) => v === "on" || v === true, z.boolean()),
  isFavorite: z.preprocess((v) => v === "on" || v === true, z.boolean()),
});

export async function saveFood(userId: string, raw: Record<string, unknown>, id?: string | null) {
  const p = savedFoodSchema.safeParse(raw);
  if (!p.success) throw zodToValidation(p.error);
  const v = p.data;
  const data = {
    name: v.name, brand: v.brand || null, servingSize: v.servingSize, servingUnit: v.servingUnit, calories: v.calories,
    proteinG: v.proteinG ?? 0, carbsG: v.carbsG ?? 0, fatG: v.fatG ?? 0, fiberG: v.fiberG, sugarG: v.sugarG, sodiumMg: v.sodiumMg == null ? null : Math.round(v.sodiumMg),
    source: v.isEstimate ? ("ESTIMATE" as const) : ("MANUAL" as const), isFavorite: v.isFavorite,
  };
  if (id) {
    if (!(await db.food.updateMany({ where: { id, userId }, data })).count) throw new ValidationError({ _: "Food not found." });
    return id;
  }
  return (await db.food.create({ data: { ...data, userId } })).id;
}

export async function toggleFavorite(userId: string, id: string) {
  const f = await db.food.findFirst({ where: { id, userId } });
  if (!f) return;
  await db.food.update({ where: { id }, data: { isFavorite: !f.isFavorite } });
}

// ── Recipes (personal) ──
export async function saveRecipe(userId: string, input: { name: string; description?: string; servings: number; prepMinutes?: number | null; cookMinutes?: number | null; instructions?: string; ingredients: { text: string; calories: number; proteinG: number; carbsG: number; fatG: number }[] }, id?: string | null) {
  if (!input.name.trim()) throw new ValidationError({ name: "Recipe name is required." });
  if (!(input.servings > 0)) throw new ValidationError({ servings: "Servings must be more than 0." });
  const data = { name: input.name.trim(), description: input.description || null, servings: input.servings, prepMinutes: input.prepMinutes ?? null, cookMinutes: input.cookMinutes ?? null, instructions: input.instructions || null };
  const ingredients = input.ingredients.filter((i) => i.text.trim()).map((i, idx) => ({ text: i.text.trim().slice(0, 300), calories: Math.round(i.calories || 0), proteinG: i.proteinG || 0, carbsG: i.carbsG || 0, fatG: i.fatG || 0, sortOrder: idx }));
  if (id) {
    const r = await db.recipe.findFirst({ where: { id, userId } });
    if (!r) throw new ValidationError({ _: "Recipe not found." });
    await db.$transaction([db.recipeIngredient.deleteMany({ where: { recipeId: id } }), db.recipe.update({ where: { id }, data: { ...data, ingredients: { create: ingredients } } })]);
    return id;
  }
  return (await db.recipe.create({ data: { ...data, userId, ingredients: { create: ingredients } } })).id;
}

export function recipePerServing(r: { servings: unknown; ingredients: { calories: number; proteinG: unknown; carbsG: unknown; fatG: unknown }[] }) {
  const s = Number(r.servings) || 1;
  const t = r.ingredients.reduce<{ calories: number; proteinG: number; carbsG: number; fatG: number }>((a, i) => ({ calories: a.calories + i.calories, proteinG: a.proteinG + Number(i.proteinG), carbsG: a.carbsG + Number(i.carbsG), fatG: a.fatG + Number(i.fatG) }), { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 });
  return { calories: Math.round(t.calories / s), proteinG: Math.round((t.proteinG / s) * 10) / 10, carbsG: Math.round((t.carbsG / s) * 10) / 10, fatG: Math.round((t.fatG / s) * 10) / 10 };
}

export async function logRecipe(userId: string, recipeId: string, date: LocalDate, mealCategory: string, servings: number) {
  const r = await db.recipe.findFirst({ where: { id: recipeId, userId }, include: { ingredients: true } });
  if (!r) throw new ValidationError({ _: "Recipe not found." });
  const per = recipePerServing(r);
  const id = await saveFoodEntry(userId, { date, mealCategory, name: r.name, quantity: servings, servingUnit: "serving", calories: Math.round(per.calories * servings), proteinG: per.proteinG * servings, carbsG: per.carbsG * servings, fatG: per.fatG * servings });
  await db.foodEntry.update({ where: { id }, data: { recipeId: r.id } });
  return id;
}
