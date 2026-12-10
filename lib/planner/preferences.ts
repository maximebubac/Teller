import type { Recipe } from "@/lib/core/types";

/** Ernährung und Ausschlüsse – bestimmen, welche Rezepte der Planer überhaupt verwenden darf. */

export type DietPreference = "alles" | "vegetarisch" | "vegan";

export interface Preferences {
  diet: DietPreference;
  /** Zutaten, die nicht vorkommen dürfen („pilze“, „koriander“) */
  exclusions: readonly string[];
  /** Mit „Nicht nochmal“ bewertete Rezepte – werden nie eingeplant */
  disliked?: ReadonlySet<string>;
}

export function matchesDiet(recipe: Recipe, diet: DietPreference): boolean {
  if (diet === "alles") return true;
  return recipe.diet.includes(diet);
}

/**
 * Ausgeschlossene Zutat, die im Rezept vorkommt – oder null.
 * Kurze Wörter (< 4 Zeichen) nur am Wortanfang („Ei“ trifft nicht „Eisbergsalat“),
 * längere auch in Komposita („Pilz“ trifft „Steinpilze“).
 */
export function excludedIngredient(recipe: Recipe, exclusions: readonly string[]): string | null {
  for (const raw of exclusions) {
    const word = raw.trim().toLowerCase();
    if (word.length < 2) continue;
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(word.length >= 4 ? escaped : `(^|[\\s-])${escaped}(?:er|en|n|e|s)?(?![a-zäöüß])`, "i");
    const hit = recipe.ingredients.find((i) => re.test(i.name));
    if (hit) return hit.name;
  }
  return null;
}

export function matchesPreferences(recipe: Recipe, prefs: Preferences): boolean {
  return (
    !prefs.disliked?.has(recipe.id) && matchesDiet(recipe, prefs.diet) && excludedIngredient(recipe, prefs.exclusions) === null
  );
}
