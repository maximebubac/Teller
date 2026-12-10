import { z } from "zod";
import { formatAmount } from "@/lib/core/format";
import type { Ingredient, Recipe } from "@/lib/core/types";
import { shortTitleFor } from "./build-title";
import { inferDiet, inferKind } from "./classify";
import { parseIngredient } from "./ingredient-parser";
import { normalizeIngredient, type ProductLookup } from "./normalize";

/**
 * Ergänzen und Korrigieren importierter Rezepte (z. B. fehlende Zutaten oder Schritte aus dem Video).
 * Alles, was der Nutzer speichert, gilt als bestätigt – vorgeschlagene Mengen verlieren ihre Markierung.
 * Ohne Server-Abhängigkeiten, damit der Editor dieselben Hilfsfunktionen nutzen kann.
 */

export const RecipeEditSchema = z.object({
  title: z.string().trim().min(1, "Bitte einen Titel angeben.").max(120),
  servings: z.number().positive().max(24),
  minutes: z.number().int().min(0).max(24 * 60),
  ingredients: z.array(z.string().trim().min(1).max(200)).max(60),
  steps: z.array(z.string().trim().min(1).max(2000)).max(40),
});
export type RecipeEdit = z.infer<typeof RecipeEditSchema>;

/** Zutat als bearbeitbare Zeile, z. B. „200 g Spaghetti, gekocht“ */
export function ingredientLine(ing: Ingredient): string {
  if (ing.raw && !ing.qtySuggested) return ing.raw;
  const amount =
    ing.amount === null
      ? ""
      : ing.amountMax != null && ing.amountMax > ing.amount
        ? `${formatAmount(ing.amount)}–${formatAmount(ing.amountMax)}`
        : formatAmount(ing.amount);
  const main = [amount, ing.unit, ing.name].filter(Boolean).join(" ");
  return ing.note ? `${main}, ${ing.note}` : main;
}

/** Textfeld → Zeilen (leere Zeilen, Aufzählungszeichen und Nummerierungen entfernt) */
export function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-•*–]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

export function completeStatus(recipe: Pick<Recipe, "ingredients" | "steps">): Recipe["status"] {
  return recipe.ingredients.length > 0 && recipe.steps.length > 0 && !recipe.ingredients.some((i) => i.qtySuggested)
    ? "vollstaendig"
    : "unvollstaendig";
}

/** Übernimmt die Änderungen; Zutaten werden neu gelesen und mit Produkten verknüpft. */
export function applyRecipeEdit(recipe: Recipe, edit: RecipeEdit, products: ProductLookup): Recipe {
  const ingredients = edit.ingredients.map((line) => normalizeIngredient(parseIngredient(line), products));
  const next: Recipe = {
    ...recipe,
    title: edit.title,
    shortTitle: shortTitleFor(edit.title),
    servings: edit.servings,
    minutes: edit.minutes,
    ingredients,
    steps: edit.steps,
    diet: inferDiet(ingredients),
    kind: inferKind(edit.title),
  };
  next.status = completeStatus(next);
  return next;
}

/** „Mengen passen“: Vorschläge der KI als bestätigt übernehmen. */
export function confirmSuggestions(recipe: Recipe): Recipe {
  const ingredients = recipe.ingredients.map((ing) => {
    const rest = { ...ing };
    delete rest.qtySuggested;
    return rest;
  });
  const next = { ...recipe, ingredients };
  next.status = completeStatus(next);
  return next;
}
