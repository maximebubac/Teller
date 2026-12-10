import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Diet, Ingredient, Recipe } from "@/lib/core/types";
import type { Db } from "./client";
import { recipeIngredients, recipeSteps, recipes } from "./schema";

type RecipeRow = typeof recipes.$inferSelect;
type IngredientRow = typeof recipeIngredients.$inferSelect;

function toIngredient(row: IngredientRow): Ingredient {
  const ing: Ingredient = { amount: row.amount, unit: row.unit, name: row.name, baseQty: row.baseQty };
  if (row.amountMax !== null) ing.amountMax = row.amountMax;
  if (row.productId) ing.productId = row.productId;
  if (row.pantry) ing.pantry = true;
  if (row.note) ing.note = row.note;
  if (row.raw) ing.raw = row.raw;
  if (row.matchConfidence !== null) ing.matchConfidence = row.matchConfidence;
  if (row.qtyEstimated) ing.qtyEstimated = true;
  if (row.qtySuggested) ing.qtySuggested = true;
  return ing;
}

function toRecipe(row: RecipeRow, ingredients: IngredientRow[], steps: { text: string }[]): Recipe {
  const recipe: Recipe = {
    id: row.id,
    title: row.title,
    shortTitle: row.shortTitle,
    minutes: row.minutes,
    servings: row.servings,
    diet: row.diet.filter((d): d is Diet => d === "vegetarisch" || d === "vegan"),
    kind: row.kind,
    source: { kind: row.sourceKind, name: row.sourceName, url: row.sourceUrl },
    status: row.status,
    ingredients: ingredients.map(toIngredient),
    steps: steps.map((s) => s.text),
  };
  if (row.creator) recipe.source.creator = row.creator;
  if (row.views !== null) recipe.source.views = row.views;
  if (row.badge) recipe.source.badge = row.badge;
  if (row.imageUrl) recipe.imageUrl = row.imageUrl;
  if (row.tint) recipe.tint = row.tint;
  if (row.viral) recipe.viral = true;
  if (row.imported) recipe.imported = true;
  if (row.sourceCaption) recipe.caption = row.sourceCaption;
  return recipe;
}

async function hydrate(db: Db, rows: RecipeRow[]): Promise<Recipe[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [ings, steps] = await Promise.all([
    db.select().from(recipeIngredients).where(inArray(recipeIngredients.recipeId, ids)).orderBy(asc(recipeIngredients.position)),
    db.select().from(recipeSteps).where(inArray(recipeSteps.recipeId, ids)).orderBy(asc(recipeSteps.position)),
  ]);
  return rows.map((row) =>
    toRecipe(
      row,
      ings.filter((i) => i.recipeId === row.id),
      steps.filter((s) => s.recipeId === row.id),
    ),
  );
}

/** Alle Rezepte: importierte zuerst (neueste oben), dann mitgelieferte. */
export async function listRecipes(db: Db): Promise<Recipe[]> {
  const rows = await db.select().from(recipes).orderBy(desc(recipes.imported), desc(recipes.createdAt), asc(recipes.title));
  return hydrate(db, rows);
}

export async function getRecipe(db: Db, id: string): Promise<Recipe | null> {
  const rows = await db.select().from(recipes).where(eq(recipes.id, id)).limit(1);
  return (await hydrate(db, rows))[0] ?? null;
}

export async function findImportedBySourceUrl(db: Db, url: string): Promise<Recipe | null> {
  const rows = await db
    .select()
    .from(recipes)
    .where(and(eq(recipes.sourceUrl, url), eq(recipes.imported, true)))
    .limit(1);
  return (await hydrate(db, rows))[0] ?? null;
}

/** Speichert ein Rezept samt Zutaten und Schritten atomar (ersetzt eine vorhandene Fassung). */
export async function saveRecipe(db: Db, recipe: Recipe, createdAt = new Date()): Promise<void> {
  const row: typeof recipes.$inferInsert = {
    id: recipe.id,
    title: recipe.title,
    shortTitle: recipe.shortTitle,
    minutes: recipe.minutes,
    servings: recipe.servings,
    diet: recipe.diet,
    kind: recipe.kind,
    status: recipe.status ?? "vollstaendig",
    sourceKind: recipe.source.kind,
    sourceName: recipe.source.name,
    sourceUrl: recipe.source.url,
    creator: recipe.source.creator ?? null,
    views: recipe.source.views ?? null,
    badge: recipe.source.badge ?? null,
    imageUrl: recipe.imageUrl ?? null,
    tint: recipe.tint ?? null,
    viral: Boolean(recipe.viral),
    imported: Boolean(recipe.imported),
    sourceCaption: recipe.caption ?? null,
    createdAt,
  };
  const ingredientRows = recipe.ingredients.map((ing, position) => ({
    recipeId: recipe.id,
    position,
    raw: ing.raw ?? null,
    amount: ing.amount,
    amountMax: ing.amountMax ?? null,
    unit: ing.unit,
    name: ing.name,
    note: ing.note ?? null,
    productId: ing.productId ?? null,
    baseQty: ing.baseQty,
    pantry: Boolean(ing.pantry),
    matchConfidence: ing.matchConfidence ?? null,
    qtyEstimated: Boolean(ing.qtyEstimated),
    qtySuggested: Boolean(ing.qtySuggested),
  }));
  const stepRows = recipe.steps.map((text, position) => ({ recipeId: recipe.id, position, text }));

  // batch() läuft in libSQL als eine Transaktion
  await db.batch([
    // Kinder explizit löschen – unabhängig davon, ob Foreign-Key-Kaskaden aktiv sind
    db.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, recipe.id)),
    db.delete(recipeSteps).where(eq(recipeSteps.recipeId, recipe.id)),
    db.delete(recipes).where(eq(recipes.id, recipe.id)),
    db.insert(recipes).values(row),
    ...(ingredientRows.length ? [db.insert(recipeIngredients).values(ingredientRows)] : []),
    ...(stepRows.length ? [db.insert(recipeSteps).values(stepRows)] : []),
  ]);
}

/** Löscht nur importierte Rezepte; mitgelieferte bleiben. */
export async function deleteImportedRecipe(db: Db, id: string): Promise<boolean> {
  const existing = await db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.id, id), eq(recipes.imported, true)))
    .limit(1);
  if (existing.length === 0) return false;
  await db.batch([
    db.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, id)),
    db.delete(recipeSteps).where(eq(recipeSteps.recipeId, id)),
    db.delete(recipes).where(eq(recipes.id, id)),
  ]);
  return true;
}

/** Speichert Änderungen an einem importierten Rezept; Reihenfolge (Importzeitpunkt) bleibt erhalten. */
export async function updateImportedRecipe(db: Db, recipe: Recipe): Promise<boolean> {
  const [row] = await db
    .select({ createdAt: recipes.createdAt })
    .from(recipes)
    .where(and(eq(recipes.id, recipe.id), eq(recipes.imported, true)))
    .limit(1);
  if (!row) return false;
  await saveRecipe(db, { ...recipe, imported: true }, row.createdAt);
  return true;
}
