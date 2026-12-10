import { createHash } from "node:crypto";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { RECIPES } from "@/lib/mock/recipes";
import type { Db } from "./client";
import { getJobRun, writeJobRun } from "./feed-repo";
import { saveRecipe } from "./recipes-repo";
import { feedItems, recipeIngredients, recipes, recipeSteps } from "./schema";

export const BUILTIN_JOB = "builtin-recipes";

/** Fingerabdruck der mitgelieferten Sammlung – ändert sich mit jeder neuen App-Version der Rezepte. */
export function builtinFingerprint(): string {
  return createHash("sha256").update(JSON.stringify(RECIPES)).digest("hex").slice(0, 16);
}

/**
 * Hält die mitgelieferte Teller-Sammlung in der Datenbank aktuell:
 * fehlende Rezepte anlegen, geänderte ersetzen, entfernte (nicht importierte) löschen.
 * Importierte und KI-Rezepte bleiben unangetastet. Läuft nur, wenn sich die Sammlung geändert hat.
 */
export async function syncBuiltinRecipes(db: Db): Promise<boolean> {
  const fingerprint = builtinFingerprint();
  const last = await getJobRun(db, BUILTIN_JOB);
  if (last?.message === fingerprint) return false;

  const existing = await db
    .select({ id: recipes.id, createdAt: recipes.createdAt })
    .from(recipes)
    .where(eq(recipes.imported, false));
  const createdAtById = new Map(existing.map((r) => [r.id, r.createdAt]));

  const base = Date.UTC(2026, 0, 1);
  for (const [i, recipe] of RECIPES.entries()) {
    await saveRecipe(db, { ...recipe, status: "vollstaendig" }, createdAtById.get(recipe.id) ?? new Date(base + i));
  }

  const keep = RECIPES.map((r) => r.id);
  const obsolete = (
    await db
      .select({ id: recipes.id })
      .from(recipes)
      .where(and(eq(recipes.imported, false), notInArray(recipes.id, keep)))
  ).map((r) => r.id);
  if (obsolete.length > 0) {
    await db.batch([
      db.delete(feedItems).where(inArray(feedItems.recipeId, obsolete)),
      db.delete(recipeIngredients).where(inArray(recipeIngredients.recipeId, obsolete)),
      db.delete(recipeSteps).where(inArray(recipeSteps.recipeId, obsolete)),
      db.delete(recipes).where(inArray(recipes.id, obsolete)),
    ]);
  }

  await writeJobRun(db, {
    job: BUILTIN_JOB,
    ranOn: new Date().toISOString().slice(0, 10),
    ok: true,
    count: RECIPES.length,
    message: fingerprint,
  });
  return true;
}
