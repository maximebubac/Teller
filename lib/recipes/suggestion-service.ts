import { createHash } from "node:crypto";
import type { Recipe } from "@/lib/core/types";
import type { StoreId } from "@/lib/core/stores";
import type { Db } from "@/lib/db/client";
import { getRecipe, listRecipes, saveRecipe } from "@/lib/db/recipes-repo";
import { currentOffers } from "@/lib/offers/service";
import { isUsable, NON_FOOD, type MatchedOffer } from "@/lib/offers/types";
import type { AiSuggestion, RecipeSuggester, SuggestionInput, SuggestionOffer } from "@/lib/ai/suggestions";
import { MAX_OFFERS_IN_PROMPT } from "@/lib/ai/suggestions";
import { inferDiet, inferKind } from "./classify";
import { recipeIdFor, shortTitleFor } from "./build";
import { completeStatus } from "./edit";
import { parseIngredient } from "./ingredient-parser";
import { normalizeIngredient, type ProductLookup } from "./normalize";
import { tintFor } from "./social-import";

/**
 * KI-Rezeptvorschläge zu den Angeboten der Woche.
 * Vorschläge werden erst gespeichert, wenn der Nutzer einen übernimmt.
 */

export const KI_SOURCE_NAME = "KI-Vorschlag";

export interface SuggestionRequest {
  plz: string;
  persons: number;
  diet: SuggestionInput["diet"];
  exclusions: string[];
  stores: StoreId[];
}

export interface SuggestionPreview {
  suggestion: AiSuggestion;
  /** Nicht gespeichertes Rezept – nur für Preis und Vorschau */
  recipe: Recipe;
}

/** Lebensmittel-Angebote der gewählten Läden, zugeordnete und stark reduzierte zuerst. */
export function offersForSuggestions(offers: readonly MatchedOffer[], stores: readonly StoreId[]): SuggestionOffer[] {
  const allowed = new Set(stores);
  const discount = (o: MatchedOffer) => (o.oldPriceCents ? 1 - o.priceCents / o.oldPriceCents : 0);
  return offers
    .filter((o) => allowed.has(o.store) && !NON_FOOD.has(o.category) && o.category !== "getraenke" && o.matchStatus !== "abgelehnt")
    .sort((a, b) => Number(isUsable(b)) - Number(isUsable(a)) || discount(b) - discount(a))
    .slice(0, MAX_OFFERS_IN_PROMPT)
    .map((o) => ({ name: o.name, store: o.store, priceCents: o.priceCents, oldPriceCents: o.oldPriceCents }));
}

/** Stabile ID je Vorschlag: gleicher Titel und gleiche Zutaten → gleiches Rezept. */
function suggestionKey(s: AiSuggestion): string {
  return `ki:${createHash("sha256").update(`${s.title}\n${s.ingredients.join("\n")}`).digest("hex").slice(0, 16)}`;
}

export function buildSuggestionRecipe(s: AiSuggestion, products: ProductLookup): Recipe {
  const key = suggestionKey(s);
  const ingredients = s.ingredients.map((line) => normalizeIngredient(parseIngredient(line), products));
  const recipe: Recipe = {
    id: recipeIdFor(s.title, key),
    title: s.title,
    shortTitle: shortTitleFor(s.title),
    minutes: s.minutes,
    servings: s.servings,
    diet: inferDiet(ingredients),
    kind: inferKind(s.title),
    source: { kind: "ki", name: KI_SOURCE_NAME, url: "" },
    tint: tintFor(key),
    imported: true,
    ingredients,
    steps: s.steps,
  };
  if (s.teaser) recipe.caption = s.teaser;
  recipe.status = completeStatus(recipe);
  return recipe;
}

/** Passt der Vorschlag zu Ernährung und Ausschlüssen? (Die KI wird darum gebeten – hier wird nachgeprüft.) */
export function respectsPreferences(recipe: Recipe, diet: SuggestionInput["diet"], exclusions: readonly string[]): boolean {
  if (diet !== "alles" && !recipe.diet.includes(diet)) return false;
  const text = recipe.ingredients.map((i) => `${i.name} ${i.raw ?? ""}`.toLowerCase()).join(" ");
  return !exclusions.some((word) => word.trim().length >= 2 && text.includes(word.trim().toLowerCase()));
}

export async function suggestRecipes(
  db: Db,
  request: SuggestionRequest,
  suggester: RecipeSuggester,
  products: ProductLookup,
  now = new Date(),
): Promise<{ previews: SuggestionPreview[]; dropped: number; offerCount: number }> {
  const [offers, recipes] = await Promise.all([currentOffers(db, request.plz, now), listRecipes(db)]);
  const input: SuggestionInput = {
    offers: offersForSuggestions(offers, request.stores),
    persons: request.persons,
    diet: request.diet,
    exclusions: request.exclusions,
    knownTitles: recipes.map((r) => r.title),
  };
  const known = new Set(recipes.map((r) => r.title.toLowerCase()));
  const suggestions = await suggester(input);
  const previews: SuggestionPreview[] = [];
  for (const suggestion of suggestions) {
    const recipe = buildSuggestionRecipe(suggestion, products);
    if (known.has(recipe.title.toLowerCase()) || !respectsPreferences(recipe, request.diet, request.exclusions)) continue;
    previews.push({ suggestion, recipe });
  }
  return { previews, dropped: suggestions.length - previews.length, offerCount: input.offers.length };
}

/** Übernimmt einen Vorschlag in „Meine Rezepte“. Schon übernommen → vorhandenes Rezept. */
export async function saveSuggestion(
  db: Db,
  suggestion: AiSuggestion,
  products: ProductLookup,
): Promise<{ recipe: Recipe; existing: boolean }> {
  const recipe = buildSuggestionRecipe(suggestion, products);
  const existing = await getRecipe(db, recipe.id);
  if (existing) return { recipe: existing, existing: true };
  await saveRecipe(db, recipe);
  return { recipe, existing: false };
}
