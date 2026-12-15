import { db } from "../db";
import type { SavedFood } from "@/components/app/FoodEntryForm";

export async function savedFoodsFor(userId: string): Promise<SavedFood[]> {
  const foods = await db.food.findMany({ where: { userId }, orderBy: [{ isFavorite: "desc" }, { lastUsedAt: { sort: "desc", nulls: "last" } }, { name: "asc" }], take: 500 });
  return foods.map((f) => ({ id: f.id, name: f.name, brand: f.brand, servingSize: Number(f.servingSize), servingUnit: f.servingUnit, calories: f.calories, proteinG: Number(f.proteinG), carbsG: Number(f.carbsG), fatG: Number(f.fatG), isEstimate: f.source !== "MANUAL" }));
}
