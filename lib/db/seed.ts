import { count } from "drizzle-orm";
import { RECIPES } from "@/lib/mock/recipes";
import type { Db } from "./client";
import { saveRecipe } from "./recipes-repo";
import { recipes } from "./schema";

/** Legt die mitgelieferten Beispielrezepte an, wenn die Datenbank noch leer ist. */
export async function seedIfEmpty(db: Db): Promise<boolean> {
  const [{ value }] = await db.select({ value: count() }).from(recipes);
  if (value > 0) return false;
  const base = Date.UTC(2026, 0, 1);
  for (const [i, recipe] of RECIPES.entries()) {
    await saveRecipe(db, { ...recipe, status: "vollstaendig" }, new Date(base + i));
  }
  return true;
}
