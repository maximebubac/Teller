import { createHash } from "node:crypto";
import type { Recipe } from "@/lib/core/types";
import type { ProductLookup } from "@/lib/recipes/normalize";
import { inferDiet, inferKind } from "./classify";
import type { ExtractedRecipe } from "./extract";
import { parseIngredient } from "./ingredient-parser";
import { normalizeIngredient } from "./normalize";
import { shortTitleFor, slugify } from "./build-title";

export { shortTitleFor, slugify };

/** Angenommene Portionen, wenn die Quelle keine nennt (häufigster Wert auf Rezeptseiten). */
export const DEFAULT_SERVINGS = 4;

/** Stabile ID: gleicher Link → gleiche ID. */
export function recipeIdFor(title: string, url: string): string {
  const hash = createHash("sha256").update(url).digest("hex").slice(0, 8);
  return `${slugify(title) || "rezept"}-${hash}`;
}

export function canonicalSourceUrl(url: string): string {
  const u = new URL(url);
  u.hash = "";
  for (const key of [...u.searchParams.keys()]) {
    if (/^(utm_|fbclid|gclid|mc_|ref$|igshid)/i.test(key)) u.searchParams.delete(key);
  }
  return u.toString();
}

export interface BuiltRecipe {
  recipe: Recipe;
  warnings: string[];
}

/** Macht aus einem extrahierten Rezept ein planbares Rezept (Zutaten geparst und verknüpft). */
export function buildRecipe(extracted: ExtractedRecipe, sourceUrl: string, products: ProductLookup): BuiltRecipe {
  const url = canonicalSourceUrl(sourceUrl);
  const warnings: string[] = [];
  const ingredients = extracted.ingredients.map((line) => normalizeIngredient(parseIngredient(line), products));

  if (!extracted.servings) warnings.push(`Portionen nicht angegeben – ${DEFAULT_SERVINGS} angenommen.`);
  if (ingredients.length === 0) warnings.push("Keine Zutaten gefunden – bitte ergänzen.");
  if (extracted.steps.length === 0) warnings.push("Keine Zubereitungsschritte gefunden.");
  const unmatched = ingredients.filter((i) => !i.pantry && !i.productId).length;
  if (unmatched > 0) {
    warnings.push(`${unmatched} ${unmatched === 1 ? "Zutat hat" : "Zutaten haben"} noch keinen Preis.`);
  }

  const recipe: Recipe = {
    id: recipeIdFor(extracted.title, url),
    title: extracted.title,
    shortTitle: shortTitleFor(extracted.title),
    minutes: extracted.minutes ?? 0,
    servings: extracted.servings ?? DEFAULT_SERVINGS,
    diet: inferDiet(ingredients, extracted.declaredDiet),
    kind: inferKind(extracted.title, extracted.category),
    source: {
      kind: "web",
      name: extracted.siteName,
      url,
      creator: extracted.author,
    },
    imageUrl: extracted.imageUrl,
    imported: true,
    status: ingredients.length > 0 && extracted.steps.length > 0 ? "vollstaendig" : "unvollstaendig",
    ingredients,
    steps: extracted.steps,
  };
  return { recipe, warnings };
}
