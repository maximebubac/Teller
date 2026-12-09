import { createHash } from "node:crypto";
import type { Recipe } from "@/lib/core/types";
import type { ProductLookup } from "@/lib/recipes/normalize";
import { inferDiet, inferKind } from "./classify";
import type { ExtractedRecipe } from "./extract";
import { parseIngredient } from "./ingredient-parser";
import { normalizeIngredient } from "./normalize";

/** Angenommene Portionen, wenn die Quelle keine nennt (häufigster Wert auf Rezeptseiten). */
export const DEFAULT_SERVINGS = 4;

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

/** Stabile ID: gleicher Link → gleiche ID. */
export function recipeIdFor(title: string, url: string): string {
  const hash = createHash("sha256").update(url).digest("hex").slice(0, 8);
  return `${slugify(title) || "rezept"}-${hash}`;
}

/** „Rote Linsen Dal mit Basmati-Reis“ → „Rote Linsen Dal“ */
export function shortTitleFor(title: string): string {
  const head = title.split(/\s+(?:mit|und|auf|in|à la)\s+|\s+[–—-]\s+|:\s*/i)[0].trim();
  const base = head.length >= 4 ? head : title;
  if (base.length <= 26) return base;
  const words = base.split(/\s+/);
  let out = "";
  for (const w of words) {
    if ((out + " " + w).trim().length > 24) break;
    out = (out + " " + w).trim();
  }
  return out ? `${out}…` : `${base.slice(0, 24)}…`;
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
